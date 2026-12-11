"use client";

import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import { power, vnd } from "@/lib/format";
import { ConfirmRemove } from "./ConfirmRemove";
import { OrderGiftFields } from "./OrderGiftFields";
import { Field, type Accessory, type LensModel } from "./Fields";
import { LensModelPicker } from "./LensModelPicker";
import type { GiftPair, Line, OrderFormState, Piece } from "@/lib/order-form";

const newLine = (key: number): Line => ({
  key, modelId: "", pair: true, samePower: false, left: "", right: "", price: "", salePrice: "",
});
const blankPiece: Piece = { modelId: "", power: "" };
const blankPair: GiftPair = { left: blankPiece, right: blankPiece };
const toPiece = (piece: Piece) => ({ modelId: Number(piece.modelId), power: Number(piece.power) });

function PowerField({ label, model, value, onChange, stockUse }: {
  label: string; model?: LensModel; value: string; onChange: (value: string) => void; stockUse: Map<string, number>;
}) {
  const variant = model?.variants.find(item => item.power === value);
  const insufficient = variant && (stockUse.get(`${model?.id}:${value}`) ?? 0) > variant.quantity;
  return <div className="min-w-0">
    <Field label={label}>
      <select value={value} required onChange={event => onChange(event.target.value)} aria-invalid={insufficient || undefined}>
        <option value="">Chọn độ</option>
        {model?.variants.map(item => <option value={item.power} key={item.id}>{power(Number(item.power))}</option>)}
      </select>
    </Field>
    {variant && <p className={`mt-1 text-sm ${insufficient ? "font-semibold text-red-700" : "muted"}`}>
      Còn {variant.quantity} chiếc{insufficient && " · Không đủ cho đơn"}
    </p>}
  </div>;
}

