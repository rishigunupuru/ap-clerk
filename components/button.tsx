/** Buttons, and links that look like buttons. One "main" button per screen or question. */
import Link from "next/link";
import type { ComponentProps } from "react";
import { Icon } from "./icons";

type Tone = "main" | "plain" | "danger" | "quiet";
type Size = "normal" | "large";

const TONES: Record<Tone, string> = {
  main: "border-accent bg-accent text-sheet hover:border-accent-deep hover:bg-accent-deep",
  plain: "border-rule-strong bg-sheet text-ink hover:border-ink",
  danger: "border-rule-strong bg-sheet text-blocked hover:border-blocked",
  quiet: "border-transparent text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent",
};

function look(tone: Tone, size: Size): string {
  const box = tone === "quiet" ? "px-0" : size === "large" ? "px-5" : "px-4";
  const height = size === "large" ? "min-h-12 py-2.5 text-lg" : "min-h-10 py-2 text-sm";
  return `inline-flex items-center justify-center gap-2 rounded border text-left font-medium transition-colors ${box} ${height} ${TONES[tone]}`;
}

interface ButtonProps extends ComponentProps<"button"> {
  tone?: Tone;
  size?: Size;
  /** Shows a spinner and stops a second click. */
  busy?: boolean;
}

export function Button({ tone = "plain", size = "normal", busy = false, disabled, className = "", children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy}
      className={`${look(tone, size)} ${busy ? "cursor-progress" : "disabled:cursor-not-allowed disabled:opacity-50"} ${className}`}
    >
      {busy && <Icon name="working" />}
      {children}
    </button>
  );
}

interface ButtonLinkProps extends ComponentProps<typeof Link> {
  tone?: Tone;
  size?: Size;
}

export function ButtonLink({ tone = "plain", size = "normal", className = "", ...rest }: ButtonLinkProps) {
  return <Link {...rest} className={`${look(tone, size)} ${className}`} />;
}
