import Link from "next/link";
import { ArrowDownUp, Plus, Search } from "lucide-react";
import { api } from "@/lib/api";
import { vnd, power } from "@/lib/format";
import { warehouseCode, warehouses, type WarehouseCode } from "@/lib/warehouse";
import { PageHeading } from "./PageHeading";
import { AccessoryInventory } from "./StockForms";
import { StockModelActions } from "./StockModelActions";
import type { Accessory, LensModel } from "./Fields";
import { LensIris } from "./LensIris";
import { DegreeRuler } from "./DegreeRuler";
import { isStaff } from "@/lib/session";

const tabs = [["all", "Tất cả"], ["low", "Sắp hết"], ["out", "Hết hàng"]] as const;
type Filter = typeof tabs[number][0];
const badges = {
  ok: ["Còn hàng", "bg-mint text-deep"],
  low: ["Sắp hết", "bg-amber text-amberInk"],
  out: ["Hết hàng", "bg-danger/10 text-danger"],
};
type Stock = {
  counts: Record<Filter, number>;
  totalPieces: number;
  models: (LensModel & { state: keyof typeof badges; total: number; lifespanMonths: number })[];
};
export type StockSearch = Promise<{ status?: string; q?: string; warehouse?: string }>;

export async function StockView({ searchParams, fixedWarehouse }: { searchParams: StockSearch; fixedWarehouse?: WarehouseCode }) {
  const { status: requestedStatus, q, warehouse: requestedWarehouse } = await searchParams;
  const status = tabs.find(([key]) => key === requestedStatus)?.[0] ?? "all";
  const keyword = typeof q === "string" ? q : "";
  const warehouse = fixedWarehouse ?? warehouseCode(requestedWarehouse);
  const path = fixedWarehouse ? `/stock/${fixedWarehouse.toLowerCase()}` : "/stock";
  const scope = warehouse ? `?warehouse=${warehouse}` : "";
  const query = new URLSearchParams({ status, q: keyword });
  if (warehouse) query.set("warehouse", warehouse);
  const staff = await isStaff();
  const [data, accessories] = await Promise.all([
    api<Stock>(`/stock/models?${query}`),
    fixedWarehouse ? [] : api<Accessory[]>("/stock/accessories"),
  ]);
  return (
    <div className="stack">
      <PageHeading title={fixedWarehouse ? `Kho ${fixedWarehouse}` : "Kho lens"}
        back={fixedWarehouse ? { href: "/stock", label: "Kho lens" } : undefined}
        actions={<div className="flex flex-wrap gap-2">
          {!staff && <Link href={`/stock/prices${scope}`} className="btn-soft">Nhập giá hàng loạt</Link>}
          <Link href="/stock/restock" className="btn-soft">Gợi ý nhập hàng</Link>
          <Link href={`/stock/count${warehouse ? `?warehouse=${warehouse}` : ""}`} className="btn-soft">Kiểm kê</Link>
          <Link href={`/stock/movements${scope}`} className="btn-soft"><ArrowDownUp size={17} /> Nhập / xuất</Link>
          <Link href={`/stock/new${scope}`} className="btn"><Plus size={17} /> Thêm mẫu mới</Link>
        </div>} />
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div><p className="figure">{data.totalPieces.toLocaleString("vi-VN")} chiếc</p>
          <p className="muted">{warehouse ? `Tổng tồn kho ${warehouse}` : "Tổng tồn lens của hai kho"}</p></div>
        {!fixedWarehouse && <nav aria-label="Lọc theo kho" className="flex flex-wrap gap-2">
          {warehouses.map(code => {
            const selected = warehouse === code;
            const filter = new URLSearchParams(query);
            filter.delete("warehouse");
            if (!selected) filter.set("warehouse", code);
            return <Link className={selected ? "btn" : "btn-soft"} key={code}
              href={`/stock?${filter}`} aria-current={selected ? "true" : undefined}>Kho {code}</Link>;
          })}
        </nav>}
      </div>
      <form className="search-form" action={path}><Search size={18} />
        <input type="hidden" name="status" value={status} />
        <input aria-label="Tìm mẫu lens" name="q" placeholder="Tìm tên mẫu hoặc SKU" defaultValue={keyword} />
        {!fixedWarehouse && warehouse && <input type="hidden" name="warehouse" value={warehouse} />}
        <button className="btn-soft" type="submit">Tìm</button>
      </form>
      <div className="tabs">{tabs.map(([key, label]) => {
        const filter = new URLSearchParams({ status: key, q: keyword });
        if (!fixedWarehouse && warehouse) filter.set("warehouse", warehouse);
        return <Link key={key} aria-current={status === key ? "page" : undefined}
          href={`${path}?${filter}`}>{label} · {data.counts[key]}</Link>;
      })}</div>
      <div className="auto-grid">
        {data.models.map(model => <article className="card stack" key={model.id}>
          <div className="flex items-start gap-3">
            <LensIris name={model.name} size={56} />
            <div className="min-w-0 flex-1">
              <h2 className="section-title break-words leading-snug">{model.name}</h2>
              <p className="muted break-words">{model.sku}, kho {model.warehouse.code}, dùng {model.lifespanMonths} tháng</p>
            </div>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <p><span className="figure">{model.total}</span> <span className="muted">chiếc</span></p>
            <span className={`badge ${badges[model.state][1]}`}>{badges[model.state][0]}</span>
          </div>
          <DegreeRuler variants={model.variants} />
          <p className="font-semibold">{model.price === null ? "Chưa có giá" : `${vnd(model.price)}/chiếc`}</p>
          {model.variants.length > 0 && <details className="detail-row block" open={!!fixedWarehouse}>
            <summary className="cursor-pointer text-link">Tồn theo độ</summary>
            <div className="mt-3 flex flex-wrap gap-2">
              {model.variants.map(variant => <span className={`badge tabular-nums ${variant.quantity ? "bg-paper" : "bg-danger/10 text-danger"}`} key={variant.id}>{power(+variant.power)}: {variant.quantity}</span>)}
            </div>
          </details>}
          {!staff && <StockModelActions id={model.id} name={model.name} price={model.price} costPrice={model.costPrice ?? null} />}
        </article>)}
      </div>
      {!data.models.length && <p className="card muted">Không có mẫu lens phù hợp.</p>}
      <AccessoryInventory accessories={accessories} />
    </div>
  );
}
