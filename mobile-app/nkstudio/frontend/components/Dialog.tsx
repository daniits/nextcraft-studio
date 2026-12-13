"use client";

import { useEffect, useRef } from "react";
import { IconClose } from "./Icons";

type Props = {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  className?: string;
  children: React.ReactNode;
};

/** Native <dialog> wrapper: focus trap, Esc to close, backdrop click, scroll lock. */
export default function Dialog({ open, onClose, labelledBy, className = "", children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      document.documentElement.classList.add("no-scroll");
    } else if (!open && el.open) {
      el.close();
    }
    if (!open) document.documentElement.classList.remove("no-scroll");
  }, [open]);

  // If the dialog is removed while open, give the page its scrollbar back
  useEffect(() => () => document.documentElement.classList.remove("no-scroll"), []);

  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog__panel">
        <button type="button" className="dialog__close" onClick={onClose} aria-label="Close">
          <IconClose />
        </button>
        {children}
      </div>
    </dialog>
  );
}
