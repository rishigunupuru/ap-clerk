import { testPolicy } from "@/lib/service/policy";
import { policyIdBody } from "../../_lib/bodies";
import { handle, readBody } from "../../_lib/handle";

export const POST = handle(async (request, workspace) => {
  const { id } = await readBody(request, policyIdBody);
  return Response.json(await testPolicy(workspace.id, id));
});
