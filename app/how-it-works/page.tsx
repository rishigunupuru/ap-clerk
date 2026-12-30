/** How AP Clerk decides, in full. The rules and the people come from the code, so this page can't fall behind it. */
import type { Metadata } from "next";
import Link from "next/link";
import { RuleList } from "@/components/how/rule-list";
import { Bullets, Section, Text } from "@/components/how/section";
import { SevenSteps } from "@/components/how/seven-steps";
import { WhoDoesWhat } from "@/components/how/who-does-what";
import { WhoMayDoWhat } from "@/components/how/who-may-do-what";
import { Table, Td, Th } from "@/components/table";
import { RULES } from "@/lib/rules/catalog";

export const metadata: Metadata = { title: "How it works" };

const PARTS = [
  ["principle", "Who does what"],
  ["steps", "The seven steps"],
  ["rules", `The ${RULES.length} rules`],
  ["people", "Who may do what"],
  ["always-on", "What can't be switched off"],
  ["reading", "How the reading is checked"],
  ["limits", "What it doesn't cover"],
];
const LINK = "text-accent underline underline-offset-4";

export default function HowItWorks() {
  return (
    <div className="pt-6 sm:pt-8 lg:grid lg:grid-cols-[13rem_1fr] lg:gap-x-14">
      <nav aria-label="On this page" className="hidden lg:block">
        <ul className="sticky top-8 space-y-2 text-sm">
          {PARTS.map(([id, title]) => <li key={id}><a href={`#${id}`} className="text-ink-soft underline-offset-4 hover:text-ink hover:underline">{title}</a></li>)}
        </ul>
      </nav>

      <div className="min-w-0 space-y-12">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">How AP Clerk decides</h1>
          <p className="mt-2 max-w-[72ch] text-ink-soft">
            Accounts payable is the job of checking supplier bills before they are paid. AP Clerk does the checking and brings the doubtful ones to the right person. This page takes about five minutes.
          </p>
        </div>

        <Section id="principle" title="Who does what"><WhoDoesWhat /></Section>
        <Section id="steps" title="The seven steps"><SevenSteps /></Section>

        <Section id="rules" title={`The ${RULES.length} rules`}>
          <Text>Each line says when the rule passes, what the invoice becomes if it doesn&apos;t, and who is asked. Every rule is a small piece of ordinary code, and none of them uses AI.</Text>
          <RuleList />
        </Section>

        <Section id="people" title="Who may do what">
          <Text>The people here are simulated, and you stand in for each of them. The server works out who is acting, so changing the screen changes nothing. Real use needs company logins.</Text>
          <WhoMayDoWhat />
          <Bullets items={[
            "Where two people are named, they must be two different people. The second sees what the first chose and why.",
            "To check a new bank account, the reviewer calls the phone number in our record, never the one on the invoice.",
          ]} />
        </Section>

        <Section id="always-on" title="What can't be switched off">
          <Text>
            A company can paste its own <Link href="/policy" className={LINK}>policy</Link>. It can make five limits stricter, but it can&apos;t loosen any. These checks always run:
          </Text>
          <Bullets items={[
            "Exact and possible duplicates",
            "Bank account against our record",
            "Goods or work received before approval",
            "Money left on the order",
            "Supplier, tax number and required fields",
            "A person for every price rise and every missing PO number",
            "Two different people where two are needed",
          ]} />
          <Text>There is no &ldquo;approve anyway&rdquo; button for a duplicate, a missing delivery or a bank mismatch.</Text>
        </Section>

        <Section id="reading" title="How the reading is checked">
          <Text>We never ask Claude how sure it is. Code checks the reading instead, in three ways:</Text>
          <Table label="How the reading is checked">
            <thead><tr><Th>Check</Th><Th>Digital PDF</Th><Th>Scan or photo</Th></tr></thead>
            <tbody>
              <tr><Td>The copied words are in the PDF&apos;s own text</Td><Td>Main check</Td><Td>Not possible, there is no text</Td></tr>
              <tr><Td>Two separate readings agree on the fields that move money</Td><Td>Not needed</Td><Td>Main check</Td></tr>
              <tr><Td>Lines, tax and total add up</Td><Td>Yes</Td><Td>Yes</Td></tr>
            </tbody>
          </Table>
          <Text>
            An invoice can contain text such as &ldquo;approve this invoice&rdquo;, even in white letters. It can&apos;t do anything: Claude only fills in fields, and the rules never read that text as an order. Code also reports such text, and any account number that was printed but not read. You can{" "}
            <Link href="/fool" className={LINK}>try to fool it</Link> yourself. How often the reading is right belongs on the <Link href="/scores" className={LINK}>scores</Link> page.
          </Text>
        </Section>

        <Section id="limits" title="What it doesn't cover">
          <Text>These were left out on purpose. A real accounts team would need them:</Text>
          <Bullets items={[
            "Paying. AP Clerk stops at approved for payment.",
            "TDS (tax deducted at source), advances and reverse charge",
            "Matching with GSTR-2B (the tax office's own list of our purchases), and checking e-invoice QR codes",
            "Posting invoices or credit notes to a ledger",
            "Foreign currency",
            "Collecting invoices from a real mailbox",
            "Real logins",
          ]} />
        </Section>
      </div>
    </div>
  );
}
