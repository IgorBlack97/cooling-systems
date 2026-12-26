"use client";

import { Fan } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/lib/utils";
import { activeSection, SECTIONS } from "./nav-sections";

// One menu: a bar at the bottom of a narrow screen, a sidebar on a wide one.
export function Nav() {
  const pathname = usePathname();
  const active = activeSection(pathname);

  // Nothing in the menu opens before signing in.
  if (pathname === "/login") return null;

  return (
    <nav
      aria-label="Головне меню"
      className="fixed inset-x-0 bottom-0 z-40 flex gap-1 bg-sidebar px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-sidebar-foreground md:sticky md:inset-x-auto md:top-0 md:h-dvh md:w-56 md:shrink-0 md:flex-col md:p-3"
    >
      <div className="hidden items-center gap-2.5 px-3 pt-3 pb-6 font-semibold text-sidebar-accent-foreground md:flex">
        <Fan aria-hidden className="size-6 text-sidebar-primary" />
        cooling-crm
      </div>
      {SECTIONS.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === active ? "page" : undefined}
          className={cn(
            "flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring md:flex-none md:flex-row md:gap-3 md:px-3 md:py-2.5 md:text-sm",
            href === active && "bg-sidebar-accent text-sidebar-accent-foreground",
          )}
        >
          <Icon aria-hidden className={cn("size-5 shrink-0", href === active && "text-sidebar-primary")} />
          {label}
        </Link>
      ))}
    </nav>
  );
}
