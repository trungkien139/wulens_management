"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import { listQueue, onQueueChange, syncQueue } from "@/lib/offline-queue";

const SNAPSHOT_KEY = "wulens-snapshot-at";
const SNAPSHOT_EVERY = 15 * 60_000;
const PAGES = ["/", "/orders", "/orders/new", "/orders/pick-list", "/stock", "/stock/movements", "/customers", "/offline-queue"];

const clock = (time: number) => new Date(time).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });

// Keeps the app usable without a connection: refreshes the saved pages while online, sends queued writes
// when the connection returns, and says plainly which state the phone is in.
export function OfflineManager() {
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const [counts, setCounts] = useState({ queued: 0, failed: 0 });
  const [snapshotAt, setSnapshotAt] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState("");
  const busy = useRef(false);

  const refreshCounts = useCallback(async () => {
    try {
      const items = await listQueue();
      setCounts({ queued: items.filter(item => item.state === "queued").length, failed: items.filter(item => item.state === "failed").length });
    } catch { /* IndexedDB can be unavailable in private tabs; the app then works online only */ }
  }, []);

  const send = useCallback(async () => {
    if (busy.current || !navigator.onLine) return;
    busy.current = true;
    setSyncing(true);
    try {
      const result = await syncQueue();
      if (result.sent) router.refresh();
      if (result.failed) setNotice(`${result.failed} thao tác bị máy chủ từ chối khi gửi lại. Mở danh sách để xem lý do.`);
      else if (result.blocked === "auth") setNotice("Cần đăng nhập lại để gửi các thao tác đang chờ.");
      else if (result.sent) setNotice(`Đã gửi ${result.sent} thao tác lưu lúc offline.`);
    } finally {
      busy.current = false;
      setSyncing(false);
      await refreshCounts();
    }
  }, [router, refreshCounts]);

  // Saves the pages people use most, plus the latest orders, so they open offline.
  const snapshot = useCallback(async (force = false) => {
    if (!navigator.onLine || document.visibilityState !== "visible") return;
    const last = Number(localStorage.getItem(SNAPSHOT_KEY) ?? 0);
    if (!force && Date.now() - last < SNAPSHOT_EVERY) return;
    localStorage.setItem(SNAPSHOT_KEY, String(Date.now()));
    // A saved page also needs its script and style files, or it would show but not respond offline.
    const assets = new Set<string>();
    const fetchPage = async (path: string) => {
      const html = await fetch(path, { headers: { "x-wulens-snapshot": "1" }, cache: "no-store" }).then(response => response.text()).catch(() => "");
      for (const asset of html.match(/\/_next\/static\/[^"'\s\\)]+\.(?:js|css)/g) ?? []) {
        if (assets.has(asset)) continue;
        assets.add(asset);
        await fetch(asset).then(response => response.arrayBuffer()).catch(() => {});
      }
    };
    const recent = await fetch("/backend/orders?status=all", { cache: "no-store" }).then(response => response.ok ? response.json() : null).catch(() => null);
    const ids: number[] = (recent?.orders ?? []).slice(0, 10).map((order: { id: number }) => order.id);
    for (const path of [...PAGES, ...ids.map(id => `/orders/${id}`)]) await fetchPage(path);
    setSnapshotAt(Date.now());
  }, []);

  useEffect(() => {
    setOnline(navigator.onLine);
    setSnapshotAt(Number(localStorage.getItem(SNAPSHOT_KEY) ?? 0));
    void refreshCounts();
    const goOnline = () => { setOnline(true); setNotice(""); void send(); };
    const goOffline = () => setOnline(false);
    const visible = () => { if (document.visibilityState === "visible") { void send(); void snapshot(); } };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    document.addEventListener("visibilitychange", visible);
    const unsubscribe = onQueueChange(() => { void refreshCounts(); void send(); });
    const timer = setInterval(() => { void send(); void snapshot(); }, 30_000);
    void send();
    // Not right at startup, so the first screen is not slowed down.
    const first = setTimeout(() => void snapshot(), 4000);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      document.removeEventListener("visibilitychange", visible);
      unsubscribe();
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [refreshCounts, send, snapshot]);

  if (online && !counts.queued && !counts.failed && !notice) return null;
  const bad = counts.failed > 0;
  return (
    <div role="status" aria-live="polite" className={`sticky top-14 z-10 -mt-2 mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border px-4 py-2.5 text-sm font-semibold ${
      bad ? "border-danger/30 bg-danger/10 text-danger" : online ? "border-brand/20 bg-mint text-brand" : "border-amberInk/25 bg-amber text-amberInk"}`}>
      {bad ? <TriangleAlert size={16} aria-hidden /> : online ? <RefreshCw size={16} aria-hidden className={syncing ? "animate-spin" : ""} /> : <CloudOff size={16} aria-hidden />}
      <span>
        {!online && `Đang offline${snapshotAt ? `, dữ liệu xem được tải lúc ${clock(snapshotAt)}` : ""}. Thao tác ghi được lưu trên máy và tự gửi khi có mạng.`}
        {online && notice}
        {online && !notice && counts.queued > 0 && `Đang gửi ${counts.queued} thao tác lưu lúc offline…`}
      </span>
      {(counts.queued > 0 || counts.failed > 0) && <Link href="/offline-queue" className="underline">
        {counts.failed > 0 ? `${counts.failed} bị từ chối` : ""}{counts.failed > 0 && counts.queued > 0 ? ", " : ""}{counts.queued > 0 ? `${counts.queued} đang chờ` : ""}
      </Link>}
      {notice && <button type="button" className="underline" onClick={() => setNotice("")}>Đóng</button>}
    </div>
  );
}
