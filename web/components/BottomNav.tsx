"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { LayoutGrid, Boxes, ShoppingBag, Users, BarChart3, Settings } from "lucide-react";

const tabs = [
  ["/", "Tổng quan", LayoutGrid],
  ["/stock", "Kho lens", Boxes],
  ["/orders", "Đơn hàng", ShoppingBag],
  ["/customers", "Khách hàng", Users],
  ["/reports", "Báo cáo", BarChart3],
] as const;

export default function BottomNav({ staff }: { staff: boolean }) {
  const path = usePathname();
  // Highlight the tapped tab immediately, without waiting for the page to arrive.
  const [tapped, setTapped] = useState<string>();
  useEffect(() => setTapped(undefined), [path]);
  if (path === "/login") return null;
  return (
    <aside className="app-sidebar">
      <Link href="/" className="app-brand">
        <Image src="/wulens-avatar.jpg" alt="" width={40} height={40} className="brand-avatar" />
        <span>wu.lens</span>
      </Link>
      <nav aria-label="Điều hướng chính">
        <ul>{tabs.filter(([href]) => !staff || href !== "/reports").map(([href, label, Icon]) => {
          const active = tapped ? tapped === href : href === "/" ? path === "/" : path.startsWith(href);
          return <li key={href}>
            <Link href={href} aria-current={active ? "page" : undefined} onNavigate={() => setTapped(href)}>
              <Icon size={20} strokeWidth={1.9} /><span>{label}</span>
            </Link>
          </li>;
        })}</ul>
      </nav>
      <Link href="/settings" className="app-settings" aria-current={path === "/settings" ? "page" : undefined}>
        <Settings size={20} strokeWidth={1.9} /><span>Cài đặt</span>
      </Link>
    </aside>
  );
}
