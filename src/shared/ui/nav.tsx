"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/lib/utils";
import { activeSection, SECTIONS } from "./nav-sections";

export function Nav() {
  const active = activeSection(usePathname());

  return (
    <nav className="flex gap-6 border-b px-8 py-3 text-sm">
      {SECTIONS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === active ? "page" : undefined}
          className={cn(href === active ? "font-semibold underline underline-offset-8" : "text-muted-foreground")}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
