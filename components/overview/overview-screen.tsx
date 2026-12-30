"use client";
/** The overview. The headline, the buttons and the examples need no server, so they are there at once. The figures follow. */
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

  return (
    <>
      <OverviewHeader />
      {problem && view && <Banner kind="problem" className="mb-4" end={<Button size="small" onClick={reload}>Try again</Button>}>These figures may be out of date. {problem.message}</Banner>}
      {!failed && <Figures view={view} />}
      {/* Below 1400 px there is one column, with the examples first. "contents" lets both groups share that column. */}
      <div className="grid grid-cols-1 gap-4 min-[87.5rem]:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="grid content-start gap-4 max-[87.5rem]:contents">
          {failed ? <Card><ErrorState title="The invoices couldn't be loaded" message={problem.message} onRetry={reload} /></Card> : (
            <>
              <div className="grid grid-cols-1 gap-4 max-md:order-3 md:grid-cols-3 md:max-[87.5rem]:order-2"><Charts view={view} /></div>
              <Queue runs={view?.invoices ?? null} className="max-md:order-2 md:max-[87.5rem]:order-3" />
            </>
          )}
        </div>
        <div className="grid content-start gap-4 max-[87.5rem]:contents">
          <GuidedExamples className="max-[87.5rem]:order-1" />
          <div className="grid gap-4 max-[87.5rem]:order-4 md:max-[87.5rem]:grid-cols-2">
            {!failed && <WhoItWaitsFor needsPerson={view?.needsPerson ?? null} />}
            <WhoDecidesWhat />
          </div>
        </div>
      </div>
      <p role="status" className="sr-only">{view ? `Loaded. ${view.needsPerson.count} of ${view.invoices.length} invoices need a person.` : failed ? "" : "Loading the invoices"}</p>
    </>
  );
}
