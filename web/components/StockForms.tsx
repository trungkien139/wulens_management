"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { warehouseCode, warehouses, type WarehouseCode } from "@/lib/warehouse";
import { Field, FormMessage, type LensModel, type Accessory, fieldValue, useMutation } from "./Fields";
import { LensModelPicker } from "./LensModelPicker";

export function NewLensForm({ initialWarehouse, owner }: { initialWarehouse?: WarehouseCode; owner: boolean }) {
  const mutation = useMutation();
  const [rows, setRows] = useState([0]);
  const nextRow = useRef(1);
  const skuHintId = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const quantities = data.getAll("quantity");
    const model = await mutation.save("/stock/models", {
      warehouse: fieldValue(data, "warehouse"),
      sku: fieldValue(data, "sku"),
      name: fieldValue(data, "name"),
      price: Number(data.get("price")),
      costPrice: fieldValue(data, "costPrice") ? Number(data.get("costPrice")) : undefined,
      lifespanMonths: Number(data.get("lifespan")),
      imageUrl: fieldValue(data, "imageUrl") || undefined,
      powers: data.getAll("power").map((power, index) => ({
        power: Number(power), quantity: Number(quantities[index]),
      })),
    });
    if (model) mutation.router.push(initialWarehouse ? `/stock/${fieldValue(data, "warehouse").toLowerCase()}` : "/stock");
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <div className="form-grid">
        <Field label="Tên mẫu"><input name="name" required /></Field>
        <Field label="Kho">
          <select name="warehouse" defaultValue={initialWarehouse ?? ""} required>
            <option value="">Chọn kho</option>
            {warehouses.map(code => <option key={code} value={code}>Kho {code}</option>)}
          </select>
        </Field>
        <div className="min-w-0">
          <Field label="Mã mẫu (SKU)">
            <input name="sku" placeholder="VD: MOCHA-BROWN" aria-describedby={skuHintId} required />
          </Field>
          <p className="muted mt-1" id={skuHintId}>Mã riêng để tìm và đối chiếu mẫu lens trong kho. Mọi độ của cùng mẫu dùng chung mã.</p>
        </div>
        <Field label="Giá bán (₫/chiếc)"><input name="price" type="number" step="0.5" min="0" max="2147483647" required /></Field>
        {owner && <Field label="Giá vốn (₫/chiếc), không bắt buộc"><input name="costPrice" type="number" step="0.5" min="0" max="2147483647" /></Field>}
        <Field label="Hạn sử dụng (tháng)"><input name="lifespan" type="number" min="1" defaultValue="6" required /></Field>
        <Field label="URL ảnh"><input name="imageUrl" type="url" /></Field>
      </div>
      <fieldset className="stack">
        <legend className="section-title mb-3">Độ cận và tồn đầu kỳ</legend>
        <div className="stack rounded-xl border border-ink/10 p-3 sm:p-4">
          {rows.map(row => <div key={row} className="grid grid-cols-2 gap-3 rounded-xl bg-paper p-3 sm:grid-cols-[1fr_1fr_auto]">
            <Field label="Độ cận"><input name="power" type="number" step=".01" min="-99.99" max="99.99" placeholder="−2.00" required /></Field>
            <Field label="Số chiếc đầu kỳ"><input name="quantity" type="number" min="0" max="2147483647" defaultValue="0" required /></Field>
            <button type="button" className="text-link self-end justify-self-start py-2 sm:col-span-1"
              onClick={() => setRows(current => current.filter(item => item !== row))}>Xóa độ</button>
          </div>)}
          <button type="button" className="btn-soft self-start" onClick={() => {
            const row = nextRow.current++;
            setRows(current => [...current, row]);
          }}><Plus size={16} aria-hidden /> Thêm độ</button>
        </div>
      </fieldset>
      <FormMessage error={mutation.error} success={mutation.success} />
      <button className="btn self-start" disabled={mutation.pending} type="submit">{mutation.pending ? "Đang lưu…" : "Lưu mẫu lens"}</button>
    </form>
  );
}

