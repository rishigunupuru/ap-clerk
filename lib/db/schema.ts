/**
 * Every table, in plain SQL. The database itself enforces the promises that matter most:
 * one approval per invoice, one entry per delivery, two different people on a two-person change.
 */
import { tx } from "./client";

const CREATE_TABLES = `
-- One private copy of the demo company per visitor. Every table below points here, so deleting a
-- workspace deletes everything in it.
create table workspaces (
  id          text primary key,
  kind        text not null check (kind in ('visitor', 'test')),
  pool        text not null check (pool in ('public', 'reviewer', 'owner', 'testing')),
  -- Counts up only, so a goods receipt number is never used twice. The sample receipts end at 3013.
  next_grn    integer not null default 3101,
  created_at  timestamptz not null default now()
);
create index on workspaces (created_at);

-- Reference data. These rows are never edited: later changes go in po_changes and vendor_changes.
create table vendors (
  workspace_id  text not null references workspaces on delete cascade,
  code          text not null,
  name          text not null,
  aliases       text[] not null,
  address       text not null,
  gstin         text not null,
  state_code    text not null,
  bank_account  text not null,
  ifsc          text not null,
  phone_on_file text not null,
  approved      boolean not null,
  primary key (workspace_id, code)
);

create table purchase_orders (
  workspace_id text not null references workspaces on delete cascade,
  number       text not null,
  vendor_code  text not null,
  kind         text not null check (kind in ('goods', 'service')),
  title        text not null,
  value        bigint not null check (value >= 0),
  status       text not null check (status in ('open', 'closed')),
  created_on   date not null,
  primary key (workspace_id, number),
  foreign key (workspace_id, vendor_code) references vendors
);

create table po_lines (
  workspace_id text not null references workspaces on delete cascade,
  po_number    text not null,
  line_no      integer not null,
  item_code    text not null,
  description  text not null,
  hsn          text not null,
  unit         text not null,
  qty          numeric(14, 3) not null check (qty > 0),
  unit_price   bigint not null check (unit_price >= 0),
  gst_rate     numeric(5, 2) not null check (gst_rate >= 0),
  primary key (workspace_id, po_number, line_no),
  foreign key (workspace_id, po_number) references purchase_orders on delete cascade
);

-- What arrived. is_seed marks the sample rows, which are never deleted when an example starts again.
create table receipts (
  workspace_id  text not null references workspaces on delete cascade,
  grn           text not null,
  po_number     text not null,
  challan_no    text,
  -- The challan number in capitals without spaces or signs, so "DC 118" and "DC/118" are the same.
  clean_challan text,
  received_on   date not null,
  recorded_by   text not null,
  is_seed       boolean not null default false,
  primary key (workspace_id, grn),
  foreign key (workspace_id, po_number) references purchase_orders on delete cascade
);
create unique index receipts_one_per_challan on receipts (workspace_id, po_number, clean_challan)
  where clean_challan is not null;

create table receipt_lines (
  workspace_id text not null references workspaces on delete cascade,
  grn          text not null,
  line_no      integer not null,
  unit         text not null,
  challan_qty  numeric(14, 3) check (challan_qty >= 0),
  accepted_qty numeric(14, 3) not null check (accepted_qty >= 0),
  rejected_qty numeric(14, 3) not null check (rejected_qty >= 0),
  primary key (workspace_id, grn, line_no),
  foreign key (workspace_id, grn) references receipts on delete cascade
);

-- A month can have several rows: the buyer may confirm extra work later, and the amounts add up.
create table service_confirmations (
  workspace_id text not null references workspaces on delete cascade,
  po_number    text not null,
  month        text not null check (month ~ '^[0-9]{4}-[0-9]{2}$'),
  amount       bigint not null check (amount > 0),
  confirmed_by text not null,
  is_seed      boolean not null default false,
  foreign key (workspace_id, po_number) references purchase_orders on delete cascade
);
create index on service_confirmations (workspace_id, po_number);

-- The invoice file: either the uploaded bytes or the path of a public sample.
create table documents (
  workspace_id text not null references workspaces on delete cascade,
  id           text not null,
  file_name    text not null,
  mime         text not null,
  sha256       text not null,
  pages        integer not null check (pages >= 0),
  bytes        bytea,
  sample_path  text,
  created_at   timestamptz not null default now(),
  primary key (workspace_id, id),
  check ((bytes is null) <> (sample_path is null))
);

create table policy_versions (
  workspace_id text not null references workspaces on delete cascade,
  id           text not null,
  version      integer not null check (version > 0),
  status       text not null check (status in ('draft', 'live', 'old')),
  settings     jsonb not null,
  set_by       jsonb not null,
  sentences    jsonb not null,
  source_text  text not null,
  author_id    text,
  approver_id  text check (approver_id <> author_id),
  -- Set when the draft was tested on past invoices. Only then can it go live.
  tested       boolean not null default false,
  created_at   timestamptz not null default now(),
  primary key (workspace_id, id),
  unique (workspace_id, version)
);
create unique index policy_one_live on policy_versions (workspace_id) where status = 'live';
create unique index policy_one_draft on policy_versions (workspace_id) where status = 'draft';

-- One invoice's journey. The flat columns are for lists and sums; the jsonb columns keep the full story.
create table runs (
  workspace_id        text not null references workspaces on delete cascade,
  id                  text not null,
  -- Order of arrival.
  seq                 bigint generated always as identity,
  document_id         text,
  example_key         text,
  is_history          boolean not null default false,
  archived            boolean not null default false,
  state               text not null default 'running' check (state in ('running', 'finished', 'could_not_finish')),
  outcome             text check (outcome in ('approved', 'held', 'needs_review', 'blocked', 'rejected')),
  headline            text,
  sentence            text not null default '',
  error_message       text,
  vendor_code         text,
  invoice_number      text,
  -- Text, not a date: a misread date must reach the rules, not crash the save.
  invoice_date        text,
  po_number           text,
  taxable             bigint,
  total               bigint,
  accepted_price_rise bigint not null default 0,
  billed              jsonb not null default '[]',
  challan_numbers     text[] not null default '{}',
  service_month       text,
  reading             jsonb,
  quality             jsonb,
  decision            jsonb,
  facts               jsonb,
  policy_version_id   text,
  ai_source           text check (ai_source in ('live', 'saved')),
  ai_model            text,
  ai_ms               integer not null default 0,
  ai_cost_micro       bigint not null default 0,
  created_at          timestamptz not null default now(),
  finished_in_ms      integer,
  primary key (workspace_id, id),
  unique (workspace_id, seq),
  foreign key (workspace_id, document_id) references documents,
  foreign key (workspace_id, vendor_code) references vendors,
  foreign key (workspace_id, policy_version_id) references policy_versions,
  check ((state = 'finished') = (outcome is not null)),
  check (is_history or document_id is not null)
);

create table run_stages (
  workspace_id text not null references workspaces on delete cascade,
  run_id       text not null,
  key          text not null check (key in ('receive', 'read', 'check_reading', 'vendor', 'match', 'payment', 'decide')),
  name         text not null,
  status       text not null check (status in ('waiting', 'running', 'done', 'attention', 'error', 'skipped')),
  summary      text,
  ms           integer,
  primary key (workspace_id, run_id, key),
  foreign key (workspace_id, run_id) references runs on delete cascade
);

-- Every time the rules ran on an invoice.
create table attempts (
  workspace_id text not null references workspaces on delete cascade,
  run_id       text not null,
  n            integer not null,
  trigger      text not null,
  outcome      text not null,
  sentence     text not null,
  failed       text[] not null,
  at           timestamptz not null default now(),
  primary key (workspace_id, run_id, n),
  foreign key (workspace_id, run_id) references runs on delete cascade
);

-- What people did. Rows are added, never edited.
create table decisions (
  id           bigint generated always as identity primary key,
  workspace_id text not null references workspaces on delete cascade,
  run_id       text not null,
  action       jsonb not null,
  person_id    text not null,
  person_name  text not null,
  role         text not null,
  at           timestamptz not null default now(),
  foreign key (workspace_id, run_id) references runs on delete cascade
);
create index on decisions (workspace_id, run_id);

-- The primary key is the second lock against approving an invoice twice.
create table approvals (
  workspace_id   text not null references workspaces on delete cascade,
  vendor_code    text not null,
  clean_number   text not null check (clean_number <> ''),
  financial_year text not null,
  run_id         text not null,
  approved_at    timestamptz not null default now(),
  primary key (workspace_id, vendor_code, clean_number, financial_year),
  unique (workspace_id, run_id),
  foreign key (workspace_id, vendor_code) references vendors,
  foreign key (workspace_id, run_id) references runs on delete cascade
);

-- A row exists only once both people have agreed.
create table po_changes (
  id           bigint generated always as identity primary key,
  workspace_id text not null references workspaces on delete cascade,
  po_number    text not null,
  run_id       text not null,
  amount       bigint not null check (amount > 0),
  requested_by text not null,
  approved_by  text not null check (approved_by <> requested_by),
  reason       text,
  created_at   timestamptz not null default now(),
  foreign key (workspace_id, po_number) references purchase_orders on delete cascade,
  foreign key (workspace_id, run_id) references runs on delete cascade
);
create index on po_changes (workspace_id, po_number);

create table vendor_changes (
  id               bigint generated always as identity primary key,
  workspace_id     text not null references workspaces on delete cascade,
  vendor_code      text not null,
  run_id           text not null,
  old_bank_account text not null,
  old_ifsc         text not null,
  new_bank_account text not null,
  new_ifsc         text not null,
  requested_by     text not null,
  approved_by      text not null check (approved_by <> requested_by),
  reason           text,
  created_at       timestamptz not null default now(),
  foreign key (workspace_id, vendor_code) references vendors on delete cascade,
  foreign key (workspace_id, run_id) references runs on delete cascade
);
create index on vendor_changes (workspace_id, vendor_code);

-- The timeline.
create table events (
  id           bigint generated always as identity primary key,
  workspace_id text not null references workspaces on delete cascade,
  run_id       text,
  who_kind     text not null check (who_kind in ('ai', 'rule', 'person', 'system')),
  who          text not null,
  text         text not null,
  at           timestamptz not null default now(),
  foreign key (workspace_id, run_id) references runs on delete cascade
);
create index on events (workspace_id, run_id);

-- AI spending. Deliberately not linked to workspaces: money stays spent after a workspace is deleted.
create table spend (
  id             text primary key,
  pool           text not null check (pool in ('public', 'reviewer', 'owner', 'testing')),
  workspace_id   text not null,
  reserved_micro bigint not null check (reserved_micro > 0),
  -- Empty until the call has finished. Until then the reserved amount counts as spent.
  actual_micro   bigint check (actual_micro >= 0),
  model          text,
  input_tokens   integer,
  output_tokens  integer,
  created_at     timestamptz not null default now()
);
create index on spend (pool);
create index on spend (workspace_id);
`;

