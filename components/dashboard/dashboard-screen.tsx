"use client";
/** The dashboard. The work that waits for a person comes first; figures and history follow. */
import { useState } from "react";
import { ButtonLink } from "@/components/button";
import { Empty, Loading, Notice, Problem } from "@/components/notice";
import { useLoad } from "@/lib/client/use-load";
import type { DashboardView } from "@/lib/views";
import { KeyFigures } from "./key-figures";
import { NeedsAPerson } from "./needs-a-person";
import { PastRuns } from "./past-runs";
import { ResetDemo } from "./reset-demo";
import { WhyStopped } from "./why-stopped";

export function DashboardScreen() {
  const { data: view, problem, reload } = useLoad<DashboardView>("/api/dashboard");
  const [wasReset, setWasReset] = useState(false);
  const hasOwnInvoices = view?.past.some((run) => !run.isHistory) || (view?.needsYou.length ?? 0) > 0;

  function showReset() {
    setWasReset(true);
    reload();
  }

  return (
    <div className="pt-6 sm:pt-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Invoices</h1>
        {hasOwnInvoices && <ButtonLink href="/" tone="main">Check another invoice</ButtonLink>}
      </div>
      {wasReset && <div className="mb-8"><Notice>The demo is back at its starting point.</Notice></div>}
      {problem && <div className="mb-8"><Problem message={problem.message} onRetry={reload} /></div>}
      {!view && !problem && <Loading what="the invoices" />}
      {view && (
        <div className="space-y-12">
          {hasOwnInvoices ? (
            <>
              <NeedsAPerson runs={view.needsYou} />
              <KeyFigures figures={view.figures} />
              <WhyStopped reasons={view.whyStopped} />
            </>
          ) : (
            <Empty title="You haven't checked an invoice yet">
              <p className="mb-4">Run an example and it will show up here. Below are invoices approved before the demo began.</p>
              <ButtonLink href="/" tone="main">Choose an example</ButtonLink>
            </Empty>
          )}
          <PastRuns runs={view.past} />
          <ResetDemo onDone={showReset} />
        </div>
      )}
    </div>
  );
}
