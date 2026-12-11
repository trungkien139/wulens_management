"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section className="card stack">
    <h1 className="section-title">Không tải được dữ liệu</h1>
    <p className="muted">Vui lòng kiểm tra kết nối rồi thử lại.</p>
    <button className="btn self-start" onClick={reset}>Tải lại</button>
  </section>;
}
