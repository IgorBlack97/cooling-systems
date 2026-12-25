export const SECTIONS = [
  { href: "/orders", label: "Замовлення" },
  { href: "/inventory", label: "Склад" },
  { href: "/settings", label: "Налаштування" },
];

export function activeSection(pathname: string): string | null {
  const section = SECTIONS.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`));
  return section?.href ?? null;
}
