/** One trick to switch on, with a box to type your own value once it is on. */
import type { ReactNode } from "react";

interface TrickCardProps {
  name: string;
  detail: string;
  isOn: boolean;
  onSwitch: (isOn: boolean) => void;
  /** The box for the value. Only shown while the trick is on. */
  children: ReactNode;
}

export function TrickCard({ name, detail, isOn, onSwitch, children }: TrickCardProps) {
  return (
    <div className={`rounded-md border ${isOn ? "border-accent-line bg-accent-wash" : "border-rule-strong"}`}>
      <label className="flex cursor-pointer gap-2.5 px-3 py-2.5">
        <input type="checkbox" checked={isOn} onChange={(event) => onSwitch(event.target.checked)} className="mt-0.5 size-4 shrink-0 accent-accent" />
        <span>
          <span className="block font-medium">{name}</span>
          <span className="block text-xs text-ink-faint">{detail}</span>
        </span>
      </label>
      {isOn && <div className="px-3 pb-3 sm:pl-9.5">{children}</div>}
    </div>
  );
}
