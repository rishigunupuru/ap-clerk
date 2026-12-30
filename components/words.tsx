/** A sentence on screen. Browsers may break a line after a dash, so numbers such as PO-2011 are kept in one piece. */
export function Words({ children }: { children: string }) {
  return children.split(/([A-Z]+-\d+)/).map((part, i) => (i % 2 === 1 ? <span key={i} className="whitespace-nowrap">{part}</span> : part));
}
