"use client";
/**
 * Some questions need two people. The second one takes over on purpose, with a button of its own.
 * The answers then appear where that button was, so a double click or a second Enter could approve a payment.
 * That is why the focus goes to the headline, and why the answers can't be pressed right away.
 */
import { useEffect, useState, type RefObject } from "react";

const LOCKED_MS = 600;

export function useTakeOver(title: RefObject<HTMLHeadingElement | null>) {
  const [hasTakenOver, setHasTakenOver] = useState(false);
  const [isLocked, setIsLocked] = useState(true);

  useEffect(() => {
    if (!hasTakenOver) return;
    title.current?.focus();
    const timer = setTimeout(() => setIsLocked(false), LOCKED_MS);
    return () => clearTimeout(timer);
  }, [hasTakenOver, title]);

  return { hasTakenOver, isLocked, takeOver: () => setHasTakenOver(true) };
}
