import Link from "next/link";
import { api } from "@/lib/api";
import { power } from "@/lib/format";
import { PageHeading } from "@/components/PageHeading";
import { LensIris } from "@/components/LensIris";

type Restock = {
  salesWindow: number; coverDays: number;
  models: {
    modelId: number; name: string; sku: string; warehouse: string; suggested: number;
    lines: { power: number; quantity: number; sold: number; daysLeft: number; suggested: number }[];
  }[];
};

export default async function RestockPage() {
  const data = await api<Restock>("/stock/restock");
  const total = data.models.reduce((sum, model) => sum + model.suggested, 0);
  return <div className="stack">
    <PageHeading title="Gợi ý nhập hàng" back={{ href: "/stock", label: "Kho lens" }}
      actions={<Link href="/stock/movements" className="btn">Nhập kho</Link>} />
    <p className="muted max-w-2xl">
      Dựa trên số bán {data.salesWindow} ngày qua, số gợi ý đủ bán trong {data.coverDays} ngày tới. Độ sắp hết trước đứng trước.
      {total > 0 && <> Tổng cộng nên nhập <b>{total.toLocaleString("vi-VN")} chiếc</b>.</>}
    </p>
    {!data.models.length && <p className="card muted">Chưa cần nhập thêm: hàng trong kho đủ cho tốc độ bán hiện tại.</p>}
    <div className="auto-grid items-start">
      {data.models.map(model => <article key={model.modelId} className="card stack">
        <div className="flex items-center gap-3">
          <LensIris name={model.name} />
          <div className="min-w-0 flex-1">
            <h2 className="section-title break-words leading-snug">{model.name}</h2>
            <p className="muted">{model.sku}, kho {model.warehouse}</p>
          </div>
          <p className="text-right"><span className="figure">{model.suggested}</span><span className="muted block">nên nhập</span></p>
        </div>
        <table className="w-full text-sm tabular-nums">
          <thead><tr className="text-left text-ink/60">
            <th className="py-1 font-medium">Độ</th><th className="font-medium">Còn</th>
            <th className="font-medium">Đủ bán</th><th className="text-right font-medium">Nhập thêm</th>
          </tr></thead>
          <tbody>{model.lines.map(line => <tr key={line.power} className="border-t border-sage/25">
            <td className="py-2 font-semibold">{power(line.power)}</td>
            <td>{line.quantity}</td>
            <td className={line.daysLeft < 7 ? "font-semibold text-danger" : ""}>{line.quantity ? `${line.daysLeft} ngày` : "đã hết"}</td>
            <td className="text-right font-semibold">{line.suggested}</td>
          </tr>)}</tbody>
        </table>
      </article>)}
    </div>
  </div>;
}
