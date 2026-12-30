/** Helpers that keep the keyboard and screen readers where the news is. */
import { flushSync } from "react-dom";

/** Use as a ref on the heading of something that has just replaced what the person was using. */
export function focusOnMount(element: HTMLElement | null): void {
  element?.focus();
}

/** For a form that can't be sent yet. `check` marks what is wrong, and then the first marked field gets the focus. */
export function focusFirstError(form: HTMLFormElement, check: () => void): void {
  flushSync(check);
  form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
