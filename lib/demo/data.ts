/**
 * The demo company's records: suppliers, purchase orders, goods received and past invoices.
 * Everything is fictional. Tax numbers pass the official check digit but use "0000" in the PAN part.
 * A new visitor gets a private copy of all of this.
 */
import type {
  Company, Paise, Person, PolicySettings, PurchaseOrder, Receipt, ServiceConfirmation, Vendor,
} from "../types";

const rupees = (amount: number): Paise => Math.round(amount * 100);

export const COMPANY: Company = {
  name: "Aurora Labs Private Limited",
  address: "Plot 14, Kavuri Hills, Madhapur, Hyderabad, Telangana 500081",
  gstin: "36AAZCA0000L1ZN",
  stateCode: "36",
};

export const DEFAULT_SETTINGS: PolicySettings = {
  smallPriceRisePct: 2,
  smallPriceRisePerPo: rupees(5000),
  missingPo: "ask",
  financeSignoffAbove: null,
  maxInvoiceAgeDays: null,
};

/** Simulated people. Real use needs company logins. */
export const PEOPLE: Person[] = [
  { id: "asha", name: "Asha", role: "ap_reviewer", title: "AP reviewer" },
  { id: "ravi", name: "Ravi", role: "receiver", title: "Stores receiver" },
  { id: "meera", name: "Meera", role: "buyer", title: "Buyer" },
  { id: "farhan", name: "Farhan", role: "finance_lead", title: "Finance lead" },
  { id: "divya", name: "Divya", role: "procurement", title: "Procurement" },
  { id: "kiran", name: "Kiran", role: "tax", title: "Tax" },
];

export const VENDORS: Vendor[] = [
  {
    code: "DEC", name: "Deccan Fasteners Pvt Ltd", aliases: ["Deccan Fasteners"],
    address: "Shed 8, IDA Jeedimetla, Hyderabad, Telangana 500055",
    gstin: "36AAZCD0000F1ZX", stateCode: "36",
    bankAccount: "50200011100011", ifsc: "DEMO0000111", phoneOnFile: "040-5550-0111", approved: true,
  },
  {
    code: "BAL", name: "Sri Balaji Packaging", aliases: ["Balaji Packaging", "Shri Balaji Packaging"],
    address: "Plot 41, IDA Cherlapally, Hyderabad, Telangana 500051",
    gstin: "36AAZFB0000P1Z8", stateCode: "36",
    bankAccount: "50200022200022", ifsc: "DEMO0000222", phoneOnFile: "040-5550-0222", approved: true,
  },
  {
    code: "NIM", name: "Nimbus Office Systems Pvt Ltd", aliases: ["Nimbus Office Systems", "Nimbus Office"],
    address: "22 Peenya Industrial Area, Bengaluru, Karnataka 560058",
    gstin: "29AAZCN0000S1ZR", stateCode: "29",
    bankAccount: "50200033300033", ifsc: "DEMO0000333", phoneOnFile: "080-5550-0333", approved: true,
  },
  {
    code: "KAV", name: "Kaveri Infotech Pvt Ltd", aliases: ["Kaveri Infotech"],
    address: "Unit 5, Andheri East, Mumbai, Maharashtra 400093",
    gstin: "27AAZCK0000T1ZW", stateCode: "27",
    bankAccount: "50200044400044", ifsc: "DEMO0000444", phoneOnFile: "022-5550-0444", approved: true,
  },
  {
    code: "CHA", name: "Charminar Facility Services Pvt Ltd", aliases: ["Charminar Facility Services", "Charminar Facility"],
    address: "3rd Floor, Abids, Hyderabad, Telangana 500001",
    gstin: "36AAZCC0000M1ZJ", stateCode: "36",
    bankAccount: "50200055500055", ifsc: "DEMO0000555", phoneOnFile: "040-5550-0555", approved: true,
  },
];

type LineSeed = [itemCode: string, description: string, hsn: string, unit: string, qty: number, price: number];

