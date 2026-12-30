/** Labelled text inputs. The label, hint and error are always tied to the input for screen readers. */
import { useId, type ComponentProps } from "react";

interface FieldTexts {
  label: string;
  hint?: string;
  error?: string | null;
}

const BOX = "w-full rounded border bg-sheet px-3 py-2 text-base text-ink placeholder:text-ink-faint";

function Texts({ id, label, hint, error, children }: FieldTexts & { id: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      {children}
      {(error || hint) && (
        <p id={`${id}-help`} className={`mt-1 text-xs ${error ? "text-held" : "text-ink-soft"}`}>{error ?? hint}</p>
      )}
    </div>
  );
}

export function TextField({ label, hint, error, className = "", ...rest }: FieldTexts & ComponentProps<"input">) {
  const id = useId();
  return (
    <Texts id={id} label={label} hint={hint} error={error}>
      <input id={id} aria-describedby={`${id}-help`} aria-invalid={Boolean(error)} {...rest}
        className={`${BOX} min-h-10 ${error ? "border-held" : "border-rule-strong"} ${className}`} />
    </Texts>
  );
}

export function TextArea({ label, hint, error, className = "", ...rest }: FieldTexts & ComponentProps<"textarea">) {
  const id = useId();
  return (
    <Texts id={id} label={label} hint={hint} error={error}>
      <textarea id={id} rows={2} aria-describedby={`${id}-help`} aria-invalid={Boolean(error)} {...rest}
        className={`${BOX} ${error ? "border-held" : "border-rule-strong"} ${className}`} />
    </Texts>
  );
}
