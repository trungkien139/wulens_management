// Writes made without a connection wait here (IndexedDB) and are sent in order once the phone is online again.
export type QueueItem = {
  id: string; // also the Idempotency-Key, so sending it twice never applies it twice
  method: "POST" | "PATCH";
  path: string;
  body: string;
  label: string;
  createdAt: number;
  state: "queued" | "failed";
  error?: string;
  status?: number;
};

const DB = "wulens-offline";
const STORE = "queue";
const CHANGED = "wulens-queue-changed";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = work(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

const notify = () => window.dispatchEvent(new Event(CHANGED));
export const onQueueChange = (listener: () => void) => {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
};

export async function listQueue() {
  return (await run("readonly", store => store.getAll() as IDBRequest<QueueItem[]>)).sort((a, b) => a.createdAt - b.createdAt);
}
export async function addToQueue(item: QueueItem) {
  await run("readwrite", store => store.put(item));
  notify();
}
export async function updateQueueItem(item: QueueItem) {
  await run("readwrite", store => store.put(item));
  notify();
}
export async function removeFromQueue(id: string) {
  await run("readwrite", store => store.delete(id));
  notify();
}

// A short name for the list, so people can tell what is waiting.
export function describeWrite(path: string, method: string, body: unknown) {
  const data = (body ?? {}) as { customer?: { name?: string }; status?: string };
  const who = data.customer?.name ? ` của ${data.customer.name}` : "";
  if (path === "/orders") return `Tạo đơn hàng${who}`;
  if (/^\/orders\/\d+\/exchange$/.test(path)) return "Đổi sản phẩm cho đơn đã giao";
  if (/^\/orders\/\d+\/status$/.test(path)) return `Cập nhật đơn hàng${data.status ? ` (${data.status})` : ""}`;
  if (/^\/orders\/\d+$/.test(path)) return `Sửa đơn hàng${who}`;
  if (path.startsWith("/stock/movements")) return "Nhập / xuất kho";
  if (path.startsWith("/stock/count")) return "Kiểm kê kho";
  if (path.startsWith("/stock")) return "Cập nhật kho";
  return `${method} ${path}`;
}

export function queueHeaders(item: QueueItem, replay: boolean) {
  return {
    "Content-Type": "application/json",
    "X-WULENS-Lens-Unit": "piece",
    "Idempotency-Key": item.id,
    ...(replay && { "X-Wulens-Replay": "1", "X-Wulens-Queued-At": String(item.createdAt) }),
  };
}

export type SyncResult = { sent: number; failed: number; blocked: "auth" | "network" | null };

let syncing = false;

// Sends waiting writes oldest first. Stops at the first network or server error and tries again later;
// a write the server refuses (out of stock, invalid) is marked failed and never sent again unless someone retries it.
export async function syncQueue(): Promise<SyncResult> {
  const result: SyncResult = { sent: 0, failed: 0, blocked: null };
  if (syncing) return result;
  syncing = true;
  try {
    for (const item of (await listQueue()).filter(entry => entry.state === "queued")) {
      let response: Response;
      try {
        response = await fetch("/backend" + item.path, { method: item.method, headers: queueHeaders(item, true), body: item.body });
      } catch {
        result.blocked = "network";
        break;
      }
      if (response.ok) {
        await removeFromQueue(item.id);
        result.sent++;
      } else if (response.status === 401) {
        result.blocked = "auth";
        break;
      } else if (response.status >= 500 || response.status === 408 || response.status === 429) {
        result.blocked = "network";
        break;
      } else {
        const text = await response.json().then((json: { error?: string }) => json.error, () => undefined);
        await updateQueueItem({ ...item, state: "failed", status: response.status, error: text ?? `Máy chủ từ chối (HTTP ${response.status})` });
        result.failed++;
      }
    }
  } finally {
    syncing = false;
  }
  return result;
}
