"use client";

import { useId, useRef } from "react";

export function ConfirmRemove({ label, question, onRemove }: { label: string; question: string; onRemove: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  return <>
    <button className="text-link self-center px-2 py-2" type="button" aria-label={label}
      onClick={() => dialog.current?.showModal()}>Xóa</button>
    <dialog ref={dialog} aria-labelledby={title}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-ink/10 bg-white p-5 text-ink shadow-xl backdrop:bg-ink/40">
      <p id={title} className="section-title">{question}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn-soft" autoFocus onClick={() => dialog.current?.close()}>Hủy</button>
        <button type="button" className="btn bg-red-700 hover:bg-red-800" onClick={() => {
          dialog.current?.close();
          onRemove();
        }}>Xóa</button>
      </div>
    </dialog>
  </>;
}
