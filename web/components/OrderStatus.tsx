"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { STATUS } from "@/lib/format";

type Status = { shown: string; saving: boolean; show: (next: string) => void; revert: () => void };
const StatusContext = createContext<Status | null>(null);

// Shows the chosen status right away, before the server confirms it.
// The choice only applies while the server still reports the status it was made from.
export function OrderStatusProvider({ current, children }: { current: string; children: ReactNode }) {
  const [choice, setChoice] = useState<{ from: string; to: string }>();
  const saving = !!choice && choice.from === current && choice.to !== current;
  return <StatusContext.Provider value={{
    shown: saving ? choice.to : current,
    saving,
    show: to => setChoice({ from: current, to }),
    revert: () => setChoice(undefined),
  }}>{children}</StatusContext.Provider>;
}

export function useOptimisticStatus() {
  const status = useContext(StatusContext);
  if (!status) throw new Error("Thiếu OrderStatusProvider");
  return status;
}

export function OrderStatusBadge() {
  const { shown, saving } = useOptimisticStatus();
  const [label, tone] = STATUS[shown];
  return <span className={`badge ${tone} ${saving ? "animate-pulse" : ""}`} aria-live="polite">{label}</span>;
}
