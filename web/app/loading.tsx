// Shown instantly on navigation while the server renders the next page.
export default function Loading() {
  return (
    <div className="stack" aria-busy="true" aria-label="Đang tải">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-ink/10" />
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map(i => <div key={i} className="card h-24 animate-pulse bg-ink/5" />)}
      </div>
      <div className="card space-y-3">
        {[0, 1, 2, 3, 4].map(i => <div key={i} className="h-5 animate-pulse rounded bg-ink/10" />)}
      </div>
    </div>
  );
}
