"use client";
/** Windows on top of the page: a drawer at the side or a dialog in the middle. The browser keeps the focus inside and closes on Escape. */
import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "./button";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  /** Its name for screen readers. */
  label: string;
  /** Size and position. */
  className: string;
  children: ReactNode;
}

/** The empty window. Use Drawer or Dialog unless you need your own layout. */
export function Modal({ open, onClose, label, className, children }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return dialog.current?.close();
    dialog.current?.showModal();
    // The window itself, not its first field, which would open the keyboard on a phone.
    dialog.current?.focus();
  }, [open]);

  return (
    // The contents fill the window, so a click on the dialog itself is a click outside.
    <dialog ref={dialog} tabIndex={-1} aria-label={label} onClose={onClose} onClick={(event) => event.target === event.currentTarget && onClose()}
      className={`max-w-[100vw] bg-sheet text-ink outline-none backdrop:bg-scrim ${className}`}>
      {open && children}
    </dialog>
  );
}

interface WindowProps {
  open: boolean;
  onClose: () => void;
  title: string;
  note?: ReactNode;
  children: ReactNode;
  /** Buttons at the bottom. */
  footer?: ReactNode;
}

/** Slides in from the right, for the details of one row. */
export function Drawer(props: WindowProps) {
  return (
    <Modal open={props.open} onClose={props.onClose} label={props.title} className="ml-auto h-dvh max-h-none w-108 border-l border-rule transition-transform starting:translate-x-full">
      <WindowContents {...props} />
    </Modal>
  );
}

/** Opens in the middle, for one short task. */
export function Dialog(props: WindowProps) {
  return (
    <Modal open={props.open} onClose={props.onClose} label={props.title} className="m-auto max-h-[calc(100dvh-2rem)] w-110 max-w-[calc(100vw-2rem)] rounded-lg border border-rule shadow-[0_16px_40px_#10212b26]">
      <WindowContents {...props} />
    </Modal>
  );
}

function WindowContents({ title, note, children, footer, onClose }: WindowProps) {
  return (
    <div className="flex h-full max-h-[inherit] flex-col">
      <div className="flex items-start gap-3 border-b border-rule py-4 pr-4 pl-4 sm:pl-6">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{title}</h2>
          {note && <p className="text-ink-soft">{note}</p>}
        </div>
        <IconButton icon="close" label="Close" onClick={onClose} className="ml-auto max-lg:-my-2 max-lg:-mr-2" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">{children}</div>
      {footer && <div className="flex flex-wrap gap-2 border-t border-rule px-4 py-4 sm:px-6">{footer}</div>}
    </div>
  );
}
