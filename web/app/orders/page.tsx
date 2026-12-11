import Link from "next/link";
import { Plus } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeading } from "@/components/PageHeading";
import { OrderFilters } from "@/components/OrderFilters";
import { Pagination } from "@/components/Pagination";
import { packingNotice, vnd, STATUS } from "@/lib/format";
import { summarizeOrderLines, type OrderPiece } from "@/lib/order-lines";

const tabs = [["all", "Tất cả"], ["pending", "Chờ xác nhận"], ["delivered", "Đã giao"], ["draft", "Đơn nháp"]];

type Order = {
  id: number;
  code: string;
  orderDate: string;
  dailyNumber: number;
  dailyTotal: number;
  status: string;
  packed: boolean;
  customer: { name: string };
  trackingCode: string | null;
  items: OrderPiece[];
  total: number;
};
type OrderList = {
  summary: { total: number; today: number; pending: number; delivered: number; draft: number };
  orders: Order[];
  page: number; pages: number; count: number;
};

function validDay(day?: string) {
  if (!day || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = new Date(day);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
}

export default async function Orders({ searchParams }: {
  searchParams: Promise<{ status?: string; q?: string; date?: string; month?: string; year?: string; page?: string }>;
}) {
  const { status: requestedStatus = "all", q = "", date, month, year, page: requestedPage } = await searchParams;
  const pageNumber = /^[1-9]\d{0,4}$/.test(requestedPage ?? "") ? Number(requestedPage) : 1;
  const status = tabs.some(([id]) => id === requestedStatus) ? requestedStatus : "all";
  const query = new URLSearchParams({ status, q });
  const period = validDay(date) ? "date"
    : month && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month) ? "month"
    : year && /^[1-9]\d{3}$/.test(year) ? "year" : undefined;
  const value = period ? { date, month, year }[period] : undefined;
  if (period && value) query.set(period, value);
  const pageQuery = new URLSearchParams(query);
  pageQuery.set("page", String(pageNumber));
  const data = await api<OrderList>(`/orders?${pageQuery}`);
  const days = new Map<string, Order[]>();
  for (const order of data.orders) {
    const day = order.orderDate.slice(0, 10);
    const group = days.get(day) ?? [];
    group.push(order);
    days.set(day, group);
  }
  return (
    <div className="stack">
      <PageHeading title="Đơn hàng" actions={<div className="flex flex-wrap gap-2">
        <Link href="/orders/pick-list" className="btn-soft">Danh sách soạn</Link>
        <Link href="/orders/new" className="btn"><Plus size={17} />Tạo đơn hàng</Link>
      </div>} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {[[data.summary.total, "Tổng đơn"], [data.summary.today, "Đơn hôm nay"], [data.summary.pending, "Chờ xác nhận"],
          [data.summary.delivered, "Đã giao"], [data.summary.draft, "Đơn nháp"]]
          .map(([count, label]) => <div className={`card ${label === "Đơn hôm nay" ? "border-brand/20 bg-mint" : ""}`} key={label}>
            <p className="figure">{count}</p><p className="muted">{label}</p>
          </div>)}
      </div>
      <OrderFilters key={JSON.stringify([status, q, period, value])} status={status} q={q} period={period} value={value} />
      <div className="tabs">{tabs.map(([tab, label]) => {
        const tabQuery = new URLSearchParams(query);
        tabQuery.set("status", tab);
        return <Link key={tab} aria-current={status === tab ? "page" : undefined} href={`/orders?${tabQuery}`}>{label}</Link>;
      })}</div>
      {[...days].map(([day, orders]) => {
        const [year, month, date] = day.split("-");
        const dailyTotal = orders[0].dailyTotal;
        return <section key={day} aria-labelledby={`orders-${day}`} className="stack">
          <header className="flex flex-wrap items-baseline gap-3 border-b border-ink/10 pb-2">
            <h2 id={`orders-${day}`} className="section-title"><time dateTime={day}>{date}/{month}/{year}</time></h2>
            <p className="muted">{orders.length === dailyTotal ? dailyTotal : `${orders.length}/${dailyTotal}`} {status === "draft" ? "đơn nháp" : "đơn"}</p>
          </header>
          <div className="auto-grid">
            {orders.map(order => {
              const notice = packingNotice(order);
              return <Link href={`/orders/${order.id}`} key={order.id} className={`card card-link stack ${notice?.tone ?? ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm"><b>#{order.dailyNumber}</b> · {order.code}</span>
                  <span className={`badge ${STATUS[order.status][1]}`}>{STATUS[order.status][0]}</span>
                </div>
                <div className="flex flex-wrap justify-between gap-2"><b>{order.customer.name}</b><b>{vnd(order.total)}</b></div>
                <ul className="muted space-y-1">
                  {summarizeOrderLines(order.items).map(line => <li key={line.key}>{line.description}{!line.paired && ` · ${line.quantity} chiếc`}
                    {line.isFree && <span className="badge ml-2 bg-mint text-brand">Tặng</span>}
                  </li>)}
                </ul>
                {order.trackingCode && <p className="text-sm">Vận đơn: <b>{order.trackingCode}</b></p>}
                {notice && <p className="text-sm font-semibold">{notice.label}</p>}
              </Link>;
            })}
          </div>
        </section>;
      })}
      {!data.orders.length && <p className="card muted">Chưa có đơn hàng trong danh sách này.</p>}
      {data.count > 0 && <Pagination page={data.page} pages={data.pages} count={data.count} noun="đơn"
        href={target => `/orders?${query}${target > 1 ? `&page=${target}` : ""}`} />}
    </div>
  );
}
