import Link from "next/link";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeading } from "@/components/PageHeading";
import { Pagination } from "@/components/Pagination";

type Customer = { id: number; name: string; phone: string; _count: { orders: number } };
type CustomerList = { customers: Customer[]; page: number; pages: number; count: number };

export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { q = "", page: requestedPage } = await searchParams;
  const pageNumber = /^[1-9]\d{0,4}$/.test(requestedPage ?? "") ? Number(requestedPage) : 1;
  const data = await api<CustomerList>(`/customers?${new URLSearchParams({ q, page: String(pageNumber) })}`);
  return (
    <div className="stack">
      <PageHeading title="Khách hàng" />
      <form className="search-form"><Search size={18} />
        <input aria-label="Tìm khách hàng" name="q" placeholder="Tìm tên hoặc số điện thoại" defaultValue={q} />
        <button type="submit" className="btn-soft">Tìm</button>
      </form>
      <div className="auto-grid">
        {data.customers.map(customer => <Link href={`/customers/${customer.id}`} className="card card-link flex items-center gap-4" key={customer.id}>
          <span className="icon-tile font-display text-lg font-semibold">{customer.name.trim().split(/\s+/).at(-1)?.[0]?.toUpperCase()}</span>
          <div><b>{customer.name}</b><p className="muted">{customer.phone}, {customer._count.orders} đơn</p></div>
        </Link>)}
      </div>
      {!data.customers.length && <p className="card muted">{q ? "Không tìm thấy khách hàng." : "Chưa có khách hàng."}</p>}
      {data.count > 0 && <Pagination page={data.page} pages={data.pages} count={data.count} noun="khách hàng"
        href={target => `/customers?${new URLSearchParams({ ...(q && { q }), ...(target > 1 && { page: String(target) }) })}`} />}
    </div>
  );
}
