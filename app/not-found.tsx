/** Shown for an address that doesn't exist. */
import { ButtonLink } from "@/components/button";
import { Empty } from "@/components/notice";

export default function NotFound() {
  return (
    <div className="pt-16">
      <Empty title="There is no page here">
        <p className="mb-4">The address may be mistyped, or the page has moved.</p>
        <ButtonLink href="/" tone="main">Go to the first screen</ButtonLink>
      </Empty>
    </div>
  );
}
