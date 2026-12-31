"use client";
/** What this is, in one sentence, and the two ways to start: your own invoice or an example. */
import { UploadInvoice } from "@/components/invoices/upload-invoice";
import { PageHeader } from "@/components/shell/page-header";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { useStartRun } from "@/lib/client/use-start-run";

export function OverviewHeader() {
  const { start, starting, problem } = useStartRun();
  // The messy scan shows the most: a hard file to read, and a question for a person.
  const runExample = () => start("example", { example: "messy" });
  return (
    <>
      <PageHeader title="AP Clerk checks supplier invoices and asks a person when something is wrong"
        actions={<><UploadInvoice /><Button tone="primary" icon="play" loading={starting !== null} onClick={runExample}>Run an example</Button></>}>
        It reads each invoice and compares it with the order, the delivery and the bank account in our records.
      </PageHeader>
      {problem && <Banner kind="problem" className="mb-4">{problem}</Banner>}
    </>
  );
}
