/** Buttons, and links that look like buttons. Use one primary button per screen or question. */
import Link from "next/link";
import type { ComponentProps } from "react";
import { Icon, type IconName } from "@/components/icons";

type Tone = "primary" | "secondary" | "quiet" | "danger";
type Size = "small" | "normal" | "large";

const TONE: Record<Tone, string> = {
  primary: "border-accent bg-accent text-sheet hover:border-accent-deep hover:bg-accent-deep",
  secondary: "border-rule-strong bg-sheet text-ink hover:border-ink-ghost hover:bg-sunken",
  danger: "border-problem-line bg-sheet text-problem hover:border-problem-dot hover:bg-problem-wash",
  quiet: "text-accent underline-offset-3 hover:underline",
};
const SIZE: Record<Size, string> = { small: "min-h-8 px-3", normal: "min-h-9 px-3.5", large: "min-h-10 px-4" };
const DISABLED = "disabled:cursor-not-allowed disabled:border-rule disabled:bg-rejected-wash disabled:text-ink-faint";

interface Look {
  tone?: Tone;
  size?: Size;
  icon?: IconName;
}

function classesOf({ tone = "secondary", size = "normal", loading = false }: Look & { loading?: boolean }): string {
  const base = "inline-flex items-center justify-center gap-2 font-medium transition-colors";
  // A quiet button sits inside a line of text, so it has no box. The others are at least 40 px tall on touch screens.
  if (tone === "quiet") return `${base} rounded-sm text-left ${TONE.quiet} disabled:cursor-not-allowed disabled:text-ink-faint disabled:no-underline`;
  return `${base} rounded-md border py-1.5 max-lg:min-h-10 ${SIZE[size]} ${TONE[tone]} ${loading ? "cursor-progress" : DISABLED}`;
}

/** Icons are softer than the words on a white button and match them on the others. */
function ButtonIcon({ name, tone }: { name: IconName; tone?: Tone }) {
  return <Icon name={name} className={tone === undefined || tone === "secondary" ? "text-ink-soft" : ""} />;
}

interface ButtonProps extends Look, ComponentProps<"button"> {
  /** Shows a spinner and stops a second click. */
  loading?: boolean;
}

export function Button({ tone, size, icon, loading = false, disabled, className = "", children, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} disabled={disabled || loading} aria-busy={loading || undefined} className={`${classesOf({ tone, size, loading })} ${className}`}>
      {loading ? <Icon name="working" /> : icon && <ButtonIcon name={icon} tone={tone} />}
      {children}
    </button>
  );
}

export function ButtonLink({ tone, size, icon, className = "", children, ...rest }: Look & ComponentProps<typeof Link>) {
  return (
    <Link {...rest} className={`${classesOf({ tone, size })} ${className}`}>
      {icon && <ButtonIcon name={icon} tone={tone} />}
      {children}
    </Link>
  );
}

/** A button with only an icon. The label is read by screen readers and shown on hover. */
export function IconButton({ icon, label, className = "", ...rest }: { icon: IconName; label: string } & ComponentProps<"button">) {
  return (
    <button type="button" {...rest} aria-label={label} title={label}
      className={`grid size-7 shrink-0 place-items-center rounded-md text-ink-soft hover:bg-rejected-wash hover:text-ink disabled:cursor-not-allowed disabled:text-ink-ghost max-lg:size-10 ${className}`}>
      <Icon name={icon} />
    </button>
  );
}
