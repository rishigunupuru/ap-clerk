/** Grey shapes in the places the invoice page will fill, for the moment before the first answer from the server. */
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceFile } from "./invoice-file";

export function LoadingRun() {
  return (
    <div aria-busy="true">
      <h1 className="sr-only">Loading the invoice</h1>
      <div className="mb-5 grid h-14 content-center gap-3"><Skeleton className="h-4 w-80" /><Skeleton className="w-60" /></div>
      <Card className="mb-4 flex h-[4.125rem] items-center px-4"><Skeleton className="w-full" /></Card>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[min(27rem,37.5%)_minmax(0,1fr)]">
        <InvoiceFile file={null} />
        <Card className="grid content-start gap-4 p-4 max-xl:order-first"><Skeleton className="h-4 w-72" /><Skeleton className="w-96" /><Skeleton className="w-80" /></Card>
      </div>
    </div>
  );
}
