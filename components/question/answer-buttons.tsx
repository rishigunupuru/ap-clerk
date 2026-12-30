/** One button per answer, for questions that need nothing typed. When neither answer is the usual one, both buttons look the same. */
import type { IconName } from "@/components/icons";
import { Button, ButtonLink } from "@/components/ui/button";
import type { Action, Choice } from "@/lib/types";

export interface AnswersProps {
  choices: Choice[];
  sending: Action | null;
  onSend: (action: Action) => void;
  /** Where a delivery for this invoice is recorded. */
  deliveryHref: string;
}

/** `isLocked` keeps the buttons from being pressed for a moment. See use-take-over.ts. */
export function AnswerButtons({ choices, sending, onSend, deliveryHref, isLocked }: AnswersProps & { isLocked: boolean }) {
  return (
    <div className="@container mt-4">
      {/* Side by side where the card itself is wide enough. */}
      <div className="grid gap-3 @md:grid-cols-2">
        {choices.map((choice) => {
          const isUsual = choice.tone === "main";
          const look = { size: "large", icon: iconOf(choice), tone: isUsual ? "primary" : "secondary", className: `text-left text-balance @md:last:odd:col-span-2 ${isUsual ? "" : "border-ink-ghost!"}` } as const;
          return choice.opens === "delivery"
            ? <ButtonLink key={choice.label} {...look} href={deliveryHref}>{choice.label}</ButtonLink>
            : <Button key={choice.label} {...look} loading={sending === choice.action} disabled={isLocked || sending !== null} onClick={() => onSend(choice.action)}>{choice.label}</Button>;
        })}
      </div>
    </div>
  );
}

function iconOf({ action, opens }: Choice): IconName {
  if (opens === "delivery") return "package";
  return action.type === "reject" ? "close" : "check";
}
