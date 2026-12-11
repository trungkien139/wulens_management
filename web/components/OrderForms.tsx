"use client";

import { useState, type FormEvent } from "react";
import { packingNotice, STATUS } from "@/lib/format";
import { Field, FormMessage, type LensModel, type Accessory, fieldValue, useMutation } from "./Fields";
import { OrderLensFields } from "./OrderLensFields";
import { useOptimisticStatus } from "./OrderStatus";
import { CustomerFields } from "./CustomerFields";
import { formState, type SavedOrder } from "@/lib/order-form";

function PackingFields({ packed: initiallyPacked = false, status }: { packed?: boolean; status?: string }) {
  const [packed, setPacked] = useState(initiallyPacked);
  const notice = packingNotice({ packed, status });
  return <>
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-semibold">Đóng gói</legend>
      <input type="hidden" name="packed" value={packed ? "yes" : "no"} />
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!packed} className={packed ? "btn-soft" : "btn"} onClick={() => setPacked(false)}>Chưa gói</button>
        <button type="button" aria-pressed={packed} className={packed ? "btn" : "btn-soft"} onClick={() => setPacked(true)}>Đã gói</button>
      </div>
    </fieldset>
    <div className="sm:col-span-2" aria-live="polite">
      {notice && <p className={`rounded-xl border px-3 py-2 text-sm font-semibold ${notice.tone}`}>{notice.label}</p>}
    </div>
  </>;
}

// Creates an order, edits one when `order` is given, or swaps the products of a delivered order when `exchange` is set.
export function OrderForm({ models, accessories, order, exchange = false }: {
  models: LensModel[]; accessories: Accessory[]; order?: SavedOrder; exchange?: boolean;
}) {
  const mutation = useMutation();
  const [shippingFee, setShippingFee] = useState(order?.shippingFee ? String(order.shippingFee) : "");
  const [formError, setFormError] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    const items: { quantity: number }[] = JSON.parse(fieldValue(data, "items"));
    const freePairs: unknown[] = JSON.parse(fieldValue(data, "freePairs"));
    const buyTwoGetOne = data.get("buyTwoGetOne") === "on";
    const paidCount = items.reduce((total, item) => total + item.quantity, 0);
    if (!paidCount || (buyTwoGetOne && freePairs.length !== Math.floor(paidCount / 4))) {
      setFormError(!paidCount ? "Thêm ít nhất một sản phẩm vào đơn." : "Chọn đủ các đôi tặng hoặc tắt khuyến mãi trước khi lưu.");
      return;
    }
    const fee = Number(shippingFee);
    if (fee > 2147483647) {
      setFormError("Phí vận chuyển vượt quá giới hạn cho phép.");
      return;
    }
    setFormError("");
    setSavingDraft(data.get("draft") === "yes");
    const saved = await mutation.save<{ id: number }>(order ? `/orders/${order.id}${exchange ? "/exchange" : ""}` : "/orders", {
      customer: {
        name: fieldValue(data, "name"),
        phone: fieldValue(data, "phone"),
        address: fieldValue(data, "address") || undefined,
      },
      orderDate: fieldValue(data, "date") || undefined,
      packed: exchange ? order?.packed ?? true : data.get("packed") === "yes",
      reason: exchange ? fieldValue(data, "reason") || undefined : undefined,
      note: fieldValue(data, "note") || undefined,
      trackingCode: fieldValue(data, "trackingCode") || undefined,
      shippingFee: fee,
      items,
      sale: data.get("sale") === "on",
      buyTwoGetOne,
      freePairs,
      gifts: JSON.parse(fieldValue(data, "gifts")),
      draft: data.get("draft") === "yes",
    }, order && !exchange ? "PATCH" : "POST");
    if (saved) mutation.router.push(`/orders/${saved.id}`);
  }

  return (
    <form onSubmit={submit} className="stack">
      <fieldset className="card form-grid">
        <legend className="section-title px-2">Khách hàng</legend>
        <CustomerFields initial={order?.customer} />
        {!exchange && <Field label="Ngày đặt"><input name="date" type="date" defaultValue={order?.orderDate.slice(0, 10)} /></Field>}
        {exchange && <Field label="Lý do đổi hàng"><input name="reason" maxLength={500} placeholder="Ví dụ: sai độ, khách đổi mẫu" /></Field>}
        <Field label="Phí vận chuyển (₫)">
          <input name="shippingFee" type="text" inputMode="numeric" placeholder="Nhập phí vận chuyển"
            value={shippingFee.replace(/\B(?=(\d{3})+(?!\d))/g, ".")} onChange={event => {
              setShippingFee(event.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""));
            }} />
        </Field>
        <Field label="Mã vận đơn"><input name="trackingCode" maxLength={100} defaultValue={order?.trackingCode ?? ""} placeholder="Không bắt buộc" autoComplete="off" /></Field>
        <Field label="Ghi chú"><input name="note" defaultValue={order?.note ?? ""} /></Field>
        {!exchange && <PackingFields packed={order?.packed} status={order?.status} />}
      </fieldset>
      <OrderLensFields models={models} accessories={accessories} initial={order && formState(order)} />
      <FormMessage error={formError || mutation.error} success={mutation.success} />
      <div className="flex flex-wrap gap-3">
        <button className="btn" disabled={mutation.pending} type="submit">
          {mutation.pending && !savingDraft ? "Đang lưu…" : exchange ? "Xác nhận đổi hàng" : order ? "Lưu thay đổi" : "Tạo đơn"}
        </button>
        {!order && <button className="btn-soft" disabled={mutation.pending} type="submit" name="draft" value="yes">
          {mutation.pending && savingDraft ? "Đang lưu…" : "Lưu nháp"}
        </button>}
      </div>
    </form>
  );
}

