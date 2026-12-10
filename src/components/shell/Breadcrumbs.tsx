"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { locate } from "./nav";

/** AID-LAB // 02 INVESTIGATE // Research // S-004 */
export function Breadcrumbs() {
  const path = usePathname();
  const { stage, item } = locate(path);
  const tail = path.match(/^\/research\/(\d+)/)?.[1];
  const crumbs: { label: string; href?: string }[] = [{ label: "AID-Lab", href: "/" }];
  if (stage) crumbs.push({ label: `${stage.index} ${stage.name}` });
  else if (item) crumbs.push({ label: "System" });
  if (item && item.href !== "/")
    crumbs.push({ label: item.label, href: tail ? item.href : undefined });
  if (item?.href === "/") crumbs.push({ label: "Overview" });
  if (tail) crumbs.push({ label: `S-${tail.padStart(3, "0")}` });

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-2 overflow-hidden font-mono text-[0.68rem] tracking-[0.1em] whitespace-nowrap uppercase">
        {crumbs.map((c, i) => (
          <li key={`${c.label}-${i}`} className="flex items-center gap-2">
            {i > 0 && (
              <span aria-hidden className="text-faint">
                {"//"}
              </span>
            )}
            {c.href ? (
              <Link href={c.href} className="text-muted hover:text-ink">
                {c.label}
              </Link>
            ) : (
              <span
                className={i === crumbs.length - 1 ? "text-ink" : "text-muted"}
                aria-current={i === crumbs.length - 1 ? "page" : undefined}
              >
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
