/** Policy versions. One is live, at most one is a draft, and old ones are kept because past decisions point to them. */
import { randomUUID } from "node:crypto";
import { PEOPLE } from "../demo/data";
import type { PolicyVersionView } from "../views";
import { type Query, tx } from "./client";
import { storable } from "./storable";

type PolicyRow = Omit<PolicyVersionView, "author" | "approver"> & { authorId: string | null; approverId: string | null };

/** Every version, newest first. */
export async function listPolicyVersions(q: Query, ws: string): Promise<PolicyVersionView[]> {
  const rows = await q<PolicyRow>(
    `select id, version, status, settings, set_by as "from", sentences, source_text as "sourceText",
            author_id as "authorId", approver_id as "approverId", tested, created_at as "createdAt"
     from policy_versions where workspace_id = $1 order by version desc`,
    [ws],
  );
  const person = (id: string | null) => PEOPLE.find((p) => p.id === id) ?? null;
  return rows.map(({ authorId, approverId, ...row }) => ({
    ...row, author: person(authorId), approver: person(approverId),
  }));
}

export async function livePolicy(q: Query, ws: string): Promise<PolicyVersionView> {
  const live = (await listPolicyVersions(q, ws)).find((policy) => policy.status === "live");
  if (!live) throw new Error("This workspace has no live policy");
  return live;
}

export type NewPolicy = Pick<PolicyVersionView, "settings" | "from" | "sentences" | "sourceText"> & { authorId: string };

/** Saves a draft in place of any earlier draft, and returns its id. */
export async function saveDraft(ws: string, policy: NewPolicy): Promise<string> {
  const { settings, from, sentences, sourceText, authorId } = storable(policy);
  const id = randomUUID();
  await tx(async (q) => {
    await lockWorkspace(q, ws);
    await q("delete from policy_versions where workspace_id = $1 and status = 'draft'", [ws]);
    await q(
      `insert into policy_versions (workspace_id, id, version, status, settings, set_by, sentences, source_text, author_id)
       select $1, $2, max(version) + 1, 'draft', $3, $4, $5, $6, $7 from policy_versions where workspace_id = $1`,
      [ws, id, JSON.stringify(settings), JSON.stringify(from), JSON.stringify(sentences), sourceText, authorId],
    );
  });
  return id;
}

export async function markTested(q: Query, ws: string, draftId: string): Promise<void> {
  await q("update policy_versions set tested = true where workspace_id = $1 and id = $2 and status = 'draft'", [ws, draftId]);
}

/** Makes the draft live. False if it is no longer the draft. The table refuses an author approving their own draft. */
export async function publishDraft(ws: string, draftId: string, approverId: string): Promise<boolean> {
  return tx(async (q) => {
    await lockWorkspace(q, ws);
    const draft = await q(
      "select 1 from policy_versions where workspace_id = $1 and id = $2 and status = 'draft'", [ws, draftId]);
    if (draft.length === 0) return false;
    await q("update policy_versions set status = 'old' where workspace_id = $1 and status = 'live'", [ws]);
    await q("update policy_versions set status = 'live', approver_id = $3 where workspace_id = $1 and id = $2",
      [ws, draftId, approverId]);
    return true;
  });
}

/** One policy change at a time per workspace. */
async function lockWorkspace(q: Query, ws: string): Promise<void> {
  await q("select 1 from workspaces where id = $1 for no key update", [ws]);
}
