import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeading({ title, back, actions }: {
  title: string;
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        {back && <Link className="text-link mb-3 inline-flex items-center gap-2" href={back.href}>
          <ArrowLeft size={16} />{back.label}
        </Link>}
        <h1>{title}</h1>
      </div>
      {actions}
    </header>
  );
}
