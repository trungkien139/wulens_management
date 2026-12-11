"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return <button type="button" className="btn" onClick={() => window.print()}><Printer size={17} aria-hidden /> In phiếu</button>;
}
