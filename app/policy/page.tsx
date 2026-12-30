/** The company's own policy, and how a new one goes live. */
import type { Metadata } from "next";
import { PolicyScreen } from "@/components/policy/policy-screen";
import { PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Policy" };

export default function PolicyRoute() {
  return (
    <>
      <PageHeader title="Policy">A policy can only tighten limits. It can never loosen one, or switch off a check.</PageHeader>
      <PolicyScreen />
    </>
  );
}
