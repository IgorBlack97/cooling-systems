import type { ReactNode } from "react";

export const metadata = { title: "Cooling systems CRM" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk">
      <body>{children}</body>
    </html>
  );
}
