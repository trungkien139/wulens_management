import "./globals.css";
import { Be_Vietnam_Pro, Fraunces } from "next/font/google";
import BottomNav from "@/components/BottomNav";
import { ServerWarmup } from "@/components/ServerWarmup";
import { ServiceWorker } from "@/components/ServiceWorker";
import { OfflineManager } from "@/components/OfflineManager";
import { isStaff } from "@/lib/session";

// Both are downloaded at build time and served from this app.
const body = Be_Vietnam_Pro({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const display = Fraunces({ subsets: ["latin", "vietnamese"], variable: "--font-display", axes: ["SOFT", "opsz"] });

export const metadata = {
  title: "wu.lens",
  description: "Quản lý bán lens",
  icons: { icon: { url: "/wulens-avatar.jpg", type: "image/jpeg" }, apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "wu.lens", statusBarStyle: "default" as const },
};

export const viewport = { themeColor: "#f4f2ea", viewportFit: "cover" as const };

export default async function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${body.variable} ${display.variable}`}>
      <body className="font-sans">
        <BottomNav staff={await isStaff()} />
        <ServerWarmup />
        <ServiceWorker />
        <main className="app-main"><OfflineManager />{children}</main>
      </body>
    </html>
  );
}
