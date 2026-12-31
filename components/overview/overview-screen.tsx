"use client";
/** The overview. The headline, the buttons and the examples need no server, so they are there at once. The figures follow. */
import { useState } from "react";
import { useShell } from "@/components/shell/shell-state";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/empty-state";
import { useReloadWhileRunning } from "@/components/invoices/use-reload-while-running";
import { useLoad } from "@/lib/client/use-load";
import type { DashboardView } from "@/lib/views";
import { Charts } from "./charts";
import { Figures } from "./figures";
import { GuidedExamples } from "./guided-examples";
import { OverviewHeader } from "./overview-header";
import { Queue } from "./queue";
import { WhoDecidesWhat } from "./who-decides-what";
import { WhoItWaitsFor } from "./who-it-waits-for";

export function OverviewScreen() {
  const { data: view, problem, reload } = useLoad<DashboardView>("/api/dashboard");
  useReloadWhileRunning(view?.invoices, reload);
  const failed = problem !== null && view === null;
  const { refreshWaiting } = useShell();
  const [wasReset, setWasReset] = useState(false);

  function showReset() {
    setWasReset(true);
    reload();
    refreshWaiting();
  }

  return (
    <>
      <OverviewHeader />
      {wasReset && <Banner kind="success" title="The demo is back at its starting point" className="mb-4">The example invoices, orders and deliveries are as they were when you arrived.</Banner>}
      {problem && view && <Banner kind="problem" className="mb-4" end={<Button size="small" onClick={reload}>Try again</Button>}>These figures may be out of date. {problem.message}</Banner>}
      {!failed && <Figures view={view} />}
      {/* Phones and laptops show these three parts in this order, so the keyboard follows it. From 1400 px on, the first and the last move to a column on the right. */}
      <div className="grid grid-cols-1 gap-4 min-[87.5rem]:grid-cols-[minmax(0,1fr)_19rem] min-[87.5rem]:grid-rows-[auto_1fr]">
        <GuidedExamples onReset={showReset} className="min-[87.5rem]:col-start-2" />
        <div className="grid grid-cols-1 content-start gap-4 min-[87.5rem]:col-start-1 min-[87.5rem]:row-span-2 min-[87.5rem]:row-start-1">
          {failed ? <Card><ErrorState title="The invoices couldn't be loaded" message={problem.message} onRetry={reload} /></Card> : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3"><Charts view={view} /></div>
              <Queue runs={view?.invoices ?? null} />
            </>
          )}
        </div>
        <div className="grid content-start gap-4 md:max-[87.5rem]:grid-cols-2 min-[87.5rem]:col-start-2">
          {!failed && <WhoItWaitsFor needsPerson={view?.needsPerson ?? null} />}
          <WhoDecidesWhat />
        </div>
      </div>
      <p role="status" className="sr-only">{view ? `Loaded. ${view.needsPerson.count} of ${view.invoices.length} invoices need a person.` : failed ? "" : "Loading the invoices"}</p>
    </>
  );
}
