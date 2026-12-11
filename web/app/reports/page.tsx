import { api } from "@/lib/api";
import { PageHeading } from "@/components/PageHeading";
import { LensIris } from "@/components/LensIris";
import { isStaff } from "@/lib/session";
import { vnd } from "@/lib/format";

type RevenueReport = {
  year: number; total: number; months: { month: string; orders: number; revenue: number; avgPerOrder: number }[];
  profit: { amount: number; cost: number; soldPieces: number; uncostedPieces: number };
  bestSellers: { modelId: number; name: string; sku: string; pieces: number; revenue: number; profit: number | null }[];
};

export default async function Reports({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  if (await isStaff()) {
    return <div className="stack"><PageHeading title="Báo cáo" /><p className="card muted">Chỉ chủ shop xem được báo cáo doanh thu và lãi.</p></div>;
  }
  const { year: requestedYear } = await searchParams;
  const year = requestedYear && /^[1-9]\d{3}$/.test(requestedYear) ? requestedYear : "";
  const data = await api<RevenueReport>(`/reports/revenue${year ? `?year=${year}` : ""}`);
  const max = Math.max(1, ...data.months.map(month => month.revenue));
  const { profit } = data;
  const costed = profit.soldPieces - profit.uncostedPieces;
  return (
    <div className="stack">
      <PageHeading title="Báo cáo" actions={
        <form className="search-form">
          <label className="flex items-center gap-2 pl-3 text-sm">Năm <input name="year" type="number" defaultValue={data.year} min="1000" max="9999" required /></label>
          <button className="btn-soft" type="submit">Xem</button>
        </form>
      } />
      <section className="hero">
        <p className="text-sm text-surface/80">Doanh thu năm {data.year}</p>
        <p className="hero-total">{vnd(data.total)}</p>
        <div className="mt-6 grid gap-3 border-t border-surface/20 pt-4 sm:grid-cols-2">
          <p><span className="block font-display text-3xl font-semibold tabular-nums">{costed ? vnd(profit.amount) : "Chưa tính được"}</span>
            <span className="text-sm text-surface/75">Lãi gộp từ lens</span></p>
          <p><span className="block font-display text-3xl font-semibold tabular-nums">{profit.soldPieces.toLocaleString("vi-VN")}</span>
            <span className="text-sm text-surface/75">chiếc đã bán</span></p>
        </div>
      </section>
      {profit.uncostedPieces > 0 && <p className="notice">
        {profit.uncostedPieces.toLocaleString("vi-VN")} chiếc đã bán chưa có giá vốn nên chưa tính vào lãi.
        Thêm giá vốn tại Kho lens, nút “Sửa giá”, hoặc điền giá nhập khi nhập kho.
      </p>}
      <div className="detail-grid items-start">
        {data.months.length ? <section className="card stack">
          <h2 className="section-title">Doanh thu theo tháng</h2>
          {[...data.months].reverse().map(month => <div key={month.month} className="grid grid-cols-[4.5rem_1fr] items-center gap-x-3 gap-y-1 text-sm">
            <span>Tháng {+month.month.slice(5)}</span>
            <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-mint"><div className="h-full rounded-full bg-brand" style={{ width: `${month.revenue / max * 100}%` }} /></div>
            <strong className="col-start-2 tabular-nums">{vnd(month.revenue)} <span className="muted font-normal">từ {month.orders} đơn</span></strong>
          </div>)}
        </section> : <p className="card muted">Chưa có doanh thu trong năm này.</p>}
        {data.bestSellers.length > 0 && <section className="card stack">
          <h2 className="section-title">Mẫu bán chạy</h2>
          <ol className="stack">{data.bestSellers.map((item, index) => <li key={item.modelId} className="detail-row flex-nowrap">
            <span className="w-5 shrink-0 font-display text-lg text-ink/50">{index + 1}</span>
            <LensIris name={item.name} size={36} />
            <span className="min-w-0 flex-1"><b className="block truncate">{item.name}</b>
              <span className="muted">{item.profit === null ? "Chưa đủ giá vốn" : `Lãi ${vnd(item.profit)}`}</span></span>
            <span className="text-right"><b className="block tabular-nums">{item.pieces} chiếc</b><span className="muted tabular-nums">{vnd(item.revenue)}</span></span>
          </li>)}</ol>
        </section>}
      </div>
    </div>
  );
}
