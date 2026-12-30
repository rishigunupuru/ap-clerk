/** Shown for an address that doesn't exist. */
import { PageHeader } from "@/components/shell/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" />
      <Card>
        <EmptyState icon="search" title="There is no page here" action={<ButtonLink href="/" tone="primary">Go to the overview</ButtonLink>}>
          The address may be mistyped, or the page has moved. Everything is also in the menu.
        </EmptyState>
      </Card>
    </>
  );
}
