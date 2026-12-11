import { StockView, type StockSearch } from "@/components/StockView";

export default function Stock({ searchParams }: { searchParams: StockSearch }) {
  return <StockView searchParams={searchParams} />;
}
