import { cookies } from "next/headers";
import { LogOut } from "lucide-react";
import { api } from "@/lib/api";
import { sessionCookie } from "@/lib/auth";
import { isStaff } from "@/lib/session";
import { PageHeading } from "@/components/PageHeading";
import { InstallApp } from "@/components/InstallApp";
import { BackupSection, ExportSection, StaffSection, SyncFailuresSection } from "@/components/SettingsForms";

async function OwnerSettings() {
  const [staff, backup, failures] = await Promise.all([
    api<Parameters<typeof StaffSection>[0]["staff"]>("/staff"),
    api<Parameters<typeof BackupSection>[0]>("/backup"),
    api<Parameters<typeof SyncFailuresSection>[0]["failures"]>("/sync-failures"),
  ]);
  return <div className="detail-grid items-start">
    <StaffSection staff={staff} />
    <BackupSection {...backup} />
    <ExportSection />
    <SyncFailuresSection failures={failures} />
  </div>;
}

export default async function SettingsPage() {
  const staff = await isStaff();
  const canSignOut = (await cookies()).has(sessionCookie);
  return <div className="stack">
    <PageHeading title="Cài đặt" actions={canSignOut && <form action="/login/session" method="post">
      <button type="submit" className="btn-soft" name="intent" value="logout"><LogOut size={17} /> Đăng xuất</button>
    </form>} />
    <InstallApp />
    {staff ? <p className="card muted">Bạn đang đăng nhập bằng tài khoản nhân viên.</p> : <OwnerSettings />}
  </div>;
}
