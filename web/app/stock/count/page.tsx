import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeading } from "@/components/PageHeading";
import { StockCountForm, type CountModel } from "@/components/StockCountForm";
import { warehouseCode, warehouses } from "@/lib/warehouse";

export default async function StockCountPage({ searchParams }: { searchParams: Promise<{ warehouse?: string }> }) {
  const requestedWarehouse = warehouseCode((await searchParams).warehouse);
  const warehouse = requestedWarehouse ?? "V1";
  const query = new URLSearchParams({ warehouse });
  const stock = await api<{ models: CountModel[] }>(`/stock/models?${query}`);
  return <div className="stack">
    <PageHeading title={`Kiểm kê kho ${warehouse}`}
      back={{ href: `/stock/${warehouse.toLowerCase()}`, label: `Kho ${warehouse}` }} />
    <nav aria-label="Chọn kho kiểm kê" className="flex flex-wrap gap-2">
      {warehouses.map(code => <Link key={code} className={warehouse === code ? "btn" : "btn-soft"}
        aria-current={warehouse === code ? "page" : undefined} href={`/stock/count?warehouse=${code}`}>Kho {code}</Link>)}
    </nav>
    <StockCountForm warehouse={warehouse} models={stock.models} />
  </div>;
}
