/**
 * A small drawing helper for the invoice layouts. It measures from the top of the page,
 * wraps long text and shrinks text that wouldn't fit, so nothing overlaps or runs off the page.
 */
import { PDFFont, PDFPage, RGB, rgb } from "pdf-lib";

export const PAGE = { width: 595.28, height: 841.89 };
export const BLACK = rgb(0.1, 0.1, 0.1);
const INK_BLUE = rgb(0.13, 0.2, 0.5);

export interface TextStyle {
  size?: number;
  bold?: boolean;
  color?: RGB;
  /** With "right", x is the right edge. With "center", x is the middle. */
  align?: "left" | "center" | "right";
  /** Widest the text may be. Longer text is drawn smaller. */
  width?: number;
}

export class Pen {
  constructor(private page: PDFPage, private regular: PDFFont, private bold: PDFFont) {}

  /** One line of text. `y` is the baseline. */
  text(words: string, x: number, y: number, style: TextStyle = {}) {
    if (y > PAGE.height - 12) throw new Error("This invoice has too much on it for one page");
    const font = style.bold ? this.bold : this.regular;
    const text = printable(words, font);
    let size = style.size ?? 9;
    let width = font.widthOfTextAtSize(text, size);
    if (style.width && width > style.width) {
      size *= style.width / width;
      width = style.width;
    }
    const left = style.align === "right" ? x - width : style.align === "center" ? x - width / 2 : x;
    this.page.drawText(text, { x: left, y: PAGE.height - y, size, font, color: style.color ?? BLACK });
  }

  /** Text that wraps inside `width`. Returns the baseline for whatever comes next. */
  paragraph(words: string, x: number, y: number, width: number, style: Omit<TextStyle, "width"> = {}): number {
    const size = style.size ?? 9;
    for (const line of this.wrap(words, width, size, style.bold)) {
      this.text(line, x, y, style);
      y += size * 1.3;
    }
    return y;
  }

  line(x1: number, y1: number, x2: number, y2: number, thickness = 0.7, color = BLACK) {
    this.page.drawLine({ start: { x: x1, y: PAGE.height - y1 }, end: { x: x2, y: PAGE.height - y2 }, thickness, color });
  }

  fill(x: number, y: number, width: number, height: number, color: RGB) {
    this.page.drawRectangle({ x, y: PAGE.height - y - height, width, height, color });
  }

  box(x: number, y: number, width: number, height: number) {
    this.page.drawRectangle({ x, y: PAGE.height - y - height, width, height, borderWidth: 0.7, borderColor: BLACK });
  }

  /** A signature in blue ink. `squiggle` is an SVG path about 75 wide and 25 high. */
  signature(squiggle: string, x: number, y: number) {
    this.page.drawSvgPath(squiggle, { x, y: PAGE.height - y, borderColor: INK_BLUE, borderWidth: 1.1 });
  }

  private wrap(words: string, width: number, size: number, bold = false): string[] {
    const font = bold ? this.bold : this.regular;
    const lines: string[] = [];
    let line = "";
    for (const word of printable(words, font).split(" ")) {
      const longer = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(longer, size) > width) {
        lines.push(line);
        line = word;
      } else {
        line = longer;
      }
      // A single word that is wider than the column is cut into pieces.
      while (font.widthOfTextAtSize(line, size) > width) {
        let end = line.length - 1;
        while (font.widthOfTextAtSize(line.slice(0, end), size) > width) end--;
        lines.push(line.slice(0, end));
        line = line.slice(end);
      }
    }
    return [...lines, line];
  }
}

/** The built-in PDF fonts have no rupee sign, Hindi or emoji. Drawing one would throw an error. */
function printable(words: string, font: PDFFont): string {
  const known = new Set(font.getCharacterSet());
  return [...words.replace(/₹/g, "Rs. ").replace(/\s+/g, " ")].filter((c) => known.has(c.codePointAt(0)!)).join("");
}
