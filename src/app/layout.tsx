import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/shared/lib/utils";
import { Nav } from "@/shared/ui/nav";

const geist = Geist({subsets: ["latin", "cyrillic"], variable: "--font-sans"});

export const metadata: Metadata = {
  title: "cooling-crm",
};

// Lets the bottom menu cover the area under the home indicator of a phone.
export const viewport: Viewport = {
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk" className={cn("font-sans", geist.variable)}>
      <body className="min-h-dvh md:flex">
        <Nav />
        {/* The space below keeps the last row above the bottom menu. */}
        <div className="min-w-0 flex-1 pb-24 md:pb-0">{children}</div>
      </body>
    </html>
  );
}
