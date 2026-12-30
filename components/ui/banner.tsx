/** A message across the width of a card or page: something to know, something that worked, something to look at. */
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";
import { TONES, type Tone } from "./tones";

type Kind = "info" | "success" | "attention" | "problem";

const KINDS: Record<Kind, { tone: Tone; icon: IconName }> = {
  info: { tone: "accent", icon: "note" },
  success: { tone: "approved", icon: "check-circle" },
  attention: { tone: "held", icon: "alert" },
  problem: { tone: "problem", icon: "warning" },
};

interface BannerProps {
  kind?: Kind;
  /** Replaces the usual icon, e.g. "package-check" for a delivery. */
  icon?: IconName;
  title?: string;
  children?: ReactNode;
  /** A time or a small button on the right. */
  end?: ReactNode;
  className?: string;
}

export function Banner({ kind = "info", icon, title, children, end, className = "" }: BannerProps) {
  const { tone, icon: usual } = KINDS[kind];
  const { wash, line, text } = TONES[tone];
  return (
    <div role={kind === "problem" ? "alert" : "status"} className={`flex items-start gap-3 rounded-lg border px-4 py-3 ${wash} ${line} ${className}`}>
      <Icon name={icon ?? usual} size={18} className={`mt-px ${text}`} />
      <div className="flex min-w-0 flex-1 gap-x-4 gap-y-2 max-sm:flex-col sm:items-center">
        <div className="min-w-0 flex-1">
          {title && <p className="text-base font-semibold">{title}</p>}
          {children && <div className="text-ink-soft">{children}</div>}
        </div>
        {end && <div className="shrink-0 text-xs text-ink-soft">{end}</div>}
      </div>
    </div>
  );
}
