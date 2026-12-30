/** White boxes that hold one subject each. */
import type { ComponentProps, ReactNode, Ref } from "react";
import { Icon, type IconName } from "@/components/icons";
import { TONES, type Tone } from "./tones";

export function Card({ className = "", ...rest }: ComponentProps<"section">) {
  return <section {...rest} className={`min-w-0 rounded-lg border border-rule bg-sheet ${className}`} />;
}

interface CardHeaderProps {
  title: string;
  /** One short line under the title. */
  note?: ReactNode;
  /** A fact or a small button on the right. */
  end?: ReactNode;
}

export function CardHeader({ title, note, end }: CardHeaderProps) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-3">
      <div className="min-w-0">
        <h2 className="text-base font-semibold">{title}</h2>
        {note && <p className="text-xs text-ink-faint">{note}</p>}
      </div>
      {end && <div className="text-xs text-ink-faint">{end}</div>}
    </div>
  );
}

interface DecisionCardProps {
  tone: Tone;
  icon: IconName;
  /** The coloured strip on top, e.g. "One question for Asha, AP reviewer". */
  strip: string;
  stripEnd?: ReactNode;
  /** The headline: the question or the result. */
  title: ReactNode;
  /** To move the focus here after an answer, when the button that was pressed is gone. */
  titleRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
  className?: string;
}

/** The most important card on a page: a question for a person, a result, or work in progress. */
export function DecisionCard({ tone, icon, strip, stripEnd, title, titleRef, children, className = "" }: DecisionCardProps) {
  const { text, wash, line } = TONES[tone];
  return (
    <section aria-label={strip} className={`min-w-0 overflow-hidden rounded-lg border bg-sheet ${line} ${className}`}>
      <div className={`flex flex-wrap justify-between gap-x-4 border-b px-4 py-2 font-medium ${text} ${wash} ${line}`}>
        <p className="flex min-w-0 gap-2"><Icon name={icon} className="mt-0.5" /> {strip}</p>
        {stripEnd && <div className="tabular-nums max-sm:pl-6">{stripEnd}</div>}
      </div>
      <div className="p-4">
        <h2 ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="scroll-mt-44 text-xl font-semibold wrap-anywhere outline-none">{title}</h2>
        {children}
      </div>
    </section>
  );
}