function MovementModelFields({ group, models, remove, askCost }: { group: number; models: LensModel[]; remove?: () => void; askCost: boolean }) {
  const [rows, setRows] = useState([0]);
  const nextRow = useRef(1);
  const [modelId, setModelId] = useState("");
  const powers = models.find(model => String(model.id) === modelId)?.variants ?? [];
  const powerList = useId();

  return (
    <div className="stack rounded-xl border border-ink/10 p-3 sm:p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <LensModelPicker title="Mẫu lens" name={`model-${group}`} models={models} value={modelId} onChange={setModelId} />
        </div>
        {askCost && <div className="w-full sm:w-52">
          <Field label="Giá nhập (₫/chiếc)"><input name={`cost-${group}`} type="number" step="0.5" min="0" max="2147483647" placeholder="Không bắt buộc" /></Field>
        </div>}
        {remove && <button className="text-link py-2" type="button" onClick={remove}>Xóa mẫu lens</button>}
      </div>
      <datalist id={powerList}>{powers.map(item => <option key={item.id} value={item.power}>{item.quantity} chiếc</option>)}</datalist>
      {rows.map(row => (
        <div className="grid grid-cols-2 gap-3 rounded-xl bg-paper p-3 sm:grid-cols-[1fr_1fr_auto]" key={row}>
          <Field label="Độ"><input name={`power-${group}`} required type="number" step=".01" min="-99.99" max="99.99" list={powerList} placeholder="−2.00" /></Field>
          <Field label="Số chiếc"><input name={`quantity-${group}`} required type="number" min="1" max="2147483647" defaultValue="1" /></Field>
          {rows.length > 1 && <button className="text-link col-span-2 justify-self-start sm:col-span-1 sm:self-end sm:py-2" type="button"
            onClick={() => setRows(current => current.filter(item => item !== row))}>Xóa độ</button>}
        </div>
      ))}
      <button className="btn-soft self-start" type="button" onClick={() => {
        const row = nextRow.current++;
        setRows(current => [...current, row]);
      }}><Plus size={16} aria-hidden /> Thêm độ</button>
    </div>
  );
}

export function AccessoryInventory({ accessories }: { accessories: Accessory[] }) {
  if (!accessories.length) return null;
  return <section className="card stack">
    <h2 className="section-title">Tồn phụ kiện quà tặng</h2>
    <ul className="grid gap-2 sm:grid-cols-2">
      {accessories.map(item => <li className="flex items-start justify-between gap-3 rounded-xl bg-paper p-3" key={item.id}>
        <div><p className="text-sm font-semibold">{item.name}</p>{item.spec && <p className="muted">{item.spec}</p>}</div>
        <span className={`badge ${item.state === "out" ? "bg-red-100 text-red-800" : item.state === "low" ? "bg-amber text-amberInk" : "bg-mint text-brand"}`}>
          {item.quantity} chiếc{item.state === "out" ? " · Hết hàng" : item.state === "low" ? " · Sắp hết" : ""}
        </span>
      </li>)}
    </ul>
  </section>;
}

