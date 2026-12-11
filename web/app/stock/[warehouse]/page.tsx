import { notFound } from "next/navigation";
import { StockView, type StockSearch } from "@/components/StockView";
import { warehouseCode } from "@/lib/warehouse";

export default async function WarehousePage({ params, searchParams }: {
  params: Promise<{ warehouse: string }>; searchParams: StockSearch;
}) {
  const warehouse = warehouseCode((await params).warehouse.toUpperCase());
  if (!warehouse) notFound();
  return <StockView searchParams={searchParams} fixedWarehouse={warehouse} />;
}
