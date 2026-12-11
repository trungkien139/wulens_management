"use client";

import { useRef, useState, type FormEvent } from "react";
import { Download } from "lucide-react";
import { Field, FormMessage, fieldValue, useMutation } from "./Fields";

type Staff = { id: number; username: string; name: string; isActive: boolean };

function StaffRow({ staff }: { staff: Staff }) {
  const mutation = useMutation();
  const dialog = useRef<HTMLDialogElement>(null);

  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = fieldValue(new FormData(form), "password");
    if (await mutation.save(`/staff/${staff.id}`, { password }, "PATCH")) {
      form.reset();
      dialog.current?.close();
      mutation.setSuccess("Đã đổi mật khẩu.");
    }
  }

  return <li className="detail-row">
    <span><b>{staff.name}</b><span className="muted block">{staff.username}{!staff.isActive && ", đã khóa"}</span></span>
    <span className="flex flex-wrap gap-2">
      <button type="button" className="btn-soft" onClick={() => dialog.current?.showModal()}>Đổi mật khẩu</button>
      <button type="button" className="btn-soft" disabled={mutation.pending}
        onClick={() => void mutation.save(`/staff/${staff.id}`, { isActive: !staff.isActive }, "PATCH")}>
        {mutation.pending ? "Đang lưu…" : staff.isActive ? "Khóa" : "Mở khóa"}
      </button>
    </span>
    <FormMessage error={mutation.error} success={mutation.success} />
    <dialog ref={dialog} aria-label={`Đổi mật khẩu cho ${staff.name}`}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-sage/40 bg-surface p-5 text-ink shadow-xl backdrop:bg-ink/40">
      <form className="stack" onSubmit={reset}>
        <p className="section-title">{staff.name}</p>
        <Field label="Mật khẩu mới"><input name="password" type="text" autoComplete="off" minLength={8} maxLength={128} required /></Field>
        <FormMessage error={mutation.error} success="" />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-soft" onClick={() => dialog.current?.close()}>Hủy</button>
          <button type="submit" className="btn" disabled={mutation.pending}>{mutation.pending ? "Đang lưu…" : "Lưu mật khẩu"}</button>
        </div>
      </form>
    </dialog>
  </li>;
}

export function StaffSection({ staff }: { staff: Staff[] }) {
  const mutation = useMutation();
  const [formKey, setFormKey] = useState(0);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const created = await mutation.save("/staff", {
      name: fieldValue(data, "name"), username: fieldValue(data, "username"), password: fieldValue(data, "password"),
    });
    if (created) {
      setFormKey(key => key + 1);
      mutation.setSuccess("Đã thêm nhân viên. Gửi cho họ tên đăng nhập và mật khẩu vừa đặt.");
    }
  }

  return <section className="card stack">
    <h2 className="section-title">Tài khoản nhân viên</h2>
    <p className="muted">Nhân viên tạo đơn, soạn hàng và nhập xuất kho. Họ không xem được doanh thu, lãi, giá vốn và không sửa giá hay xóa mẫu.</p>
    {staff.length > 0 && <ul className="stack">{staff.map(item => <StaffRow key={item.id} staff={item} />)}</ul>}
    <form key={formKey} className="form-grid border-t border-sage/25 pt-4" onSubmit={add}>
      <Field label="Tên nhân viên"><input name="name" required maxLength={60} autoComplete="off" /></Field>
      <Field label="Tên đăng nhập"><input name="username" required pattern="[A-Za-z0-9._\-]{3,32}" title="3–32 chữ không dấu hoặc số" autoComplete="off" autoCapitalize="none" /></Field>
      <Field label="Mật khẩu (từ 8 ký tự)"><input name="password" type="text" required minLength={8} maxLength={128} autoComplete="off" /></Field>
      <button className="btn self-end justify-self-start" type="submit" disabled={mutation.pending}>{mutation.pending ? "Đang lưu…" : "Thêm nhân viên"}</button>
    </form>
    <FormMessage error={mutation.error} success={mutation.success} />
  </section>;
}

type Offsite = { configured: false } | { configured: true; latest: { name: string; size: number; uploadedAt: string } | null; error?: string };

