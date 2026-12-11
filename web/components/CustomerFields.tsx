"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { Field } from "./Fields";

type Customer = { id: number; name: string; phone: string; address: string | null; _count: { orders: number } };
const digits = (value: string) => value.replace(/[ ()-]/g, "");

// Typing a phone number looks up past customers, so their name and address fill in by themselves.
export function CustomerFields({ initial }: { initial?: { name: string; phone: string; address: string | null } }) {
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [matches, setMatches] = useState<Customer[]>([]);
  const [known, setKnown] = useState<Customer>();

  function use(customer: Customer) {
    setPhone(customer.phone);
    setName(customer.name);
    setAddress(customer.address ?? "");
    setKnown(customer);
    setMatches([]);
  }

  useEffect(() => {
    const query = digits(phone);
    if (query.length < 4 || query === known?.phone || query === initial?.phone) {
      setMatches([]);
      return;
    }
    const request = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/backend/customers?q=${encodeURIComponent(query)}`, { signal: request.signal });
        if (!response.ok) return;
        const found: Customer[] = (await response.json()).filter((customer: Customer) => customer.phone.includes(query));
        const exact = found.find(customer => customer.phone === query);
        if (exact) use(exact);
        else setMatches(found.slice(0, 4));
      } catch {
        // Suggestions are optional; the form still works without them.
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [phone, known, initial?.phone]);

  return <>
    <div className="min-w-0 sm:col-span-2">
      <Field label="Điện thoại">
        <input name="phone" type="tel" inputMode="tel" required autoComplete="off" value={phone}
          onChange={event => setPhone(event.target.value)} placeholder="Nhập số để tìm khách cũ" />
      </Field>
      {matches.length > 0 && <ul aria-label="Khách cũ khớp số" className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {matches.map(customer => <li key={customer.id}>
          <button type="button" onClick={() => use(customer)}
            className="flex w-full items-center gap-2 rounded-2xl bg-mint px-3 py-2 text-left text-sm hover:bg-sage/40">
            <History size={16} aria-hidden className="shrink-0 text-brand" />
            <span className="min-w-0"><b className="block truncate">{customer.name}</b><span className="muted">{customer.phone}</span></span>
          </button>
        </li>)}
      </ul>}
      {known && digits(phone) === known.phone && <p role="status" className="mt-1.5 text-sm font-semibold text-brand">
        Khách cũ, đã mua {known._count.orders} đơn
      </p>}
    </div>
    <Field label="Tên khách"><input name="name" required autoComplete="off" value={name} onChange={event => setName(event.target.value)} /></Field>
    <Field label="Địa chỉ"><input name="address" autoComplete="off" value={address} onChange={event => setAddress(event.target.value)} /></Field>
  </>;
}
