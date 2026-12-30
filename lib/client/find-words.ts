/** Finds the words Claude quoted on a page of the PDF, so they can be marked there. */

/** A place on a page. All four are parts of the page's width or height, from 0 to 1. */
export interface Box { left: number; top: number; right: number; bottom: number }

/** One piece of text in a PDF. A printed line is often stored in several pieces. */
export interface PageWord extends Box { text: string }

/** Where the quote is. If it isn't in one piece, the place of its last word, which is the value: "Total | Rs. 89,680.00". */
export function findWords(words: PageWord[], quote: string): Box | null {
  return placeOf(words, quote) ?? placeOf(words, quote.trim().split(/\s+/).at(-1)!);
}

function placeOf(words: PageWord[], quote: string): Box | null {
  // The page as one row of letters and digits. For each of them, `owners` says which piece it came from.
  const owners = words.flatMap((word) => Array.from(plain(word.text), () => word));
  const wanted = plain(quote);
  const start = wanted === "" ? -1 : words.map((word) => plain(word.text)).join("").indexOf(wanted);
  if (start === -1) return null;

  const found = owners.slice(start, start + wanted.length);
  return {
    left: Math.min(...found.map((word) => word.left)),
    top: Math.min(...found.map((word) => word.top)),
    right: Math.max(...found.map((word) => word.right)),
    bottom: Math.max(...found.map((word) => word.bottom)),
  };
}

function plain(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}