export function BackupSection({ automatic, backups, offsite }: {
  automatic: boolean; backups: { name: string; size: number; uploadedAt: string }[]; offsite?: Offsite;
}) {
  const mutation = useMutation();
  const when = (value: string) => new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
  }).format(new Date(value));

  async function backupNow() {
    if (await mutation.save("/backup", {})) mutation.setSuccess("Đã sao lưu xong.");
  }

  return <section className="card stack">
    <h2 className="section-title">Sao lưu dữ liệu</h2>
    <p className="muted">{automatic
      ? "Tự động sao lưu mỗi 6 giờ. Bản trên Vercel giữ 30 bản gần nhất; bản ngoài Vercel (Cloudflare R2) giữ đủ 7 ngày, rồi mỗi ngày 1 bản đến 30 ngày, rồi mỗi tháng 1 bản đến 1 năm."
      : "Chưa bật sao lưu tự động. Bạn vẫn tải được bản sao lưu về máy."}</p>
    <div className="flex flex-wrap gap-2">
      <a className="btn" href="/backend/backup/download" download><Download size={17} aria-hidden /> Tải bản sao lưu</a>
      {automatic && <button type="button" className="btn-soft" disabled={mutation.pending} onClick={() => void backupNow()}>
        {mutation.pending ? "Đang sao lưu…" : "Sao lưu ngay"}
      </button>}
    </div>
    <FormMessage error={mutation.error} success={mutation.success} />
    {offsite && (offsite.configured
      ? offsite.error ? <p className="font-semibold text-danger">Bản sao lưu ngoài Vercel đang lỗi: {offsite.error}</p>
        : <p className="detail-row"><span>Bản ngoài Vercel gần nhất</span><span className="muted">{offsite.latest ? when(offsite.latest.uploadedAt) : "chưa có"}</span></p>
      : <p className="muted">Chưa kết nối nơi lưu sao lưu ngoài Vercel (Cloudflare R2).</p>)}
    {automatic && (backups.length ? <ul className="stack">{backups.map(item => <li key={item.name} className="detail-row">
      <span>{when(item.uploadedAt)}</span><span className="muted tabular-nums">{Math.max(1, Math.round(item.size / 1024))} KB</span>
    </li>)}</ul> : <p className="muted">Chưa có bản sao lưu nào. Bấm “Sao lưu ngay” để tạo bản đầu tiên.</p>)}
  </section>;
}

type SyncFailure = { id: number; createdAt: string; actor: string | null; method: string; path: string; status: number; message: string; queuedAt: string | null };

// Writes made offline that the server refused: nothing was applied, so someone has to redo them.
export function SyncFailuresSection({ failures }: { failures: SyncFailure[] }) {
  const when = (value: string) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }).format(new Date(value));
  return <section className="card stack">
    <h2 className="section-title">Thao tác offline bị từ chối</h2>
    {failures.length ? <>
      <p className="muted">Các thao tác lưu lúc mất mạng nhưng bị máy chủ từ chối khi gửi lại (ví dụ hết hàng). Chưa có gì được ghi, cần nhập lại nếu còn cần.</p>
      <ul className="stack">{failures.map(item => <li key={item.id} className="detail-row">
        <div><b>{item.message}</b><p className="muted">{item.actor ?? "?"}, {item.method} {item.path.replace(/^\/api/, "")}{item.queuedAt && `, lưu lúc ${when(item.queuedAt)}`}</p></div>
        <span className="muted">{when(item.createdAt)}</span>
      </li>)}</ul></> : <p className="muted">Chưa có thao tác nào bị từ chối.</p>}
  </section>;
}

// Plain spreadsheets of the shop's data, for accounting or as a copy that opens even when every system is down.
export function ExportSection() {
  return <section className="card stack">
    <h2 className="section-title">Xuất ra Excel</h2>
    <p className="muted">Tải bảng tính (CSV, mở bằng Excel hoặc Google Sheets). Nên tải một lần mỗi tuần và cất ở Google Drive của shop.</p>
    <div className="flex flex-wrap gap-2">
      {[["orders", "Đơn hàng"], ["customers", "Khách hàng"], ["stock", "Tồn kho"]].map(([kind, label]) =>
        <a key={kind} className="btn-soft" href={`/backend/export/${kind}`} download><Download size={17} aria-hidden /> {label}</a>)}
    </div>
  </section>;
}
