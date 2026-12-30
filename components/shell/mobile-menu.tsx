"use client";
/** The menu button on phones and tablets. It slides the sidebar in from the left. */
import { Suspense, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { InvoiceSearch } from "./invoice-search";
import { SidebarContents } from "./sidebar";

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <IconButton icon="menu" label="Open the menu" aria-expanded={open} onClick={() => setOpen(true)} className="-ml-3 lg:hidden" />
      <Modal open={open} onClose={close} label="Menu" className="h-dvh max-h-none w-80 transition-transform starting:-translate-x-full">
        <SidebarContents onNavigate={close}>
          <Suspense><InvoiceSearch onSearch={close} className="mx-3 mb-3 sm:hidden" /></Suspense>
        </SidebarContents>
      </Modal>
    </>
  );
}
