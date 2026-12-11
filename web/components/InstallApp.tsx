"use client";

import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";

type InstallEvent = Event & { prompt(): Promise<void> };

// Shows how to put wu.lens on the home screen. Android can install with one tap; iPhone has to use Safari's Share menu.
export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return <p className="card muted">wu.lens đang chạy như một ứng dụng trên máy này.</p>;
  return (
    <section className="card stack">
      <h2 className="section-title">Cài wu.lens lên điện thoại</h2>
      {prompt && <button className="btn self-start" type="button" onClick={async () => { await prompt.prompt(); setPrompt(null); }}>
        <Smartphone size={17} aria-hidden /> Cài ứng dụng
      </button>}
      <ul className="muted list-disc space-y-1 pl-5">
        <li className={ios ? "font-semibold text-ink" : ""}><b>iPhone:</b> mở trang này bằng Safari, bấm nút Chia sẻ, chọn “Thêm vào MH chính”.</li>
        <li><b>Android:</b> mở bằng Chrome, bấm “Cài ứng dụng” ở trên, hoặc menu ba chấm rồi chọn “Cài đặt ứng dụng”.</li>
      </ul>
    </section>
  );
}
