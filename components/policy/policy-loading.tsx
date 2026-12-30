/** The shape of the Policy page while it loads, so nothing jumps when the values arrive. */
import { Card, CardHeader } from "@/components/ui/card";
import { LoadingRows, Table, Th } from "@/components/ui/table";

export function PolicyLoading() {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <p role="status" className="sr-only">Loading the policy</p>
      <Card>
        <CardHeader title="Settings that apply now" />
        <Table label="Settings that apply now" head={<><Th className="w-2/5">Setting</Th><Th>Now</Th><Th>Comes from</Th><Th>A policy may set</Th></>}>
          <LoadingRows columns={4} />
        </Table>
      </Card>
    </div>
  );
}
