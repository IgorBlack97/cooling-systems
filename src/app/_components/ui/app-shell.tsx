"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export const NAV_ITEMS = [
  { href: "/", label: "Панель" },
  { href: "/stock", label: "Склад" },
  { href: "/orders", label: "Замовлення" },
  { href: "/payouts", label: "Виплати" },
  { href: "/catalogs", label: "Довідники" },
  { href: "/settings", label: "Налаштування" },
] as const;

const PRIMARY = NAV_ITEMS.slice(0, 4);
const MORE = NAV_ITEMS.slice(4);

type Props = {
  /** Path of the current section; by default the address of the page (the layout does not re-render on navigation). */
  current?: string;
  /** Where the «Вийти» form posts: a route or a Server Action. */
  signOut: string | (() => void | Promise<void>);
  children: ReactNode;
};

const isCurrent = (current: string, href: string) => (href === "/" ? current === "/" : current === href || current.startsWith(`${href}/`));

function NavLink({ href, label, current }: { href: string; label: string; current: string }) {
  const active = isCurrent(current, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 items-center rounded-md px-3 text-sm font-medium ${active ? "bg-brand-50 text-brand-700" : "text-ink hover:bg-canvas"}`}
    >
      {label}
    </Link>
  );
}

function SignOut({ action }: { action: Props["signOut"] }) {
  return (
    <form method="post" action={action}>
      <button type="submit" className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm font-medium text-ink hover:bg-canvas">
        Вийти
      </button>
    </form>
  );
}

/**
 * The frame of every screen after login, the same for the owner and the father (AC-04). Below 1 280 px:
 * a bottom bar with four sections and «Ще» (Довідники, Налаштування, Вийти) — the 360 px layout.
 * From 1 280 px: a side menu with all six sections and «Вийти». «Ще» is a native `<details>`, so no script is needed.
 */
export function AppShell({ current: currentProp, signOut, children }: Props) {
  const pathname = usePathname();
  const current = currentProp ?? pathname ?? "/";
  return (
    <div className="min-h-dvh xl:pl-nav-side">
      <aside
        data-nav="side"
        className="fixed inset-y-0 left-0 hidden w-nav-side flex-col gap-1 border-r border-line bg-surface p-3 xl:flex"
      >
        <p className="px-3 py-2 text-base font-semibold">Cooling systems</p>
        <nav aria-label="Розділи" className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.href} {...item} current={current} />
          ))}
        </nav>
        <div className="mt-auto">
          <SignOut action={signOut} />
        </div>
      </aside>

      <main className="mx-auto w-full max-w-5xl p-4 pb-[calc(var(--spacing-nav-bottom)+1rem)] xl:p-8 xl:pb-8">{children}</main>

      <nav
        data-nav="bottom"
        aria-label="Розділи"
        className="fixed inset-x-0 bottom-0 z-10 grid h-nav-bottom grid-cols-5 border-t border-line bg-surface xl:hidden"
      >
        {PRIMARY.map((item) => {
          const active = isCurrent(current, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center justify-center px-1 text-center text-xs font-medium ${active ? "text-brand-700" : "text-muted"}`}
            >
              {item.label}
            </Link>
          );
        })}
        <details className="relative flex items-center justify-center text-xs font-medium text-muted">
          <summary className="flex h-full w-full cursor-pointer list-none items-center justify-center">Ще</summary>
          <div className="absolute bottom-full right-2 mb-2 flex w-48 flex-col gap-1 rounded-md border border-line bg-surface p-2 shadow-lg">
            {MORE.map((item) => (
              <NavLink key={item.href} {...item} current={current} />
            ))}
            <SignOut action={signOut} />
          </div>
        </details>
      </nav>
    </div>
  );
}
