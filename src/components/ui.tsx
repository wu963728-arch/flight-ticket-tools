"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  );
}

/** A native modal <dialog>. Escape and the × button both call onClose. */
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={
        "m-auto max-h-[90vh] w-[calc(100%-30px)] border border-line bg-paper p-6 text-ink " +
        (wide ? "max-w-[900px]" : "max-w-[600px]")
      }
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={"關閉" + title}
        className="float-right cursor-pointer border-0 bg-transparent text-2xl"
      >
        ×
      </button>
      <h2 className="m-0 text-2xl font-bold">{title}</h2>
      {children}
    </dialog>
  );
}

export function Hero({
  eyebrow,
  title,
  lead,
  aside,
}: {
  eyebrow: string;
  title: ReactNode;
  lead?: string;
  aside: ReactNode;
}) {
  return (
    <div className="grid items-end gap-3 pt-7 pb-7 md:grid-cols-[1.4fr_1fr] md:gap-10 md:pt-11">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="display">{title}</h1>
        {lead && <p className="text-muted">{lead}</p>}
      </div>
      <div className="border-l-2 border-accent pl-5">{aside}</div>
    </div>
  );
}

export function CostTable({ rows }: { rows: [string, string][] }) {
  return (
    <div className="my-3 border-t border-line py-3">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between">
          <span>{label}</span>
          <span>{value}</span>
        </div>
      ))}
    </div>
  );
}