export function OrderLensFields({ models, accessories, initial }: {
  models: LensModel[]; accessories: Accessory[]; initial?: OrderFormState;
}) {
  const [lines, setLines] = useState(() => initial?.lines ?? [newLine(0)]);
  const [gifts, setGifts] = useState<GiftPair[]>(initial?.gifts ?? []);
  const [removedGiftSlots, setRemovedGiftSlots] = useState<number[]>([]);
  const [sale, setSale] = useState(initial?.sale ?? false);
  const [promo, setPromo] = useState(initial?.promo ?? false);
  const nextKey = useRef(initial?.lines.length ?? 1);
  const model = (id: string) => models.find(item => String(item.id) === id);
  const paidCount = lines.reduce((total, line) => total + (line.pair ? 2 : 1), 0);
  const freeCount = promo ? Math.floor(paidCount / 4) : 0;
  const giftPairs = Array.from({ length: freeCount }, (_, index) => gifts[index] ?? blankPair);
  const includedGiftPairs = giftPairs.filter((_, index) => !removedGiftSlots.includes(index));
  const price = (line: Line) => {
    const entered = sale ? line.salePrice : line.price;
    return entered === "" ? (model(line.modelId)?.price ?? undefined) : Number(entered);
  };
  const paid = lines.flatMap((line, index) => {
    const piece = { ...toPiece({ modelId: line.modelId, power: line.left }), quantity: 1, unitPrice: price(line) };
    if (!line.pair) return [{ ...piece, eye: "UNKNOWN" }];
    return [
      { ...piece, pairGroup: index + 1, eye: "LEFT" },
      { ...piece, power: Number(line.samePower ? line.left : line.right), pairGroup: index + 1, eye: "RIGHT" },
    ];
  });
  const stockUse = new Map<string, number>();
  for (const piece of [
    ...lines.flatMap(line => [
      { modelId: line.modelId, power: line.left },
      ...(line.pair ? [{ modelId: line.modelId, power: line.samePower ? line.left : line.right }] : []),
    ]),
    ...giftPairs.flatMap(pair => [pair.left, pair.right]),
  ]) {
    if (!piece.modelId || piece.power === "") continue;
    const key = `${piece.modelId}:${piece.power}`;
    stockUse.set(key, (stockUse.get(key) ?? 0) + 1);
  }
  function updateLine(key: number, changes: Partial<Line>) {
    setLines(current => current.map(line => line.key === key ? { ...line, ...changes } : line));
  }

  return <>
  <section className="card stack">
    <h2 className="section-title">Sản phẩm</h2>
    <div className="flex flex-wrap items-end gap-4">
      <Field label="Giá bán">
        <select value={sale ? "sale" : "normal"} onChange={event => setSale(event.target.value === "sale")}>
          <option value="normal">No sale</option><option value="sale">Sale</option>
        </select>
      </Field>
      <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="buyTwoGetOne" checked={promo} onChange={event => {
          setPromo(event.target.checked);
          if (!event.target.checked) {
            setGifts([]);
            setRemovedGiftSlots([]);
          }
        }} />
        Mua 2 đôi tặng 1 đôi
      </label>
    </div>
    <input type="hidden" name="sale" value={sale ? "on" : ""} />
    <input type="hidden" name="items" value={JSON.stringify(paid)} />
    <input type="hidden" name="freePairs" value={JSON.stringify(includedGiftPairs.map(pair => ({ left: toPiece(pair.left), right: toPiece(pair.right) })))} />
    {lines.map((line, index) => {
      const selected = model(line.modelId);
      return <fieldset key={line.key} className="stack rounded-xl bg-paper p-3 sm:p-4">
        <legend className="px-2 text-sm font-bold">Sản phẩm {index + 1}</legend>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={line.pair} className={line.pair ? "btn" : "btn-soft"} onClick={() => updateLine(line.key, { pair: true })}>1 đôi</button>
          <button type="button" aria-pressed={!line.pair} className={line.pair ? "btn-soft" : "btn"} onClick={() => updateLine(line.key, { pair: false })}>1 chiếc</button>
          <div className="ml-auto">
            <ConfirmRemove label={`Xóa sản phẩm ${index + 1}`}
              question={`Xóa sản phẩm ${selected?.name ?? index + 1} khỏi đơn?`}
              onRemove={() => setLines(current => current.filter(item => item.key !== line.key))} />
          </div>
        </div>
        <div className="form-grid">
          <LensModelPicker title="Mẫu lens" models={models} value={line.modelId} onChange={modelId => {
            const defaultPrice = model(modelId)?.price;
            updateLine(line.key, {
              modelId, left: "", right: "", price: defaultPrice == null ? "" : String(defaultPrice), salePrice: "",
            });
          }} />
          <Field label={sale ? "Giá sale (₫/chiếc)" : "Giá bán (₫/chiếc)"}>
            <input type="number" min="0" max="2147483647" step="0.5" required={sale}
              value={sale ? line.salePrice : line.price} placeholder={selected?.price == null ? undefined : String(selected.price)}
              onChange={event => updateLine(line.key, sale ? { salePrice: event.target.value } : { price: event.target.value })} />
          </Field>
        </div>
        {line.pair && <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={line.samePower}
            onChange={event => updateLine(line.key, { samePower: event.target.checked, right: event.target.checked ? line.left : line.right })} />
          Hai chiếc cùng độ
        </label>}
        <div className="form-grid">
          <PowerField label={!line.pair ? "Độ cận" : line.samePower ? "Độ cận chung" : "Độ chiếc 1"} model={selected}
            value={line.left} onChange={left => updateLine(line.key, { left, ...(line.samePower && { right: left }) })} stockUse={stockUse} />
          {line.pair && !line.samePower && <PowerField label="Độ chiếc 2" model={selected} value={line.right}
            onChange={right => updateLine(line.key, { right })} stockUse={stockUse} />}
        </div>
      </fieldset>;
    })}
    <button type="button" className="btn-soft self-start" disabled={lines.length >= 100} onClick={() => {
      const line = newLine(nextKey.current++);
      setLines(current => [...current, line]);
    }}><Plus size={16} /> Thêm sản phẩm</button>
    {promo && <p className="text-sm font-semibold">Mua {paidCount} chiếc · Tặng {freeCount} đôi ({freeCount * 2} chiếc)</p>}
    {giftPairs.map((pair, index) => removedGiftSlots.includes(index) ?
      <button key={index} className="btn-soft self-start" type="button"
        onClick={() => setRemovedGiftSlots(current => current.filter(slot => slot !== index))}>Chọn lại đôi tặng {index + 1}</button> :
      <fieldset key={index} className="form-grid rounded-xl border border-brand/20 bg-mint p-3 sm:p-4">
      <legend className="px-2 text-sm font-bold text-brand">Đôi tặng {index + 1} · 0 ₫</legend>
      <div className="justify-self-end sm:col-span-2">
        <ConfirmRemove label={`Xóa đôi tặng ${index + 1}`} question={`Xóa đôi tặng ${index + 1} khỏi đơn?`}
          onRemove={() => {
            setGifts(current => giftPairs.map((fallback, slot) => slot === index ? blankPair : current[slot] ?? fallback));
            setRemovedGiftSlots(current => [...current, index]);
          }} />
      </div>
      {(["left", "right"] as const).map(side => {
        const label = side === "left" ? "chiếc 1" : "chiếc 2";
        const selected = pair[side];
        function updateGift(piece: Piece) {
          setGifts(current => giftPairs.map((fallback, i) => {
            const existing = current[i] ?? fallback;
            return i === index ? { ...existing, [side]: piece } : existing;
          }));
        }
        return <div key={side} className="stack">
          <LensModelPicker title={`Mẫu tặng ${label}`} models={models} value={selected.modelId}
            onChange={modelId => updateGift({ modelId, power: "" })} />
          <PowerField label={`Độ tặng ${label}`} model={model(selected.modelId)} value={selected.power}
            onChange={power => updateGift({ ...selected, power })} stockUse={stockUse} />
        </div>;
      })}
    </fieldset>)}
    <p className="detail-row"><b>Tiền sản phẩm dự kiến</b><strong>{vnd(Math.round(paid.reduce((total, item) => total + (item.unitPrice ?? 0), 0)))}</strong></p>
  </section>
  <OrderGiftFields accessories={accessories} initial={initial?.accessories}
    suggested={Math.floor((paidCount + includedGiftPairs.length * 2) / 2)} />
  </>;
}
