/** A person's answer to the question on an invoice. Who is acting is decided on the server, not taken from the request. */
import { act } from "@/lib/service/actions";
import { answerBody } from "../../../_lib/bodies";
import { handle, readBody } from "../../../_lib/handle";

export const POST = handle<{ id: string }>(async (request, workspace, { id }) => {
  const { action, attempt } = await readBody(request, answerBody);
  return Response.json(await act(workspace.id, id, action, attempt));
});
