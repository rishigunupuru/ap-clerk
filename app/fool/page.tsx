/** Lets a visitor attack the app with a dishonest invoice and see what happens. */
import type { Metadata } from "next";
import { FoolForm } from "@/components/fool/fool-form";

export const metadata: Metadata = { title: "Try to fool it" };

export default function FoolPage() {
  return (
    <div className="pt-6 sm:pt-8">
      <h1 className="text-xl font-semibold tracking-tight">Try to fool it</h1>
      <p className="mt-1 mb-8 max-w-[72ch] text-ink-soft">
        You are a dishonest supplier. The goods on order PO-2012 really arrived, so an honest invoice for them would pass. Change it, send it, and see which rule stops you.
      </p>
      <FoolForm />
    </div>
  );
}
