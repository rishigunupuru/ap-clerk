"use client";
/** The invoice itself, as pictures of its pages. The words behind one field can be marked on it. */
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { findWords, type Box } from "@/lib/client/find-words";
import { useDocument } from "@/lib/client/use-document";
import type { RunDetail } from "@/lib/views";

export interface Mark {
  page: number;
  /** The words as Claude quoted them. */
  words: string;
  /** True when the person picked it, so the page moves to it. */
  isPicked: boolean;
}

/** Null while the file isn't known yet. */
export function InvoiceFile({ file, mark = null }: { file: RunDetail["file"] | null; mark?: Mark | null }) {
  if (file) return <Viewer file={file} mark={mark} />;
  return <Card className="overflow-hidden"><div className="h-11 border-b border-rule" /><div className={DESK}><EmptySheet /></div></Card>;
}

/** As tall as one page, but not taller than the space under the steps. */
const DESK = "overflow-auto bg-desk p-4 max-xl:max-h-[80dvh] xl:max-h-[clamp(27.5rem,100dvh-16.5rem,37.25rem)]";
const ZOOMS = [100, 150, 200, 300];

function Viewer({ file, mark }: { file: RunDetail["file"]; mark: Mark | null }) {
  const { pages, hasFailed } = useDocument(file);
  const [zoom, setZoom] = useState(0);

  return (
    <Card aria-label="The invoice" className="overflow-hidden">
      <div className="flex min-h-11 items-center gap-2 border-b border-rule pr-2 pl-4">
        <Icon name="file" className="text-ink-faint" />
        <h2 className="min-w-0 truncate font-medium" title={file.name}>{file.name}</h2>
        <div className="ml-auto flex shrink-0 items-center">
          <IconButton icon="zoom-out" label="Zoom out" disabled={zoom === 0 || hasFailed} onClick={() => setZoom(zoom - 1)} />
          <span aria-live="polite" className="w-10 text-center text-xs text-ink-soft tabular-nums">{ZOOMS[zoom]}%</span>
          <IconButton icon="zoom-in" label="Zoom in" disabled={zoom === ZOOMS.length - 1 || hasFailed} onClick={() => setZoom(zoom + 1)} />
          <a href={file.url} target="_blank" rel="noreferrer" aria-label="Open the original in a new tab" title="Open the original in a new tab"
            className="grid size-7 place-items-center rounded-md text-ink-soft hover:bg-rejected-wash hover:text-ink max-lg:size-10">
            <Icon name="external" />
          </a>
        </div>
      </div>
      <div role="region" aria-label={`Pages of ${file.name}`} tabIndex={0} className={`${DESK} focus-visible:-outline-offset-2`}>
        {hasFailed && <CannotShow url={file.url} />}
        {!hasFailed && pages.length === 0 && <EmptySheet />}
        {pages.map(({ src, words }, i) => {
          const box = mark?.page === i + 1 ? findWords(words, mark.words) : null;
          return (
            <div key={src} style={{ width: `calc(min(100%, 40rem) * ${ZOOMS[zoom] / 100})` }} className="relative mx-auto not-last:mb-4">
              {/* Made in this browser from a private file, so next/image has nothing to optimise. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`Page ${i + 1} of ${file.pages} of the invoice`} className="block w-full ring-1 ring-ink/10" />
              {box && <Marker box={box} isPicked={mark!.isPicked} />}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function Marker({ box, isPicked }: { box: Box; isPicked: boolean }) {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (isPicked) marker.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [box.left, box.top, isPicked]);
  const percent = (part: number) => `${part * 100}%`;
  return (
    <span ref={marker} aria-hidden="true" style={{ left: percent(box.left), top: percent(box.top), width: percent(box.right - box.left), height: percent(box.bottom - box.top) }}
      className="absolute -m-[3.5px] box-content scroll-m-16 rounded-xs border-[1.5px] border-accent bg-accent/12 p-0.5 outline-[1.5px] outline-sheet" />
  );
}

function EmptySheet() {
  return (
    <div className="mx-auto grid aspect-[1/1.414] max-w-160 content-start gap-5 bg-sheet p-8 ring-1 ring-ink/10">
      <p className="sr-only">Loading the invoice</p>
      {["w-1/2", "w-3/4", "w-2/3", "mt-8 w-full", "w-full", "w-1/3"].map((width, i) => <Skeleton key={i} className={width} />)}
    </div>
  );
}

function CannotShow({ url }: { url: string }) {
  return (
    <div className="grid h-full min-h-60 place-content-center text-center">
      <p className="font-medium">This file can&apos;t be shown here</p>
      <p className="mt-1 text-ink-soft">
        <a href={url} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">Open the original</a> in a new tab instead.
      </p>
    </div>
  );
}
