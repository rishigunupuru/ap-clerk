# How the screens are built

The look is called "Control centre": a dark sidebar, light pages, small type and thin borders. Everything comes from two places.

- `app/globals.css` holds the colours, type sizes and weights. Only the colours in that file exist, so `bg-red-500` does nothing.
- `components/ui/` holds the building blocks. `components/shell/` holds the frame around every page.

## Colours, by job

| Job | Classes |
|---|---|
| Page, card, quiet area, behind a document | `bg-paper`, `bg-sheet`, `bg-sunken`, `bg-desk` |
| Line, button border, input border | `border-rule`, `border-rule-strong`, `border-control` |
| Words: main, second, least | `text-ink`, `text-ink-soft`, `text-ink-faint`. `text-ink-ghost` is for chevrons only |
| Buttons, links, work in progress | `accent`, with `-deep`, `-wash`, `-line`, `-fill` |
| Bars in charts | `bg-chart` |
| Statuses | `approved`, `held`, `review`, `blocked`, `rejected`, each with `-wash`, `-line`, `-dot`, `-fill` |
| The system failed, or a typing error | `problem`, the same red as `blocked` |

A status colour always comes with a word and a dot or icon. Rejected is grey because the invoice is closed and nobody has to act. `components/ui/tones.ts` lists the classes per status.

## Type and space

| Class | Size | For |
|---|---|---|
| `text-2xs` | 11 px | Numbers on a chart axis |
| `text-xs` | 12 px | Notes, table headings |
| `text-sm` | 13 px | Everything else. The page default, so no class is needed |
| `text-base` | 14 px | Card titles, the line under a page title |
| `text-lg`, `text-xl` | 16, 18 px | Drawer titles, the question on a card |
| `text-2xl`, `text-3xl` | 20, 22 px | Page titles on phones and on wide screens |
| `text-4xl` | 24 px | Key figures |

- Weights: normal, `font-medium` for values and buttons, `font-semibold` for titles.
- Corners: `rounded` for pills, `rounded-md` for buttons and inputs, `rounded-lg` for cards.
- Space: `gap-4` between cards, `px-4` inside them.
- Money and quantities use `tabular-nums`, so digits line up. `Money` and `<Td number>` do this already.
- Width: tables appear at `md` (768 px), the sidebar at `lg` (1024 px), side columns at `xl` (1280 px), and the right column of the overview at 1400 px.
- Order: the page source has the order that phones and laptops show, so the Tab key follows it. Side columns on wide screens are placed with CSS.
- File names and values read from an invoice can be long, or written right to left. Put them in `<bdi>`, inside something with `wrap-anywhere`.

## The frame

| Part | How to use it |
|---|---|
| Sidebar, top bar, menu on phones | Already in `app/layout.tsx`. The links are in `shell/nav-links.ts` |
| `PageHeader` | `<PageHeader title="Invoices" actions={<Button>…</Button>}>One sentence.</PageHeader>`. For one invoice, add `status`, `facts` and `back`. Small screens hide the back button, because the link at the top does the same. `always` keeps it when it leads somewhere else |
| `usePageName` | `usePageName(run?.reading?.invoiceNumber.value ?? null)` names the page in the breadcrumb |
| `useShell` | `useShell().refreshWaiting()` after an action, so the count in the sidebar follows |

## The building blocks

