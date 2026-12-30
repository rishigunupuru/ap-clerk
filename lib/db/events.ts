/** The timeline: who did what, in one plain sentence each. */
import type { TimelineItem } from "../views";
import type { Query } from "./client";

export interface NewEvent {
  /** Null for something that isn't about one invoice, such as a new policy. */
  runId: string | null;
  whoKind: TimelineItem["whoKind"];
  who: string;
  text: string;
}

export async function addEvent(q: Query, ws: string, event: NewEvent): Promise<void> {
  await q(
    "insert into events (workspace_id, run_id, who_kind, who, text) values ($1, $2, $3, $4, $5)",
    [ws, event.runId, event.whoKind, event.who, event.text],
  );
}

/** One invoice's timeline, oldest first. */
export async function listEvents(q: Query, ws: string, runId: string): Promise<TimelineItem[]> {
  return q<TimelineItem>(
    `select id::text as id, at, who_kind as "whoKind", who, text
     from events where workspace_id = $1 and run_id = $2 order by events.id`,
    [ws, runId],
  );
}
