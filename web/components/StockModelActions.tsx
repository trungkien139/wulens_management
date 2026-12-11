"use client";

import { useId, useRef, type FormEvent } from "react";
import { ConfirmRemove } from "./ConfirmRemove";
import { Field, FormMessage, useMutation } from "./Fields";

export function StockModelActions({ id, name, price, costPrice }: { id: number; name: string; price: number | null; costPrice: number | null }) {
  const mutation = useMutation();
  const priceDialog = useRef<HTMLDialogElement>(null);
  const priceTitle = useId();

  async function archive() {
    await mutation.save(`/stock/models/${id}/archive`, {}, "PATCH");
  }

  async function updatePrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const cost = String(data.get("costPrice") ?? "");
    const result = await mutation.save(`/stock/models/${id}/price`,
      { price: Number(data.get("price")), costPrice: cost === "" ? null : Number(cost) }, "PATCH");
    if (result) priceDialog.current?.close();
  }

  return <div className="stack items-start">
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn-soft" type="button" disabled={mutation.pending}
        aria-label={`Điền giá cho ${name}`} onClick={() => priceDialog.current?.showModal()}>
        {price === null ? "Điền giá" : costPrice === null ? "Sửa giá, thêm giá vốn" : "Sửa giá"}
      </button>
      {mutation.pending ? <p className="muted" role="status">Đang lưu…</p> :
        <ConfirmRemove label={`Xóa mẫu ${name}`} question={`Xóa mẫu ${name} khỏi kho và danh sách bán?`} onRemove={archive} />}
    </div>
    <dialog ref={priceDialog} aria-labelledby={priceTitle}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-ink/10 bg-white p-5 text-ink shadow-xl backdrop:bg-ink/40">
      <form className="stack" onSubmit={updatePrice}>
        <p id={priceTitle} className="section-title">{name}</p>
        <Field label="Giá bán (₫/chiếc)">
          <input key={price} name="price" type="number" required min="0" max="2147483647" step="0.5" defaultValue={price ?? ""} />
        </Field>
        <Field label="Giá vốn (₫/chiếc), để tính lãi">
          <input key={costPrice} name="costPrice" type="number" min="0" max="2147483647" step="0.5" defaultValue={costPrice ?? ""} />
        </Field>
        <FormMessage error={mutation.error} success="" />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-soft" onClick={() => priceDialog.current?.close()}>Hủy</button>
          <button type="submit" className="btn" disabled={mutation.pending}>{mutation.pending ? "Đang lưu…" : "Lưu giá"}</button>
        </div>
      </form>
    </dialog>
    <FormMessage error={mutation.error} success="" />
  </div>;
}
