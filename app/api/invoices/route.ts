/** The list of invoices, filtered by a tab and a search text. */
import { invoicesView } from "@/lib/service/views/invoices";
import { invoiceFilter } from "../_lib/bodies";
import { handle } from "../_lib/handle";

export const GET = handle(async (request, { id }) =>
  Response.json(await invoicesView(id, invoiceFilter.parse(Object.fromEntries(request.nextUrl.searchParams)))));
