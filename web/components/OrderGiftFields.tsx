"use client";

import { useState } from "react";
import { ConfirmRemove } from "./ConfirmRemove";
import { Field, type Accessory } from "./Fields";

export function OrderGiftFields({ accessories, suggested, initial }: {
  accessories: Accessory[]; suggested: number; initial?: Record<number, number>;
}) {
  // When editing, start from the saved quantities instead of the suggestion.
  const [edited, setEdited] = useState<Record<number, string>>(() => initial
    ? Object.fromEntries(accessories.map(gift => [gift.id, String(initial[gift.id] ?? 0)])) : {});
  const [removed, setRemoved] = useState<number[]>(() => initial
    ? accessories.filter(gift => !initial[gift.id]).map(gift => gift.id) : []);
  if (!accessories.length) return <input type="hidden" name="gifts" value="[]" />;

  const visible = accessories.filter(gift => !removed.includes(gift.id));
  return <fieldset className="card stack">
    <legend className="section-title px-2">Quà tặng kèm</legend>
    <input type="hidden" name="gifts" value={JSON.stringify(visible.map(gift => ({
      accessoryId: gift.id, quantity: Number(edited[gift.id] ?? suggested),
    })))} />
    <p className="muted">Gợi ý {suggested} chiếc mỗi loại · 1 quà cho mỗi đôi lens, gồm lens mua và lens tặng</p>
    {visible.map(gift => {
      const quantity = edited[gift.id] ?? String(suggested);
      return <div key={gift.id} className="grid items-end gap-2 rounded-xl bg-paper p-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
        <div>
          <p className="text-sm font-bold">{gift.name}</p>
          <p className={Number(quantity) > gift.quantity ? "text-sm font-semibold text-red-700" : "muted"}>
            Còn {gift.quantity} chiếc{Number(quantity) > gift.quantity && " · Không đủ cho đơn"}
          </p>
        </div>
        <Field label={`Số lượng ${gift.name}`}>
          <input type="number" min="0" max="2147483647" step="1" inputMode="numeric" value={quantity}
            aria-invalid={Number(quantity) > gift.quantity || undefined}
            onChange={event => setEdited(current => ({ ...current, [gift.id]: event.target.value }))} />
        </Field>
        <div className="justify-self-start sm:justify-self-end">
          <ConfirmRemove label={`Xóa quà ${gift.name}`} question={`Xóa quà ${gift.name} khỏi đơn?`}
            onRemove={() => {
              setRemoved(current => [...current, gift.id]);
              setEdited(current => ({ ...current, [gift.id]: "0" }));
            }} />
        </div>
      </div>;
    })}
    {accessories.filter(gift => removed.includes(gift.id)).map(gift => <button key={gift.id}
      className="btn-soft self-start" type="button" onClick={() => setRemoved(current => current.filter(id => id !== gift.id))}>
      Thêm lại {gift.name}
    </button>)}
  </fieldset>;
}
