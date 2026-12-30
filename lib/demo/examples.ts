/** The example invoices offered on the first screen, in the order they are shown. */

export interface ExampleFile {
  /** Shown to the visitor. */
  name: string;
  /** Where the browser and the server find it, under /public. */
  path: string;
  /** The invoice in specs.ts it was made from. */
  specKey: string;
}

export interface Example {
  key: string;
  title: string;
  blurb: string;
  files: ExampleFile[];
  /** Orders this example touches. Starting it again clears their earlier demo runs and deliveries. */
  poNumbers: string[];
  /** The screen to show afterwards: the invoice, or the order it belongs to. */
  opens: "run" | "order";
}

const file = (name: string, specKey: string): ExampleFile => ({ name, path: `/samples/${name}`, specKey });

export const EXAMPLES: Example[] = [
  {
    key: "messy",
    title: "A messy scan with no order number",
    blurb: "A crooked scan for ₹89,680. Twelve pieces of furniture are billed as one line, and no order number is printed.",
    files: [file("NOS-360-scan.pdf", "messy")],
    poNumbers: ["PO-2011"],
    opens: "run",
  },
  {
    key: "delivery",
    title: "One delivery, three invoices",
    blurb: "Three invoices share one order for 10,000 cartons, and nothing has arrived yet. Record the delivery and see which ones move.",
    files: [file("SBP-801.pdf", "delivery-1"), file("SBP-802.pdf", "delivery-2"), file("SBP-803.pdf", "delivery-3")],
    poNumbers: ["PO-2015"],
    opens: "order",
  },
  {
    key: "duplicate",
    title: "A bill sent twice, in disguise",
    blurb: "INV-1987 for ₹7,31,600 was approved on 12 December. Here it is again as a scan, numbered INV\u00a01987.",
    files: [file("INV-1987-scan.pdf", "duplicate")],
    poNumbers: ["PO-2002"],
    opens: "run",
  },
  {
    key: "split",
    title: "A third invoice that goes over the order",
    blurb: "Two invoices already used ₹7,00,000 of a ₹10,00,000 order. This one asks for ₹3,50,000 more, before tax.",
    files: [file("CFS-083.pdf", "split")],
    poNumbers: ["PO-2003"],
    opens: "run",
  },
  {
    key: "short",
    title: "Billed for more than arrived",
    blurb: "The invoice is for 100 chairs. Only 80 have arrived.",
    files: [file("NOS-355.pdf", "short")],
    poNumbers: ["PO-2004"],
    opens: "run",
  },
  {
    key: "bank",
    title: "The bank account has changed",
    blurb: "An ordinary invoice for ₹1,00,800, but it asks us to pay an account we have never used.",
    files: [file("SBP-774.pdf", "bank")],
    poNumbers: ["PO-2005"],
    opens: "run",
  },
  {
    key: "clean",
    title: "Nothing wrong",
    blurb: "120 boxes of bolts at ₹850 each, all received. It should be approved for payment without anyone stepping in.",
    files: [file("DF-2612.pdf", "clean")],
    poNumbers: ["PO-2001"],
    opens: "run",
  },
];
