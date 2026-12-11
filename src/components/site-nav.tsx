"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { plansStore } from "@/lib/stores";

const links = [
  { href: "/", label: "真實場次" },
  { href: "/explore", label: "旅費規劃" },
  { href: "/saved", label: "我的計畫" },
  { href: "/tracking", label: "追蹤與通知" },
  { href: "/guide", label: "使用說明" },
] as const;

export function SiteNav() {
  const pathname = usePathname();
  const plans = plansStore.useValue();
  return (
    <nav aria-label="主選單" className="flex flex-wrap gap-x-5 gap-y-1">
      {links.map(({ href, label }) => {
        const current = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={
              "py-2 no-underline " +
              (current ? "border-b-2 border-accent text-accent" : "text-muted hover:text-ink")
            }
          >
            {label}
            {href === "/saved" && <span className="ml-1">{plans.length}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
