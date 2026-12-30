/** A search box. The label is read by screen readers; the placeholder says it on screen. */
import type { ComponentProps } from "react";
import { Icon } from "@/components/icons";

interface SearchInputProps extends ComponentProps<"input"> {
  label: string;
  /** A key that jumps here, shown at the right end. */
  hint?: string;
}

export function SearchInput({ label, hint, className = "", ...rest }: SearchInputProps) {
  return (
    <span className={`relative block ${className}`}>
      <Icon name="search" size={14} className="pointer-events-none absolute inset-y-0 left-2.5 my-auto text-ink-faint" />
      <input type="search" aria-label={label} autoComplete="off" {...rest}
        className={`peer h-8 w-full rounded-md border border-rule-strong bg-sunken pl-8 text-ink placeholder:text-ink-faint hover:border-ink-ghost focus-visible:border-accent focus-visible:bg-sheet focus-visible:outline-offset-0 max-lg:h-10 max-lg:text-lg pr-2 ${hint ? "lg:pr-9" : ""}`} />
      {hint && (
        <kbd aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2 my-auto h-[1.125rem] rounded border border-rule-strong bg-sheet px-1.5 font-sans text-2xs leading-4 font-medium text-ink-faint peer-focus:hidden max-lg:hidden">
          {hint}
        </kbd>
      )}
    </span>
  );
}