export function MovementForm({ models, accessories, initialWarehouse, owner }: {
  models: LensModel[]; accessories: Accessory[]; initialWarehouse?: WarehouseCode; owner: boolean;
}) {
  const mutation = useMutation();
  const [type, setType] = useState("IN");
  const [formKey, setFormKey] = useState(0);
  const [warehouse, setWarehouse] = useState(initialWarehouse);
  const availableModels = models.filter(model => model.warehouse.code === warehouse);
  const [groups, setGroups] = useState(() => models.some(model => model.warehouse.code === initialWarehouse) ? [0] : []);
  const [giftRows, setGiftRows] = useState<number[]>(models.length ? [] : [0]);
  const nextGift = useRef(1);
  const nextGroup = useRef(1);
  const [lineError, setLineError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const lines = groups.flatMap(group => {
      const modelId = Number(data.get(`model-${group}`));
      const quantities = data.getAll(`quantity-${group}`);
      const cost = fieldValue(data, `cost-${group}`);
      return data.getAll(`power-${group}`).map((power, index) => ({
        modelId, power: Number(power), quantity: Number(quantities[index]),
        unitCost: cost ? Number(cost) : undefined,
      }));
    });
    const giftLines = giftRows.map(row => ({
      accessoryId: Number(data.get(`accessory-${row}`)), quantity: Number(data.get(`gift-quantity-${row}`)),
    }));
    if (!lines.length && !giftLines.length) {
      setLineError("Thêm ít nhất một mẫu lens hoặc một phụ kiện.");
      return;
    }
    if (new Set(giftLines.map(line => line.accessoryId)).size !== giftLines.length) {
      setLineError("Mỗi loại phụ kiện chỉ được nhập một lần trong giao dịch.");
      return;
    }
    const degrees = new Set(lines.map(line => `${line.modelId}:${line.power}`));
    if (degrees.size !== lines.length) {
      setLineError("Mỗi độ của một mẫu lens chỉ được nhập một lần trong giao dịch.");
      return;
    }

    setLineError("");
    const move = await mutation.save("/stock/movements", {
      type: fieldValue(data, "type"),
      reason: fieldValue(data, "reason") || undefined,
      warehouse, lines, accessories: giftLines,
    });
    if (move) {
      setGroups(availableModels.length ? [0] : []);
      setGiftRows(models.length ? [] : [0]);
      setFormKey(key => key + 1);
      setType("IN");
      mutation.setSuccess("Đã cập nhật tồn kho.");
    }
  }

  return (
    <form className="card stack" key={formKey} onSubmit={submit} onChange={() => {
      if (lineError) setLineError("");
    }}>
      <div className="form-grid">
        <Field label="Loại giao dịch">
          <select name="type" value={type} onChange={event => setType(event.target.value)}>
            <option value="IN">Nhập kho</option><option value="OUT">Xuất kho</option>
          </select>
        </Field>
        <Field label="Lý do"><input name="reason" /></Field>
        <Field label="Kho lens">
          <select value={warehouse ?? ""} onChange={event => {
            const selected = warehouseCode(event.target.value);
            setWarehouse(selected);
            setGroups(models.some(model => model.warehouse.code === selected) ? [nextGroup.current++] : []);
            setLineError("");
          }}>
            <option value="">Chọn kho để nhập / xuất lens</option>
            {warehouses.map(code => <option key={code} value={code}>Kho {code}</option>)}
          </select>
        </Field>
      </div>
      {warehouse && !availableModels.length && <p className="muted">Kho {warehouse} chưa có mẫu lens.</p>}
      {availableModels.length > 0 && <fieldset className="stack">
        <legend className="section-title mb-3">Lens</legend>
        {groups.map(group => <MovementModelFields key={group} group={group} models={availableModels} askCost={owner && type === "IN"}
          remove={groups.length > 1 || accessories.length > 0 ? () => {
            setGroups(current => current.filter(item => item !== group));
            setLineError("");
          } : undefined} />)}
        <button className="btn-soft self-start" type="button" onClick={() => {
          const group = nextGroup.current++;
          setGroups(current => [...current, group]);
        }}><Plus size={16} aria-hidden /> Thêm mẫu lens</button>
      </fieldset>}
      {accessories.length > 0 && <fieldset className="stack">
        <legend className="section-title mb-3">Phụ kiện quà tặng · Kho chung</legend>
        {giftRows.map(row => <div key={row} className="grid gap-3 rounded-xl bg-paper p-3 sm:grid-cols-[2fr_1fr_auto]">
          <Field label="Phụ kiện">
            <select name={`accessory-${row}`} required>
              <option value="">Chọn phụ kiện</option>
              {accessories.map(item => <option key={item.id} value={item.id}>{item.name} · Còn {item.quantity} chiếc</option>)}
            </select>
          </Field>
          <Field label="Số chiếc phụ kiện"><input name={`gift-quantity-${row}`} type="number" min="1" max="2147483647" defaultValue="1" required /></Field>
          <button type="button" className="text-link self-end justify-self-start py-2"
            onClick={() => setGiftRows(current => current.filter(item => item !== row))}>Xóa phụ kiện</button>
        </div>)}
        <button type="button" className="btn-soft self-start" onClick={() => {
          const row = nextGift.current++;
          setGiftRows(current => [...current, row]);
        }}><Plus size={16} aria-hidden /> Thêm phụ kiện</button>
      </fieldset>}
      <FormMessage error={lineError || mutation.error} success={mutation.success} />
      <button className="btn self-start" disabled={mutation.pending} type="submit">{mutation.pending ? "Đang lưu…" : "Ghi nhận giao dịch"}</button>
    </form>
  );
}
