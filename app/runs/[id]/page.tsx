/** One invoice, while it is being checked and afterwards. Everything on it is fetched by the browser. */
import type { Metadata } from "next";
import { RunScreen } from "@/components/run/run-screen";

export const metadata: Metadata = { title: "Invoice" };

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RunScreen key={id} id={id} />;
}
