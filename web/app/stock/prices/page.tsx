import { PageHeading } from "@/components/PageHeading";
import { PriceImportForm } from "@/components/PriceImportForm";
import { api } from "@/lib/api";

export default async function BulkPricesPage() {
  const stock = await api<{ models: { sku: string; name: string }[] }>("/stock/models");
  return <>
    <PageHeading title="Nhập giá hàng loạt" back={{ href: "/stock", label: "Kho lens" }} />
    <PriceImportForm models={stock.models} />
  </>;
}
