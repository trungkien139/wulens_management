import { PageHeading } from "@/components/PageHeading";
import { NewLensForm } from "@/components/StockForms";
import { isStaff } from "@/lib/session";
import { warehouseCode } from "@/lib/warehouse";

export default async function NewStockPage({ searchParams }: { searchParams: Promise<{ warehouse?: string }> }) {
  const warehouse = warehouseCode((await searchParams).warehouse);
  return <>
    <PageHeading title="Thêm mẫu lens" back={{ href: "/stock", label: "Kho lens" }} />
    <NewLensForm initialWarehouse={warehouse} owner={!await isStaff()} />
  </>;
}