| Component | Example |
|---|---|
| `Button`, `ButtonLink` | `<Button tone="primary" icon="play" loading={busy}>Run an example</Button>`. Tones: primary, secondary, quiet, danger |
| `IconButton` | `<IconButton icon="zoom-in" label="Zoom in" />` |
| `StatusPill` | `<StatusPill kind={statusOf(run.state, run.outcome)} />`. Add `label` for other words |
| `StepBar` | `<StepBar run={run} />` in a table row |
| `StepTracker` | `<StepTracker stages={stages} steps={run.steps} outcome={run.outcome} stoppedAt={5} waitingFor="Asha" />`. While it runs, leave out `steps` and pass `startedAt` |
| `Card`, `CardHeader` | `<Card><CardHeader title="Invoices by outcome" end="9 invoices" />…</Card>` |
| `DecisionCard` | `<DecisionCard tone="review" icon="question" strip="One question for Asha, AP reviewer" title="Is this PO-2011?">…</DecisionCard>`. `titleRef` lets the keyboard follow to the new headline after an answer |
| `Tabs`, `TabPanel` | `<Tabs label="Filter invoices" panelId="queue" tabs={[{ key: "all", label: "All", count: 9 }]} value={tab} onChange={setTab} />` and `<TabPanel id="queue" tab={tab}>…</TabPanel>` |
| `Table`, `Th`, `Row`, `Td` | `<Table label="Invoices" head={<><Th>Supplier</Th><Th number>Amount</Th></>}><Row>…</Row></Table>`. On phones a row becomes a block: use `wide` and `label` on `Td`. `foot` adds a row with totals. To hide a cell on phones, write `max-md:hidden!` |
| `RowLink` | `<Td><RowLink href={…}>Nimbus Office Systems</RowLink></Td>` makes the whole row clickable |
| `EmptyRow`, `LoadingRows` | `<EmptyRow columns={5}>No invoices match.</EmptyRow>` |
| `KeyFigures` | `<KeyFigures figures={[{ label: "Needs a person", value: 5, note: "Asha 3, Ravi 1" }]} />`. A `null` value shows a grey bar. Two to five figures fit |
| `KeyValues` | `<KeyValues items={[{ label: "Invoice says", value: "…0099" }]} />` |
| `Money` | `<Money paise={8968000} />` |
| `Avatar`, `PersonName` | `<PersonName person={run.waitingFor} showTitle />` |
| `Banner` | `<Banner kind="success" icon="package-check" title="Ravi recorded 10,000 cartons">…</Banner>`. Kinds: info, success, attention, problem |
| `TextInput`, `TextArea`, `RadioCards` | `<TextInput label="Challan number" error={error} />` |
| `SearchInput` | `<SearchInput label="Search orders" placeholder="Search by supplier or number" />` |
| `Drawer`, `Dialog` | `<Drawer open={open} onClose={close} title="NOS-360" footer={…}>…</Drawer>` |
| `Tooltip` | `<Tooltip text="Read twice, because it is a scan" focusable>2 readings</Tooltip>` |
| `Skeleton`, `EmptyState`, `ErrorState` | `<ErrorState message={problem.message} onRetry={reload} />` |
| `BarList` | Compares amounts: `<BarList items={[{ key, label, value, text: formatRupees(value), note: "NOS-355, SBP-801" }]} />`. The note shows on hover and is read by screen readers |
| `StackedBar` | How a whole splits by status: `<StackedBar parts={[{ key, label, tone: "held", count: 4, text }]} />` |
| `ColumnChart` | One column per item: `<ColumnChart columns={…} caption="Seconds, one column per invoice" format={(s) => s.toFixed(1)} />` |
| `BarRow` | A wide bar with named parts, for before and after: `<BarRow tall name="Now" total={total} parts={…} />`. `empty="None yet"` is for a bar with nothing in it. Words that don't fit in a part are left out, so give the numbers in a table or a sentence below |
| `Icon` | `<Icon name="package" />`. All names are in `components/icons.tsx` |

## Questions and answers

- `components/question/question-body.tsx` is everything under the headline of a question. The invoice page and the order page both use it, so a question reads the same on both.
- Some questions need two people. `useTakeOver` lets the second one take over: the focus goes to the headline, and the answers can't be pressed for 600 ms, so a double click never approves a payment.
- `focusOnMount` moves the focus to something new on the page. `focusFirstError(form, check)` moves it to the first field that is wrong. Both are in `lib/client/focus.ts`.
- `NextSteps` shows the "Next example" button. An example ends with it, on an invoice page or on an order page.

## Words and numbers

Words are written the same way everywhere with `lib/client/format.ts`: `formatDate`, `formatTime`, `formatSeconds`, `count`, `midSentence` and `shortName`. Amounts use `formatRupees` or `formatMoney` from `lib/money.ts`.

Charts always print their exact numbers next to the bars, or in a list that screen readers can reach.

## Credits

Inter (SIL Open Font License, `app/fonts/LICENSE`) and Lucide icons (ISC licence).
