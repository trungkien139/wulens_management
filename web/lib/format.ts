export const vnd = (n: number) => new Intl.NumberFormat("vi-VN").format(n) + " ₫";
export const power = (p: number) => (p === 0 ? "0.00" : p.toFixed(2));
export const STATUS: Record<string, [string, string]> = {
  PENDING: ["Chờ xác nhận", "bg-amber text-amberInk"],
  DELIVERED: ["Đã giao", "bg-green-100 text-green-800"],
  CANCELLED: ["Đã hủy", "bg-red-100 text-red-800"],
  RETURNED: ["Hoàn hàng", "bg-ink/10 text-ink"],
  DRAFT: ["Nháp", "bg-ink/10 text-ink"],
};

// Only orders still waiting to go out need packing.
export function packingNotice({ packed, status = "PENDING" }: { packed: boolean; status?: string }) {
  if (packed || !["PENDING", "DRAFT"].includes(status)) return null;
  return { label: "Chưa gói", tone: "border-amberInk/25 bg-amber text-amberInk" };
}

export const vnDateTime = (value: string, time = true) => new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", dateStyle: "medium", ...(time && { timeStyle: "short" }),
}).format(new Date(value));