function goods(number: string, vendorCode: string, title: string, gstRate: number, lines: LineSeed[], status: "open" | "closed" = "open", createdOn = "2026-11-10"): PurchaseOrder {
  return {
    number, vendorCode, kind: "goods", title, status, createdOn,
    value: lines.reduce((sum, [, , , , qty, price]) => sum + rupees(qty * price), 0),
    lines: lines.map(([itemCode, description, hsn, unit, qty, price], i) => ({
      lineNo: i + 1, itemCode, description, hsn, unit, qty, unitPrice: rupees(price), gstRate,
    })),
  };
}

function service(number: string, title: string, description: string, value: number, createdOn = "2026-04-01"): PurchaseOrder {
  return {
    number, vendorCode: "CHA", kind: "service", title, status: "open", createdOn, value: rupees(value),
    lines: [{ lineNo: 1, itemCode: "SVC-HK", description, hsn: "9985", unit: "job", qty: 1, unitPrice: rupees(value), gstRate: 18 }],
  };
}

export const PURCHASE_ORDERS: PurchaseOrder[] = [
  goods("PO-1990", "NIM", "Desks for the 2nd floor", 18, [["DSK-120", "Work desk 1200 mm", "9403", "piece", 12, 11500]], "closed", "2026-09-15"),
  goods("PO-2001", "DEC", "Bolts for the assembly line", 18, [["HB-M12", "Hex bolt M12 x 50 mm, zinc plated", "7318", "box", 120, 850]]),
  goods("PO-2002", "KAV", "Laptops for new joiners", 18, [["LT-14", "Laptop 14 inch, 16 GB, 512 GB", "8471", "piece", 10, 62000]]),
  service("PO-2003", "Deep cleaning, Unit 2", "Deep cleaning and housekeeping, Unit 2", 1000000),
  goods("PO-2004", "NIM", "Chairs for the 4th floor", 18, [["CHR-ERG", "Ergonomic mesh chair", "9401", "piece", 100, 4200]]),
  goods("PO-2005", "BAL", "Shipping boxes", 5, [["BOX-3P", "Corrugated box 3-ply, 300 x 200 x 200 mm", "4819", "piece", 2000, 48]]),
  goods("PO-2006", "DEC", "Nuts for the assembly line", 18, [["HN-M12", "Hex nut M12, zinc plated", "7318", "box", 200, 310]]),
  goods("PO-2007", "DEC", "Washers for the assembly line", 18, [["WS-M12", "Plain washer M12", "7318", "box", 150, 240]]),
  goods("PO-2008", "NIM", "Desks for the 5th floor", 18, [["DSK-120", "Work desk 1200 mm", "9403", "piece", 12, 11500]]),
  goods("PO-2009", "BAL", "Cartons for returns", 5, [["CTN-RT", "Return carton 5-ply, 400 x 300 x 250 mm", "4819", "piece", 1500, 36]]),
  service("PO-2010", "Monthly housekeeping, Unit 1", "Housekeeping services, Unit 1, monthly", 540000),
  goods("PO-2011", "NIM", "Furniture for the meeting room", 18, [
    ["DSK-120", "Work desk 1200 mm", "9403", "piece", 4, 11500],
    ["CHR-ERG", "Ergonomic mesh chair", "9401", "piece", 4, 4200],
    ["PED-3D", "Drawer pedestal, 3 drawers", "9403", "piece", 4, 3300],
  ]),
  goods("PO-2012", "DEC", "Anchors for racking", 18, [["AN-M16", "Anchor bolt M16 x 150 mm", "7318", "box", 80, 1250]]),
  goods("PO-2013", "KAV", "Docking stations", 18, [["DK-USBC", "USB-C docking station", "8471", "piece", 25, 9000]]),
  service("PO-2014", "Pest control, both units", "Pest control, Units 1 and 2", 200000),
  goods("PO-2015", "BAL", "Printed cartons for the January launch", 5, [["CTN-PR", "Printed carton 5-ply, 450 x 300 x 300 mm", "4819", "piece", 10000, 96]], "open", "2026-12-08"),
];

function received(grn: string, poNumber: string, receivedOn: string, lines: [lineNo: number, unit: string, accepted: number][], challanNo: string | null = null): Receipt {
  return {
    grn, poNumber, receivedOn, challanNo, recordedBy: "Ravi",
    lines: lines.map(([lineNo, unit, acceptedQty]) => ({ lineNo, unit, challanQty: acceptedQty, acceptedQty, rejectedQty: 0 })),
  };
}

