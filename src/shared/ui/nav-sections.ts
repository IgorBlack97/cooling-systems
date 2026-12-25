import { ClipboardList, Package, Settings } from "lucide-react";

export const SECTIONS = [
  { href: "/orders", label: "Замовлення", icon: ClipboardList },
  { href: "/inventory", label: "Склад", icon: Package },
  { href: "/settings", label: "Налаштування", icon: Settings },
];

export function activeSection(pathname: string): string | null {
  const section = SECTIONS.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`));
  return section?.href ?? null;
}
