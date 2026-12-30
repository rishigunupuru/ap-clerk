/** Claude sorts the sentences of a pasted policy. The result is only a draft. */
import { draftPolicy } from "@/lib/service/policy";
import { policyTextBody } from "../../_lib/bodies";
import { handle, readBody } from "../../_lib/handle";

export const maxDuration = 300;

export const POST = handle(async (request, workspace) => {
  const { text } = await readBody(request, policyTextBody);
  return Response.json(await draftPolicy(workspace, text));
});
