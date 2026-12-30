/** One small set of line icons, drawn on a 16 by 16 grid. Icons never carry meaning alone: a word is always next to them. */

const PATHS = {
  "check-circle": "M8 1.75a6.25 6.25 0 1 0 0 12.5a6.25 6.25 0 0 0 0-12.5M5.25 8.25l2 2l3.5-4.25",
  pause: "M8 1.75a6.25 6.25 0 1 0 0 12.5a6.25 6.25 0 0 0 0-12.5M6.5 5.75v4.5M9.5 5.75v4.5",
  question: "M8 1.75a6.25 6.25 0 1 0 0 12.5a6.25 6.25 0 0 0 0-12.5M6.25 6.4c0-1 .75-1.65 1.75-1.65s1.75.65 1.75 1.6c0 1.25-1.75 1.3-1.75 2.65M8 11.2v.05",
  stop: "M5.4 1.75h5.2l3.65 3.65v5.2l-3.65 3.65h-5.2l-3.65-3.65v-5.2zM5 8h6",
  "cross-circle": "M8 1.75a6.25 6.25 0 1 0 0 12.5a6.25 6.25 0 0 0 0-12.5M5.9 5.9l4.2 4.2M10.1 5.9l-4.2 4.2",
  warning: "M8 2l6.5 11.5h-13zM8 6.5v3.25M8 11.6v.05",
  working: "M8 1.75a6.25 6.25 0 1 1 -6.25 6.25",
  waiting: "M8 1.75a6.25 6.25 0 1 0 0 12.5a6.25 6.25 0 0 0 0-12.5",
  dash: "M4 8h8",
  note: "M8 1.75a6.25 6.25 0 1 0 0 12.5a6.25 6.25 0 0 0 0-12.5M8 7.25v3.75M8 4.9v.05",
  person: "M8 2.25a2.75 2.75 0 1 0 0 5.5a2.75 2.75 0 0 0 0-5.5M2.75 13.75c.4-2.6 2.5-4 5.25-4s4.85 1.4 5.25 4",
  upload: "M8 10.5v-8M4.75 5.5l3.25-3.25l3.25 3.25M2.25 10.5v3h11.5v-3",
  file: "M3.75 1.75h5.5l3 3v9.5h-8.5zM9.25 1.75v3h3",
  lock: "M4 7.25h8v6.5h-8zM5.5 7.25v-2a2.5 2.5 0 0 1 5 0v2",
  "chevron-down": "M4 6.25l4 4l4-4",
  "chevron-right": "M6.25 4l4 4l-4 4",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${name === "working" ? "animate-spin" : ""} ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
