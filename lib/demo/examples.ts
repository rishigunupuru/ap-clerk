/** The example invoices offered on the overview, in the order they are shown. */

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
  /** What is special about it, in a few words. */
  note: string;
  files: ExampleFile[];
  /** Orders this example touches. Starting it again clears their earlier demo runs and deliveries. */
  poNumbers: string[];
  /** The screen to show afterwards: the invoice, or the order it belongs to. */
  opens: "run" | "order";
}

const file = (name: string, specKey: string): ExampleFile => ({ name, path: `/samples/${name}`, specKey });

/** For visitors who have no invoice to upload. It is a correct invoice that is in nobody's list yet, so it is approved. */
export const SAMPLE_TO_UPLOAD = file("INV-2040.pdf", "to-upload");

export const EXAMPLES: Example[] = [
  {
    key: "messy",
    title: "Messy scan with no PO number",
    note: "Twelve pieces billed as one line",
    files: [file("NOS-360-scan.pdf", "messy")],
    poNumbers: ["PO-2011"],
    opens: "run",
  },
  {
    key: "delivery",
    title: "One delivery, three invoices",
    note: "10,000 cartons on one order",
    files: [file("SBP-801.pdf", "delivery-1"), file("SBP-802.pdf", "delivery-2"), file("SBP-803.pdf", "delivery-3")],
    poNumbers: ["PO-2015"],
    opens: "order",
  },
  {
    key: "duplicate",
    title: "A bill sent twice",
    note: "₹7,31,600, back as a scan",
    files: [file("INV-1987-scan.pdf", "duplicate")],
    poNumbers: ["PO-2002"],
    opens: "run",
  },
  {
    key: "split",
    title: "An overspent order",
    note: "The third invoice goes ₹50,000 over",
    files: [file("CFS-083.pdf", "split")],
    poNumbers: ["PO-2003"],
    opens: "run",
  },
  {
    key: "short",
    title: "Billed more than received",
    note: "100 chairs billed, 80 received",
    files: [file("NOS-355.pdf", "short")],
    poNumbers: ["PO-2004"],
    opens: "run",
  },
  {
    key: "bank",
    title: "Changed bank details",
    note: "₹1,00,800 to an unknown account",
    files: [file("SBP-774.pdf", "bank")],
    poNumbers: ["PO-2005"],
    opens: "run",
  },
  {
    key: "clean",
    title: "A clean invoice",
    note: "Everything matches, no one asked",
    files: [file("DF-2612.pdf", "clean")],
    poNumbers: ["PO-2001"],
    opens: "run",
  },
];
