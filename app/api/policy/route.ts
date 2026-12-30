import { policyPage } from "@/lib/service/policy";
import { handle } from "../_lib/handle";

export const GET = handle(async (_request, { id }) => Response.json(await policyPage(id)));
