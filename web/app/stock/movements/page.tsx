import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, SlidersHorizontal } from "lucide-react";
import { api } from "@/lib/api";
import { power } from "@/lib/format";
import { warehouseCode, warehouses, type WarehouseCode } from "@/lib/warehouse";
import { PageHeading } from "@/components/PageHeading";
import { AccessoryInventory, MovementForm } from "@/components/StockForms";
import { Field, type LensModel, type Accessory } from "@/components/Fields";
import { isStaff } from "@/lib/session";

const path = "/stock/movements";
const types = {
  IN: { label: "Nhập kho", icon: ArrowDownLeft, color: "bg-mint text-brand", sign: "+" },
  OUT: { label: "Xuất kho", icon: ArrowUpRight, color: "bg-amber text-amberInk", sign: "−" },
  ADJUST: { label: "Điều chỉnh kho", icon: SlidersHorizontal, color: "bg-paper text-ink", sign: "±" },
};
type MovementType = keyof typeof types;
type Movement = {
  id: number;
  type: MovementType;
  quantity: number;
  reason: string | null;
  createdAt: string;
  order: { id: number; code: string | null } | null;
} & (
  { variant: { power: string; model: { name: string; sku: string; warehouse: { code: WarehouseCode } } } } |
  { accessory: { name: string; spec: string | null } }
);
type History = {
  groups: { date: string; type: MovementType; quantity: number; movements: Movement[] }[];
  nextBefore: string | null;
};

const time = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  hour: "2-digit",
  minute: "2-digit",
});
const number = new Intl.NumberFormat("vi-VN");

function validDate(value?: string) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return "";
  return new Date(value).toISOString().slice(0, 10) === value ? value : "";
}

function HistoryGroup({ group }: { group: History["groups"][number] }) {
  const { label, icon: Icon, color, sign } = types[group.type];
  return (
    <details className="group rounded-xl border border-ink/10">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-3 hover:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand sm:px-4 [&::-webkit-details-marker]:hidden">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${color}`}><Icon size={19} aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold sm:text-base">{label} · <time dateTime={group.date}>{group.date.split("-").reverse().join("/")}</time></span>
          <span className="muted block">{number.format(group.movements.length)} dòng · {number.format(group.quantity)} chiếc</span>
        </span>
        <ChevronDown className="shrink-0 text-ink/70 transition-transform group-open:rotate-180" size={18} aria-hidden />
      </summary>
      <ul className="divide-y divide-ink/10 border-t border-ink/10 px-3 sm:px-4">
        {group.movements.map(move => (
          <li key={`${"variant" in move ? "lens" : "accessory"}:${move.id}`} className="flex items-start justify-between gap-3 py-3 text-sm">
            <div className="min-w-0">
              <p className="break-words font-semibold">{"variant" in move ? `${move.variant.model.name} · ${power(+move.variant.power)}` : move.accessory.name}</p>
              <p className="muted break-words">{"variant" in move ? `${move.variant.model.sku} · Kho ${move.variant.model.warehouse.code}` : ["Kho phụ kiện chung", move.accessory.spec].filter(Boolean).join(" · ")} · <time dateTime={move.createdAt}>{time.format(new Date(move.createdAt))}</time>
                {move.reason && ` · ${move.reason}`}
              </p>
              {move.order?.code && <Link href={`/orders/${move.order.id}`} className="text-link">Đơn {move.order.code}</Link>}
            </div>
            <span className={`badge ${color}`}>{move.type === "ADJUST" ? move.quantity > 0 ? "+" : "−" : sign}
              {number.format(Math.abs(move.quantity))} chiếc</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default async function MovementsPage({ searchParams }: {
  searchParams: Promise<{ type?: string; date?: string; before?: string; warehouse?: string }>;
}) {
  const { type: requestedType, date: requestedDate, before: requestedBefore, warehouse: requestedWarehouse } = await searchParams;
  const type = Object.keys(types).find(value => value === requestedType) ?? "";
  const date = validDate(requestedDate);
  const before = date ? "" : validDate(requestedBefore);
  const warehouse = warehouseCode(requestedWarehouse);
  const filters = new URLSearchParams();
  if (warehouse) filters.set("warehouse", warehouse);
  if (type) filters.set("type", type);
  if (date) filters.set("date", date);
  const query = new URLSearchParams(filters);
  if (before) query.set("before", before);

  const [stock, history, accessories] = await Promise.all([
    api<{ models: LensModel[] }>("/stock/models"),
    api<History>(`/stock/movements/history?${query}`),
    api<Accessory[]>("/stock/accessories"),
  ]);
  const owner = !await isStaff();
  const older = new URLSearchParams(filters);
  if (history.nextBefore) older.set("before", history.nextBefore);

  return (
    <div className="stack">
      <PageHeading title="Nhập / xuất kho" back={{ href: "/stock", label: "Kho lens" }} />
      <AccessoryInventory accessories={accessories} />
      {stock.models.length || accessories.length ? <MovementForm key={warehouse ?? "all"} models={stock.models} accessories={accessories} initialWarehouse={warehouse} owner={owner} /> :
        <div className="card stack"><p>Cần tạo mẫu lens trước khi nhập kho.</p><Link className="btn self-start" href="/stock/new">Thêm mẫu lens</Link></div>}
      <section id="stock-history" className="card stack scroll-mt-16 md:scroll-mt-4">
        <h2 className="section-title">Lịch sử kho</h2>
        <form key={filters.toString()} action={`${path}#stock-history`} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
          <Field label="Trạng thái kho">
            <select name="type" defaultValue={type}>
              <option value="">Tất cả</option>
              {Object.entries(types).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Kho trong lịch sử">
            <select name="warehouse" defaultValue={warehouse ?? ""}>
              <option value="">Tất cả kho</option>
              {warehouses.map(code => <option key={code} value={code}>Kho {code}</option>)}
            </select>
          </Field>
          <Field label="Ngày giao dịch"><input name="date" type="date" defaultValue={date} /></Field>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="btn">Lọc lịch sử</button>
            {(type || date || before || warehouse) && <Link href={`${path}#stock-history`} className="btn-soft">Xóa bộ lọc</Link>}
          </div>
        </form>
        {!history.groups.length && <p className="muted">{type || date || warehouse ? "Không có giao dịch phù hợp với bộ lọc." : "Chưa có giao dịch."}</p>}
        {history.groups.map(group => <HistoryGroup key={`${group.date}:${group.type}`} group={group} />)}
        {(before || history.nextBefore) && <div className="flex flex-wrap gap-2">
          {before && <Link href={`${path}?${filters}#stock-history`} className="btn-soft">Mới nhất</Link>}
          {history.nextBefore && <Link href={`${path}?${older}#stock-history`} className="btn-soft">Xem ngày cũ hơn</Link>}
        </div>}
      </section>
    </div>
  );
}
