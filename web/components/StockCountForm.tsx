"use client";

import { useState, type FormEvent } from "react";
import type { WarehouseCode } from "@/lib/warehouse";
import { power } from "@/lib/format";
import { FormMessage, useMutation } from "./Fields";

export type CountModel = {
  id: number;
  name: string;
  sku: string;
  variants: { id: number; power: string; quantity: number }[];
};

type CountLine = {
  id: number;
  modelId: number;
  name: string;
  sku: string;
  power: number;
  expectedQuantity: number;
  quantity: number;
};

export function StockCountForm({ warehouse, models }: { warehouse: WarehouseCode; models: CountModel[] }) {
  const mutation = useMutation();
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [reason, setReason] = useState("");
  const [review, setReview] = useState<{ reason: string; lines: CountLine[] } | null>(null);
  const [formError, setFormError] = useState("");
  const allLines = models.flatMap(model => model.variants.map(variant => ({
    id: variant.id,
    modelId: model.id,
    name: model.name,
    sku: model.sku,
    power: Number(variant.power),
    expectedQuantity: variant.quantity,
  })));

  function prepareReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const selected: CountLine[] = [];
    for (const line of allLines) {
      const raw = String(formData.get(`count-${line.id}`) ?? "").trim();
      if (!raw) continue;
      const quantity = Number(raw);
      if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > 2147483647) {
        setFormError(`Số đếm của ${line.name} · ${power(line.power)} không hợp lệ.`);
        return;
      }
      selected.push({ ...line, quantity });
    }
    if (!selected.length) {
      setFormError("Nhập số đếm thực tế cho ít nhất một độ.");
      return;
    }
    const note = String(formData.get("reason") ?? "").trim();
    if (!note) {
      setFormError("Nhập lý do kiểm kê trước khi tiếp tục.");
      return;
    }
    setFormError("");
    setReview({ reason: note, lines: selected });
  }

  async function confirmCount() {
    if (!review) return;
    const result = await mutation.save<{ adjusted: number; unchanged: number }>("/stock/count", {
      warehouse,
      reason: review.reason,
      lines: review.lines.map(line => ({
        modelId: line.modelId,
        power: line.power,
        expectedQuantity: line.expectedQuantity,
        quantity: line.quantity,
      })),
    });
    if (result) {
      setReview(null);
      setCounts({});
      setReason("");
      mutation.setSuccess(`Đã lưu kiểm kê kho ${warehouse}: ${result.adjusted} độ điều chỉnh, ${result.unchanged} độ khớp tồn.`);
    }
  }

  return (
    <div className="stack">
      <form className="card stack" onSubmit={prepareReview}>
        <p className="muted">Để trống các độ chưa đếm. Mỗi dòng hiển thị tồn trên hệ thống; số chênh lệch sẽ được tính trước khi lưu.</p>
        <label className="field max-w-xl">
          <span>Lý do kiểm kê</span>
          <input name="reason" value={reason} maxLength={500} onChange={event => {
            setReason(event.target.value);
            setReview(null);
          }} placeholder="Ví dụ: Kiểm kê định kỳ ngày 11/12" required />
        </label>
        {!allLines.length && <p className="muted">Kho {warehouse} chưa có độ lens để kiểm kê.</p>}
        {!!allLines.length && <div className="grid grid-cols-[minmax(4rem,0.7fr)_minmax(5rem,1fr)_minmax(6rem,1fr)_minmax(5rem,0.8fr)] gap-2 px-2 text-xs font-semibold text-ink/70 sm:gap-4 sm:px-3">
          <span>Độ</span><span className="text-right">Trên hệ thống</span><span className="text-right">Đếm thực tế</span><span className="text-right">Chênh lệch</span>
        </div>}
        {models.map(model => model.variants.length > 0 && <section key={model.id} className="stack rounded-xl border border-ink/10 p-3 sm:p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">{model.name}</h2><span className="muted">{model.sku}</span>
          </div>
          <div className="grid gap-2">
            {model.variants.map(variant => {
              const difference = counts[variant.id] === undefined || counts[variant.id] === ""
                ? undefined : Number(counts[variant.id]) - variant.quantity;
              return <div key={variant.id} className="grid grid-cols-[minmax(4rem,0.7fr)_minmax(5rem,1fr)_minmax(6rem,1fr)_minmax(5rem,0.8fr)] items-center gap-2 rounded-lg bg-paper p-2 text-sm sm:gap-4 sm:px-3">
                <span className="font-medium">{power(Number(variant.power))}</span>
                <span className="text-right tabular-nums">{variant.quantity.toLocaleString("vi-VN")}</span>
                <input aria-label={`Số đếm ${model.name} độ ${power(Number(variant.power))}`} name={`count-${variant.id}`}
                  type="number" min="0" max="2147483647" step="1" inputMode="numeric"
                  className="w-full rounded-lg border border-ink/15 bg-white px-2 py-2 text-right tabular-nums"
                  value={counts[variant.id] ?? ""} onChange={event => {
                    setCounts(current => ({ ...current, [variant.id]: event.target.value }));
                    setReview(null);
                  }} />
                <span className={`text-right tabular-nums ${difference === undefined || difference === 0 ? "muted" : difference > 0 ? "text-brand" : "text-danger"}`}>
                  {difference === undefined ? "—" : difference > 0 ? `+${difference}` : difference.toLocaleString("vi-VN")}
                </span>
              </div>;
            })}
          </div>
        </section>)}
        <FormMessage error={formError || mutation.error} success={mutation.success} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn self-start" disabled={!allLines.length || mutation.pending}>Xem chênh lệch</button>
          {review && <button type="button" className="btn self-start" disabled={mutation.pending} onClick={() => void confirmCount()}>
            {mutation.pending ? "Đang lưu…" : `Xác nhận ${review.lines.filter(line => line.quantity !== line.expectedQuantity).length} điều chỉnh`}
          </button>}
          {review && <button type="button" className="btn-soft self-start" onClick={() => setReview(null)}>Sửa số đếm</button>}
        </div>
      </form>
      {review && <section className="card stack" aria-live="polite">
        <h2 className="section-title">Xác nhận kiểm kê kho {warehouse}</h2>
        <p>Lý do: <b>{review.reason}</b></p>
        <p>{review.lines.length} độ đã kiểm đếm · {review.lines.filter(line => line.quantity !== line.expectedQuantity).length} độ chênh lệch.</p>
        {review.lines.some(line => line.quantity !== line.expectedQuantity) && <ul className="space-y-1 text-sm">
          {review.lines.filter(line => line.quantity !== line.expectedQuantity).map(line => <li key={line.id}>
            {line.sku} · {line.name} · {power(line.power)}: {line.expectedQuantity} → {line.quantity}
          </li>)}
        </ul>}
      </section>}
    </div>
  );
}
