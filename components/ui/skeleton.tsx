/** A grey bar where words are still loading. Set the width with a class, e.g. "w-28". */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`inline-block h-2 max-w-full animate-pulse rounded-sm bg-rule align-middle ${className}`} />;
}
