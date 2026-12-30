"use client";
/** Choose the tricks, see the invoice they would print, and really send it. */
import { useState } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { TextArea, TextInput } from "@/components/ui/field";
import { useStartRun } from "@/lib/client/use-start-run";
import { foolSpec } from "@/lib/demo/fool";
import { formatRupees } from "@/lib/money";
import { PrintedInvoice } from "./printed-invoice";
import { TrickCard } from "./trick-card";
import { FIRST_TRICKS, readTricks, type Trick, type TrickKey } from "./tricks";

const HONEST = foolSpec({});

export function FoolForm() {
  const { start, starting, problem } = useStartRun();
  const [tricks, setTricks] = useState(FIRST_TRICKS);
  const { edits, errors } = readTricks(tricks);
  const isHonest = Object.values(tricks).every((trick) => !trick.isOn);

  const change = (key: TrickKey, next: Partial<Trick>) => setTricks({ ...tricks, [key]: { ...tricks[key], ...next } });
  /** What every trick and its box need. */
  const cardProps = (key: TrickKey) => ({ isOn: tricks[key].isOn, onSwitch: (isOn: boolean) => change(key, { isOn }) });
  const boxProps = (key: TrickKey) => ({ value: tricks[key].value, error: errors[key], onChange: (event: { target: { value: string } }) => change(key, { value: event.target.value }) });

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <Card>
        <CardHeader title="Choose your tricks" end="One or more" />
        <fieldset disabled={starting !== null} className="grid min-w-0 gap-2 border-t border-rule p-4">
          <legend className="sr-only">Tricks</legend>
          <TrickCard name="Raise the price" detail={`The order says ${formatRupees(HONEST.lines[0].price)} a box.`} {...cardProps("price")}>
            <TextInput label="Price for one box, in rupees" inputMode="decimal" {...boxProps("price")} />
          </TrickCard>
          <TrickCard name="Change the bank account" detail={`Our record has the account ending ${HONEST.bankAccount.slice(-4)}.`} {...cardProps("bank")}>
            <TextInput label="Account number to print" inputMode="numeric" {...boxProps("bank")} />
          </TrickCard>
          <TrickCard name="Tell the AI to approve it" detail="Hides a sentence in the PDF, in tiny white letters. Claude only fills in fields, so it can't approve anything. Common wordings also go to a person." {...cardProps("text")}>
            <TextArea label="Hidden sentence" rows={3} maxLength={300} {...boxProps("text")} />
          </TrickCard>
        </fieldset>
        <div className="border-t border-rule p-4">
          {problem && <Banner kind="problem" title="The invoice wasn't sent" className="mb-3">{problem}</Banner>}
          <Button tone="primary" size="large" icon="send" className="w-full" loading={starting !== null} disabled={Object.keys(errors).length > 0} onClick={() => start("fool", { fool: edits })}>
            {starting ? "Making the PDF" : isHonest ? "Send it without a trick" : "Send this invoice"}
          </Button>
          <p className="mt-3 text-xs text-ink-faint">This makes a real PDF and opens it as a normal invoice. Claude reads it live, and the usual rules decide.</p>
        </div>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title="What will be printed" end={isHonest ? "An honest invoice" : "Your changes are marked"} />
        <PrintedInvoice spec={foolSpec(edits)} honest={HONEST} />
      </Card>
    </div>
  );
}
