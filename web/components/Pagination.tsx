import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Page numbers with the first and last page always shown, e.g. 1 … 4 5 [6] 7 8 … 20.
function pageList(page: number, pages: number) {
  const wanted = new Set([1, pages, page - 2, page - 1, page, page + 1, page + 2].filter(n => n >= 1 && n <= pages));
  const list: (number | "gap")[] = [];
  let last = 0;
  for (const n of [...wanted].sort((a, b) => a - b)) {
    if (n - last > 1) list.push("gap");
    list.push(n);
    last = n;
  }
  return list;
}

export function Pagination({ page, pages, count, noun, href }: {
  page: number; pages: number; count: number; noun: string; href: (page: number) => string;
}) {
  if (pages <= 1) return <p className="muted text-center">{count} {noun}</p>;
  const step = "inline-flex h-10 min-w-10 items-center justify-center rounded-full px-3 text-sm font-semibold";
  return (
    <nav aria-label="Phân trang" className="flex flex-col items-center gap-2">
      <ul className="flex flex-wrap items-center justify-center gap-1.5">
        <li>{page > 1
          ? <Link className={`${step} bg-mint text-brand`} href={href(page - 1)} aria-label="Trang trước"><ChevronLeft size={16} aria-hidden /></Link>
          : <span className={`${step} text-ink/30`} aria-hidden><ChevronLeft size={16} /></span>}</li>
        {pageList(page, pages).map((item, index) => <li key={item === "gap" ? `gap-${index}` : item}>
          {item === "gap" ? <span className={`${step} text-ink/50`} aria-hidden>…</span>
            : <Link href={href(item)} aria-current={item === page ? "page" : undefined} aria-label={`Trang ${item}`}
              className={`${step} ${item === page ? "bg-brand text-white" : "bg-mint text-brand"}`}>{item}</Link>}
        </li>)}
        <li>{page < pages
          ? <Link className={`${step} bg-mint text-brand`} href={href(page + 1)} aria-label="Trang sau"><ChevronRight size={16} aria-hidden /></Link>
          : <span className={`${step} text-ink/30`} aria-hidden><ChevronRight size={16} /></span>}</li>
      </ul>
      <p className="muted">Trang {page}/{pages} · {count} {noun}</p>
    </nav>
  );
}
