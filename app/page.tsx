/** The first screen. It is plain HTML with no database behind it, so it appears at once. */
import Image from "next/image";
import Link from "next/link";
import { ExampleList } from "@/components/home/example-list";
import { MainExample } from "@/components/home/main-example";
import { UploadBox } from "@/components/home/upload-box";
// A picture of public/samples/NOS-360-scan.pdf, the invoice the main button runs.
import messyScan from "@/components/home/messy-scan.jpg";

const LINK = "text-accent underline underline-offset-4";

export default function Home() {
  return (
    <div className="grid gap-x-16 gap-y-10 pt-8 sm:pt-12 lg:grid-cols-[7fr_5fr] lg:gap-y-14">
      <div className="lg:self-center">
        <h1 className="text-xl font-semibold tracking-tight sm:max-w-[30ch] sm:text-[2.125rem] sm:leading-[1.2]">
          AP Clerk reads supplier invoices, checks them against orders and deliveries, and asks the right person when something is wrong.
        </h1>
        <MainExample />
      </div>
      <figure className="h-44 overflow-hidden rounded border border-rule sm:h-64 lg:h-[23rem]">
        <Image src={messyScan} alt="A crooked, speckled scan of a tax invoice for Rs. 89,680 from Nimbus Office Systems" preload sizes="(min-width: 1024px) 480px, 100vw" className="w-full" />
      </figure>
      <div className="lg:order-last">
        <UploadBox />
        <p className="mt-10 border-t border-rule pt-4 text-sm text-ink-soft">
          Claude only reads the invoice. Fixed rules decide. People make every judgement call.{" "}
          <Link href="/how-it-works" className={LINK}>See the rules</Link> or <Link href="/fool" className={LINK}>try to fool it</Link>.
        </p>
      </div>
      <ExampleList />
    </div>
  );
}
