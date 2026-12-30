/** Every sentence of the policy with what the app does about it, so nothing is dropped silently. */
import { Icon, type IconName } from "@/components/icons";
import type { PolicySentence } from "@/lib/views";

const MARKS: Record<PolicySentence["status"], { word: string; icon: IconName; colour: string; meaning: string }> = {
  applied: { word: "Applied", icon: "check-circle", colour: "text-approved", meaning: "" },
  always_on: { word: "Always on", icon: "lock", colour: "text-accent", meaning: "A built-in check decides this, and no policy can change it." },
  not_supported: { word: "Can't do this yet", icon: "dash", colour: "text-ink-soft", meaning: "AP Clerk has no check for this, so someone still has to do it." },
  unclear: { word: "Unclear", icon: "question", colour: "text-review", meaning: "This can't be turned into a fixed rule. Write it with a number, or leave it to people." },
};

export function SentenceList({ sentences }: { sentences: PolicySentence[] }) {
  return (
    <ol className="divide-y divide-rule border-y border-rule text-sm">
      {sentences.map(({ id, text, status, effect }) => {
        const { word, icon, colour, meaning } = MARKS[status];
        return (
          <li key={id} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[1fr_9.5rem]">
            <div>
              <p>&ldquo;{text}&rdquo;</p>
              <p className="mt-0.5 text-ink-soft">{effect ? `${effect}.` : meaning}</p>
            </div>
            <p className="flex items-start gap-1.5 font-medium sm:pt-px"><Icon name={icon} className={`mt-0.5 ${colour}`} />{word}</p>
          </li>
        );
      })}
    </ol>
  );
}
