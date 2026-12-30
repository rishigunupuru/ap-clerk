"use client";
/** A short extra note on hover or keyboard focus. Never put anything here that people need in order to act. */
import { useId, useState, type KeyboardEvent, type ReactNode, type SyntheticEvent } from "react";

const HALF_WIDTH = 120;

interface TooltipProps {
  text: ReactNode;
  children: ReactNode;
  /** Set this when the children can't be focused themselves, so keyboard users can reach the note. */
  focusable?: boolean;
  className?: string;
}

export function Tooltip({ text, children, focusable = false, className = "" }: TooltipProps) {
  const id = useId();
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);

  /** Above the middle of the item, but never outside the window. */
  function show(event: SyntheticEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const middle = box.left + box.width / 2;
    setSpot({ left: Math.max(HALF_WIDTH + 8, Math.min(middle, window.innerWidth - HALF_WIDTH - 8)), top: box.top - 6 });
  }
  const hide = () => setSpot(null);

  return (
    <span tabIndex={focusable ? 0 : undefined} aria-describedby={spot ? id : undefined} className={className}
      onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}
      onKeyDown={(event: KeyboardEvent) => event.key === "Escape" && hide()}>
      {children}
      {spot && (
        <span id={id} role="tooltip" style={spot} className="pointer-events-none fixed z-50 w-max max-w-60 -translate-x-1/2 -translate-y-full rounded bg-ink px-2 py-1.5 text-left text-xs font-normal whitespace-normal text-sheet">
          {text}
        </span>
      )}
    </span>
  );
}
