/** Use as a ref on the heading of something that has just replaced what the person was using, so the keyboard and screen readers follow. */
export function focusOnMount(element: HTMLElement | null): void {
  element?.focus();
}
