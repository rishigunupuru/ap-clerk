"use client";
/** Turns an invoice file into pictures of its pages, so it looks the same in every browser, also on phones. */
import { useEffect, useState } from "react";
import type { RunDetail } from "../views";
import { callApi } from "./api";
import type { PageWord } from "./find-words";

export interface DocumentPage {
  /** The address of the picture. */
  src: string;
  /** The PDF's own words and where they are. Empty for scans and photos. */
  words: PageWord[];
}

/** In pixels. Still sharp when the page is shown at twice its size. */
const PICTURE_WIDTH = 1600;

export function useDocument({ url, mime }: RunDetail["file"]) {
  const [pages, setPages] = useState<DocumentPage[]>([]);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    let stopped = false;
    const pictures: string[] = [];

    async function load() {
      try {
        const file = await (await callApi(url)).blob();
        for await (const { picture, words } of mime === "application/pdf" ? drawPdf(file) : [{ picture: file, words: [] }]) {
          if (stopped) return;
          const src = URL.createObjectURL(picture);
          pictures.push(src);
          setPages((shown) => [...shown, { src, words }]);
        }
      } catch {
        // The screen then offers the original file instead.
        if (!stopped) setHasFailed(true);
      }
    }

    load();
    return () => {
      stopped = true;
      pictures.forEach((src) => URL.revokeObjectURL(src));
      setPages([]);
    };
  }, [url, mime]);

  return { pages, hasFailed };
}

/** Draws one page after the other. The first one is on screen while the rest are still being drawn. */
async function* drawPdf(file: Blob): AsyncGenerator<{ picture: Blob; words: PageWord[] }> {
  // The PDF library is large, so the browser fetches it only when there is a PDF to show.
  const { extractTextItems, getDocumentProxy, renderPageAsImage } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
  try {
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = (await pdf.getPage(number)).getViewport({ scale: 1 });
      const { items: [items] } = await extractTextItems(pdf, { pages: [number] });
      const words = items.map(({ str, x, y, width, height }) => {
        // A PDF measures from the bottom of the page and gives the line the letters stand on. A "g" goes a fifth below it.
        const [x1, y1] = page.convertToViewportPoint(x, y - height / 5);
        const [x2, y2] = page.convertToViewportPoint(x + width, y + (height * 4) / 5);
        return {
          text: str,
          // On a turned page the corners change places.
          left: Math.min(x1, x2) / page.width, top: Math.min(y1, y2) / page.height,
          right: Math.max(x1, x2) / page.width, bottom: Math.max(y1, y2) / page.height,
        };
      });
      const picture = await renderPageAsImage(pdf, number, { width: PICTURE_WIDTH, format: "jpeg", quality: 0.9 });
      yield { picture: new Blob([new Uint8Array(picture)], { type: "image/jpeg" }), words };
    }
  } finally {
    await pdf.loadingTask.destroy();
  }
}
