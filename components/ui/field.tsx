/** Things to type in and choose from. The label, hint and error are always tied to the input for screen readers. */
import { useId, type ComponentProps, type ReactNode } from "react";

interface FieldTexts {
  label: string;
  hint?: string;
  error?: string | null;
}

/** 16 px on touch screens, because phones zoom in on anything smaller. */
const BOX = "w-full rounded-md border bg-sheet px-3 text-ink placeholder:text-ink-faint hover:border-ink-faint focus-visible:border-accent focus-visible:outline-offset-0 disabled:bg-sunken disabled:text-ink-faint max-lg:text-lg";

/** The label above and the hint or error below. */
function Field({ id, label, hint, error, children }: FieldTexts & { id: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block font-medium">{label}</label>
      {children}
      {(error || hint) && <p id={`${id}-help`} className={`mt-1 text-xs ${error ? "text-problem" : "text-ink-faint"}`}>{error ?? hint}</p>}
    </div>
  );
}

function propsFor(id: string, { hint, error }: Omit<FieldTexts, "label">) {
  return { id, "aria-describedby": hint || error ? `${id}-help` : undefined, "aria-invalid": error ? true : undefined };
}

export function TextInput({ label, hint, error, className = "", ...rest }: FieldTexts & ComponentProps<"input">) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input {...propsFor(id, { hint, error })} {...rest} className={`${BOX} h-9 max-lg:h-10 ${error ? "border-problem-dot" : "border-control"} ${className}`} />
    </Field>
  );
}

export function TextArea({ label, hint, error, className = "", ...rest }: FieldTexts & ComponentProps<"textarea">) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <textarea rows={3} {...propsFor(id, { hint, error })} {...rest} className={`${BOX} block py-2 ${error ? "border-problem-dot" : "border-control"} ${className}`} />
    </Field>
  );
}

interface RadioCardsProps<Value extends string> {
  /** The question above the choices. */
  legend: string;
  choices: { value: Value; label: string; note?: string }[];
  value: Value | null;
  onChange: (value: Value) => void;
  disabled?: boolean;
}

/** One answer out of a few, each in its own box with a line that says what it does. */
export function RadioCards<Value extends string>({ legend, choices, value, onChange, disabled }: RadioCardsProps<Value>) {
  const name = useId();
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2">
      <legend className="mb-2 font-medium">{legend}</legend>
      {choices.map((choice) => (
        <label key={choice.value}
          className="grid cursor-pointer grid-cols-[1rem_1fr] gap-2.5 rounded-md border border-rule-strong px-3 py-2 hover:border-ink-ghost hover:bg-sunken has-checked:border-accent has-checked:bg-accent-wash has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
          <input type="radio" name={name} value={choice.value} checked={value === choice.value} onChange={() => onChange(choice.value)}
            className="mt-0.5 size-4 appearance-none rounded-full border border-control bg-sheet outline-none checked:border-5 checked:border-accent" />
          <span>
            <span className="block font-medium">{choice.label}</span>
            {choice.note && <span className="block text-xs text-ink-faint">{choice.note}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