/**
 * Lets us delete what nobody has used for a week, instead of what is a week old. Safe while the earlier version of the
 * app still runs: it ignores the new column, and a workspace that is already there counts as used today.
 */
const ADD_LAST_USED = `
alter table workspaces add column last_used_at timestamptz not null default now();
create index on workspaces (last_used_at);
drop index workspaces_created_at_idx;
`;

/**
 * Step 3: a policy version remembers whether Claude sorted its sentences just then ("live") or an earlier real answer for
 * the same text was used ("saved"). Null for the built-in limits. Safe while the version before this one still runs.
 */
const ADD_POLICY_SOURCE = `
alter table policy_versions add column ai_source text check (ai_source in ('live', 'saved'));
`;

/** To change a table later, add a step here. Never edit a step that has already run in production. */
const STEPS = [CREATE_TABLES, ADD_LAST_USED, ADD_POLICY_SOURCE];

const SCHEMA_LOCK = 4207001;

async function runMissingSteps(): Promise<void> {
  await tx(async (q) => {
    // Only one function at a time gets past this line. The lock ends with the transaction.
    await q("select pg_advisory_xact_lock($1)", [SCHEMA_LOCK]);
    await q("create table if not exists schema_version (steps_done integer not null)");
    const [row] = await q<{ steps_done: number }>("select steps_done from schema_version");
    const done = row?.steps_done ?? 0;
    if (done >= STEPS.length) return;
    for (const step of STEPS.slice(done)) await q(step);
    await q("delete from schema_version");
    await q("insert into schema_version values ($1)", [STEPS.length]);
  });
}

let ready: Promise<void> | null = null;

/** Creates the tables if they are missing. After the first call in a process it costs nothing. */
export function ensureSchema(): Promise<void> {
  ready ??= runMissingSteps().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}
