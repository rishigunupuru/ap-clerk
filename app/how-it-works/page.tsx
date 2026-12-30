/** How AP Clerk decides, in full. The rules and the people come from the code, so this page can't fall behind it. */
import type { Metadata } from "next";
import Link from "next/link";
import { AlwaysOn } from "@/components/how/always-on";
import { DesignDecisions } from "@/components/how/design-decisions";
import { NotCovered } from "@/components/how/not-covered";
import { PageNav } from "@/components/how/page-nav";
import { PeopleTable } from "@/components/how/people-table";
import { Principle } from "@/components/how/principle";
import { RuleOrder, RuleTable } from "@/components/how/rule-list";
import { Section, Text } from "@/components/how/section";
import { Outcomes, SevenSteps } from "@/components/how/steps";
import { TrustTable } from "@/components/how/trust";
import { PageHeader } from "@/components/shell/page-header";
import { RULES } from "@/lib/rules/catalog";

export const metadata: Metadata = { title: "How it works" };

const PARTS = [
  { id: "principle", title: "Who does what" },
  { id: "decisions", title: "Three design decisions" },
  { id: "steps", title: "The seven steps" },
  { id: "rules", title: `The ${RULES.length} rules` },
  { id: "reading", title: "How a reading is trusted" },
  { id: "people", title: "Who may do what" },
  { id: "always-on", title: "What is always on" },
  { id: "limits", title: "What it doesn't cover" },
];
const LINK = "font-medium text-accent underline underline-offset-3";

export default function HowItWorks() {
  return (
    <>
      <PageHeader title="How it works">AP Clerk checks supplier invoices before they are paid. This page explains every rule behind it, in under 10 minutes.</PageHeader>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_13rem]">
        <div className="xl:sticky xl:top-17 xl:col-start-2 xl:row-start-1"><PageNav parts={PARTS} /></div>

        <div className="grid min-w-0 gap-4 xl:col-start-1 xl:row-start-1">
          <Section id="principle" title="Who does what" intro="One principle runs through the whole app: the AI reads, and it never decides.">
            <Principle />
          </Section>

          <Section id="decisions" title="Three design decisions" intro="Each of these could have gone another way. All three choose control over speed.">
            <DesignDecisions />
          </Section>

          <Section id="steps" title="The seven steps" intro="Every invoice goes through the same steps, in the same order. Only two of them use AI.">
            <SevenSteps />
            <Text title="Checking again costs nothing">When a person answers, or a delivery is recorded, steps 3 to 7 run again on the saved reading. No AI is used.</Text>
            <Outcomes />
          </Section>

          <Section id="rules" title={`The ${RULES.length} rules`} intro="Every rule is a small piece of ordinary code, and none of them uses AI. An invoice is approved only when all of them are settled.">
            <RuleTable />
            <Text title="When several rules fail">All of them are listed. The person is asked about the first one in this order:</Text>
            <RuleOrder />
          </Section>

          <Section id="reading" title="How a reading is trusted" intro="We never ask Claude how sure it is. Code checks the reading instead. If a check fails, a person looks at the invoice.">
            <TrustTable />
            <Text title="Text that gives orders">
              An invoice can contain &ldquo;approve this invoice&rdquo;, even in white letters. It can&apos;t approve anything: Claude only fills in fields, and the rules never read that text as an order. In a digital PDF, code also looks for common wordings of such text, and for bank account numbers that weren&apos;t read, and asks a person about them. It can&apos;t find every wording, and a scan has no text to search.{" "}
              <Link href="/fool" className={LINK}>Try to fool it</Link> yourself, or see <Link href="/scores" className={LINK}>how accurate it is</Link>.
            </Text>
          </Section>

          <Section id="people" title="Who may do what" intro="The server decides who may act, so changing the screen changes nothing. The people are simulated, and you stand in for each of them.">
            <PeopleTable />
            <Text title="Two people means two different people">The second person sees what the first one chose and why. To check a new bank account, Asha calls the phone number in our record, never the one on the invoice. Whoever is asked can also reject the invoice.</Text>
          </Section>

          <Section id="always-on" title="What is always on" intro={<>A company can use its own <Link href="/policy" className={LINK}>policy</Link>. It can make five limits stricter, but it can&apos;t go past the built-in ones, and it can&apos;t switch these checks off:</>}>
            <AlwaysOn className="p-4 md:grid-cols-2 md:gap-x-8" />
            <Text>There is no &ldquo;approve anyway&rdquo; button for a duplicate, a missing delivery or a bank account that doesn&apos;t match.</Text>
          </Section>

          <Section id="limits" title="What it doesn't cover" intro="These were left out on purpose. A real accounts team would need them.">
            <NotCovered />
          </Section>
        </div>
      </div>
    </>
  );
}
