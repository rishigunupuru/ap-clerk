"use client";
/** The invoice itself. On a phone it stays behind a button, because a PDF is hard to read there. */
import { useState } from "react";
import { Button } from "@/components/button";
import { count } from "@/lib/client/format";
import type { RunDetail } from "@/lib/views";

export function InvoiceFile({ file }: { file: RunDetail["file"] | null }) {
  const [isShown, setIsShown] = useState(false);
  if (!file) return <div className="hidden aspect-[1/1.3] rounded bg-desk lg:block" />;

  return (
    <div>
      <Button className="w-full lg:hidden" aria-expanded={isShown} onClick={() => setIsShown(!isShown)}>
        {isShown ? "Hide the invoice" : "Show the invoice"}
      </Button>
      <div className={`${isShown ? "mt-3" : "hidden"} lg:block`}>
        <div className="aspect-[1/1.3] max-h-[calc(100dvh-5rem)] w-full overflow-auto rounded bg-desk">
          {file.mime.startsWith("image/") ? (
            // A private file behind an API route, so next/image can't optimise it.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={file.url} alt={`The invoice, ${file.name}`} className="w-full" />
          ) : (
            <object data={`${file.url}#toolbar=0&navpanes=0&view=FitH`} type="application/pdf" aria-label={`The invoice, ${file.name}`} className="h-full w-full">
              <p className="p-6 text-sm">
                This browser can&apos;t show PDFs inside a page. <FileLink url={file.url}>Open the invoice</FileLink> instead.
              </p>
            </object>
          )}
        </div>
        <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-xs text-ink-soft">
          <span className="break-all">{file.name}, {count(file.pages, "page")}</span>
          <FileLink url={file.url}>Open in a new tab</FileLink>
        </p>
      </div>
    </div>
  );
}

function FileLink({ url, children }: { url: string; children: string }) {
  return <a href={url} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-4">{children}</a>;
}
