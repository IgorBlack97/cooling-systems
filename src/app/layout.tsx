import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/shared/lib/utils";

const geist = Geist({subsets: ["latin", "cyrillic"], variable: "--font-sans"});

export const metadata: Metadata = {
  title: "cooling-crm",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk" className={cn("font-sans", geist.variable)}>
      <body>{children}</body>
    </html>
  );
}
