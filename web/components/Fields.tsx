"use client";

import { addToQueue, describeWrite, queueHeaders, type QueueItem } from "@/lib/offline-queue";
import { cloneElement, useId, useRef, useState, type ReactElement } from "react";
import { useRouter } from "next/navigation";
import type { WarehouseCode } from "@/lib/warehouse";

export type Variant = { id: number; power: string; quantity: number };
export type LensModel = { id: number; name: string; sku: string; price: number | null; costPrice?: number | null; isActive: boolean; warehouse: { code: WarehouseCode }; variants: Variant[] };
export type Accessory = { id: number; name: string; quantity: number; spec: string | null; state: "ok" | "low" | "out" };

export function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{cloneElement(children, { id })}</div>;
}

export function FormMessage({ error, success }: { error: string; success: string }) {
  if (!error && !success) return null;
  return <p role={error ? "alert" : "status"} className={error ? "notice notice-error" : "notice"}>{error || success}</p>;
}

export function useMutation() {
  const router = useRouter();
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function save<T>(path: string, data: unknown, method: "POST" | "PATCH" = "POST"): Promise<T | undefined> {
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    setError("");
    setSuccess("");
    // One key per attempt: if the phone loses signal mid-request, sending the same write again later cannot apply it twice.
    const item: QueueItem = {
      id: crypto.randomUUID(), method, path, body: JSON.stringify(data), createdAt: Date.now(), state: "queued",
      label: describeWrite(path, method, data),
    };
    // Only shop work can wait offline. Accounts, backups and previews always need the server.
    const canQueue = /^\/(orders|stock)(\/|$)/.test(path) && !path.endsWith("/preview");
    const keep = async () => {
      await addToQueue(item);
      setSuccess("Đang offline: thao tác đã lưu trên máy và sẽ tự gửi khi có mạng.");
      router.push("/offline-queue");
    };
    try {
      if (canQueue && typeof navigator !== "undefined" && !navigator.onLine) return void await keep();
      let response: Response;
      try {
        response = await fetch("/backend" + path, { method, headers: queueHeaders(item, false), body: item.body });
      } catch (failure) {
        if (canQueue) return void await keep();
        throw failure;
      }
      if (canQueue && [502, 503, 504].includes(response.status)) return void await keep();
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error ?? `Yêu cầu thất bại (HTTP ${response.status})`);
      // Data changed: re-render this page and drop every cached one. Previews only read.
      if (!path.endsWith("/preview")) router.refresh();
      return result as T;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không kết nối được máy chủ");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return { pending, error, success, setSuccess, save, router };
}

export const fieldValue = (data: FormData, name: string) => String(data.get(name) ?? "").trim();

