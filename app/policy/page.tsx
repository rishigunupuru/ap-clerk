/** The company's own policy, and how a new one goes live. */
import type { Metadata } from "next";
import Link from "next/link";
import { PolicyScreen } from "@/components/policy/policy-screen";

export const metadata: Metadata = { title: "Policy" };

export default function PolicyRoute() {
  return (
    <div className="pt-6 sm:pt-8">
      <h1 className="text-xl font-semibold tracking-tight">Policy</h1>
      <p className="mt-1 mb-8 max-w-[72ch] text-ink-soft">
        A policy can only make the limits stricter. It can never loosen one, or switch off a check such as duplicates, the bank account or goods received.{" "}
        <Link href="/how-it-works#always-on" className="text-accent underline underline-offset-4">See what is always on</Link>
      </p>
      <PolicyScreen />
    </div>
  );
}