export function OrderStatusForm({ id, current, allowed, packed, trackingCode }: {
  id: number; current: string; allowed: string[]; packed: boolean; trackingCode: string;
}) {
  const mutation = useMutation();
  const status = useOptimisticStatus();
  const [next, setNext] = useState(current);
  const [returnKind, setReturnKind] = useState<"final" | "exchange">("final");
  // A delivered order that comes back is either closed for good or gets different products.
  const choosingReturn = current === "DELIVERED" && next === "RETURNED";
  const exchanging = choosingReturn && returnKind === "exchange";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (exchanging) {
      mutation.router.push(`/orders/${id}/exchange`);
      return;
    }
    const data = new FormData(event.currentTarget);
    const target = fieldValue(data, "status");
    status.show(target);
    const updated = await mutation.save(`/orders/${id}/status`, {
      status: target,
      packed: data.get("packed") === "yes",
      trackingCode: fieldValue(data, "trackingCode"),
    }, "PATCH");
    if (updated) mutation.setSuccess("Đã cập nhật đơn hàng.");
    else status.revert();
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2 className="section-title">Cập nhật đơn</h2>
      <div className="form-grid">
        <Field label="Trạng thái">
          <select name="status" key={current} value={next} onChange={event => setNext(event.target.value)}>
            {[current, ...allowed].map(value => <option key={value} value={value}>{STATUS[value][0]}</option>)}
          </select>
        </Field>
        <Field label="Mã vận đơn"><input name="trackingCode" key={trackingCode} maxLength={100} defaultValue={trackingCode} placeholder="Không bắt buộc" autoComplete="off" /></Field>
        <PackingFields key={String(packed)} packed={packed} status={current} />
      </div>
      {choosingReturn && <fieldset className="stack rounded-xl border border-brand/20 bg-mint p-3 sm:p-4">
        <legend className="px-2 text-sm font-bold text-brand">Hoàn hàng theo cách nào?</legend>
        <label className="flex items-start gap-3 text-sm">
          <input className="mt-1" type="radio" name="returnKind" checked={returnKind === "final"} onChange={() => setReturnKind("final")} />
          <span><b>Khách không nhận nữa.</b> Đơn chuyển sang Hoàn hàng, lens và quà tặng được nhập lại kho, doanh thu của đơn bị trừ.</span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input className="mt-1" type="radio" name="returnKind" checked={returnKind === "exchange"} onChange={() => setReturnKind("exchange")} />
          <span><b>Đổi sản phẩm khác cho khách.</b> Đơn vẫn là Đã giao. Chọn lại sản phẩm ở bước sau, kho chỉ cộng trừ phần chênh lệch.</span>
        </label>
      </fieldset>}
      <FormMessage error={mutation.error} success={mutation.success} />
      <button className="btn self-start" disabled={mutation.pending} type="submit">
        {mutation.pending ? "Đang lưu…" : exchanging ? "Tiếp tục chọn sản phẩm đổi" : "Lưu cập nhật"}
      </button>
    </form>
  );
}
