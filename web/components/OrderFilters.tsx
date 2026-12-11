"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { useState } from "react";
import { Field } from "./Fields";

type Period = "date" | "month" | "year";
const labels = { date: "Ngày", month: "Tháng", year: "Năm" };

export function OrderFilters({ status, q, period, value }: {
  status: string; q: string; period?: Period; value?: string;
}) {
  const [mode, setMode] = useState<Period | "">(period ?? "");
  return (
    <form action="/orders" className="card flex flex-wrap items-end gap-3">
      <input type="hidden" name="status" value={status} />
      <div className="min-w-48 flex-1">
        <Field label="Tìm đơn hàng"><input name="q" defaultValue={q} placeholder="Mã đơn, vận đơn, tên hoặc SĐT" /></Field>
      </div>
      <Field label="Lọc theo">
        <select value={mode} onChange={event => setMode(event.target.value as Period | "")}>
          <option value="">Mọi ngày</option>
          {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </Field>
      {mode && <Field label={labels[mode]}>
        <input key={mode} name={mode} type={mode === "year" ? "number" : mode}
          min={mode === "year" ? 1000 : mode === "month" ? "1000-01" : "1000-01-01"}
          max={mode === "year" ? 9999 : mode === "month" ? "9999-12" : "9999-12-31"}
          defaultValue={period === mode ? value : undefined} required />
      </Field>}
      <button className="btn-soft" type="submit"><Search size={16} /> Lọc</button>
      {(q || period) && <Link className="text-link py-3" href={`/orders?status=${status}`}>Xóa bộ lọc</Link>}
    </form>
  );
}
