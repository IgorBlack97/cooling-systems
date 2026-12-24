import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Cooling systems CRM" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk">
      <body>{children}</body>
    </html>
  );
}
