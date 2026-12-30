/** Grey bars in the places the order will take, so nothing jumps when it arrives. */
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function OrderLoading({ poNumber }: { poNumber: string }) {
  return (
    <div role="status" aria-label={`Loading ${poNumber}`}>
      <PageHeader title={poNumber} back={{ href: "/orders", label: "Back to all orders" }}><Skeleton className="w-80" /></PageHeader>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="grid h-80 content-start gap-6 p-4">
          {["w-40", "w-full", "w-3/4", "w-5/6", "w-2/3"].map((width) => <Skeleton key={width} className={width} />)}
        </Card>
        <Card className="grid h-80 content-start gap-6 p-4 max-xl:hidden">
          {["w-32", "w-full", "w-2/3"].map((width) => <Skeleton key={width} className={width} />)}
        </Card>
      </div>
    </div>
  );
}
