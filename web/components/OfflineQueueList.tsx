"use client";

import { useCallback, useEffect, useState } from "react";
import { listQueue, onQueueChange, removeFromQueue, syncQueue, updateQueueItem, type QueueItem } from "@/lib/offline-queue";

// What was saved while offline: still waiting, or refused by the server with the reason.
export function OfflineQueueList() {
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const load = useCallback(() => { listQueue().then(setItems, () => setItems([])); }, []);
  useEffect(() => { load(); return onQueueChange(load); }, [load]);

  if (!items) return <p className="card muted">Đang đọc…</p>;
  if (!items.length) return <p className="card muted">Không có thao tác nào đang chờ. Mọi thứ đã được gửi.</p>;
  return <div className="stack">
    {items.map(item => <article key={item.id} className={`card stack ${item.state === "failed" ? "border-danger/40" : ""}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <b>{item.label}</b>
        <span className="muted">{new Date(item.createdAt).toLocaleString("vi-VN")}</span>
      </div>
      {item.state === "failed"
        ? <p className="font-semibold text-danger">Máy chủ từ chối: {item.error}. Thao tác này chưa được thực hiện.</p>
        : <p className="muted">Đang chờ có mạng để gửi.</p>}
      <div className="flex flex-wrap gap-2">
        {item.state === "failed" && <button className="btn-soft" type="button"
          onClick={async () => { await updateQueueItem({ ...item, state: "queued", error: undefined }); void syncQueue(); }}>Gửi lại</button>}
        <button className="btn-soft" type="button" onClick={() => {
          if (confirm("Bỏ thao tác này? Nó sẽ không được gửi lên máy chủ.")) void removeFromQueue(item.id);
        }}>Bỏ thao tác</button>
      </div>
    </article>)}
  </div>;
}