/** PO-2004 is short by 20 chairs, and nothing has arrived for PO-2015 yet. Both are on purpose. */
export const RECEIPTS: Receipt[] = [
  received("GRN-2990", "PO-1990", "2026-11-28", [[1, "piece", 12]]),
  received("GRN-3001", "PO-2001", "2026-12-20", [[1, "box", 120]]),
  received("GRN-3002", "PO-2002", "2026-12-08", [[1, "piece", 10]]),
  received("GRN-3004", "PO-2004", "2026-12-22", [[1, "piece", 80]], "NOS/DC/118"),
  received("GRN-3005", "PO-2005", "2026-12-21", [[1, "piece", 2000]]),
  received("GRN-3006", "PO-2006", "2026-12-18", [[1, "box", 200]]),
  received("GRN-3007", "PO-2007", "2026-12-18", [[1, "box", 150]]),
  received("GRN-3008", "PO-2008", "2026-12-19", [[1, "piece", 12]]),
  received("GRN-3009", "PO-2009", "2026-12-15", [[1, "piece", 1500]]),
  received("GRN-3011", "PO-2011", "2026-12-23", [[1, "piece", 4], [2, "piece", 4], [3, "piece", 4]]),
  received("GRN-3012", "PO-2012", "2026-12-17", [[1, "box", 80]]),
  received("GRN-3013", "PO-2013", "2026-12-16", [[1, "piece", 25]]),
];

export const SERVICE_CONFIRMATIONS: ServiceConfirmation[] = [
  { poNumber: "PO-2003", month: "2026-09", amount: rupees(300000), confirmedBy: "Meera" },
  { poNumber: "PO-2003", month: "2026-11", amount: rupees(400000), confirmedBy: "Meera" },
  { poNumber: "PO-2003", month: "2026-12", amount: rupees(350000), confirmedBy: "Meera" },
  { poNumber: "PO-2010", month: "2026-11", amount: rupees(45000), confirmedBy: "Meera" },
  { poNumber: "PO-2010", month: "2026-12", amount: rupees(45000), confirmedBy: "Meera" },
];

/** Invoices approved before the demo starts. Shown as "sample history". */
export interface PastInvoice {
  key: string;
  vendorCode: string;
  number: string;
  date: string;
  approvedOn: string;
  poNumber: string;
  taxable: Paise;
  gstRate: number;
  total: Paise;
  billed: { lineNo: number; qty: number }[];
  serviceMonth: string | null;
}

export const PAST_INVOICES: PastInvoice[] = [
  { key: "past-1", vendorCode: "CHA", number: "CFS/041", date: "2026-09-30", approvedOn: "2026-10-05", poNumber: "PO-2003", taxable: rupees(300000), gstRate: 18, total: rupees(354000), billed: [], serviceMonth: "2026-09" },
  { key: "past-2", vendorCode: "CHA", number: "CFS/058", date: "2026-11-30", approvedOn: "2026-12-03", poNumber: "PO-2003", taxable: rupees(400000), gstRate: 18, total: rupees(472000), billed: [], serviceMonth: "2026-11" },
  { key: "past-3", vendorCode: "CHA", number: "CFS/071", date: "2026-11-30", approvedOn: "2026-12-03", poNumber: "PO-2010", taxable: rupees(45000), gstRate: 18, total: rupees(53100), billed: [], serviceMonth: "2026-11" },
  { key: "past-4", vendorCode: "NIM", number: "NOS-310", date: "2026-12-05", approvedOn: "2026-12-09", poNumber: "PO-1990", taxable: rupees(138000), gstRate: 18, total: rupees(162840), billed: [{ lineNo: 1, qty: 12 }], serviceMonth: null },
  { key: "past-5", vendorCode: "KAV", number: "INV-1987", date: "2026-12-10", approvedOn: "2026-12-12", poNumber: "PO-2002", taxable: rupees(620000), gstRate: 18, total: rupees(731600), billed: [{ lineNo: 1, qty: 10 }], serviceMonth: null },
];
