import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/shared/lib/utils";
import { Nav } from "@/shared/ui/nav";
import { THEME_SCRIPT } from "@/shared/ui/theme";
import { Toaster } from "@/shared/ui/toast";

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
    // The script below adds the class of the theme before React starts.
    <html lang="uk" className={cn("font-sans", geist.variable)} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh md:flex">
        <Nav />
        {/* The space below keeps the last row above the bottom menu. */}
        <div className="min-w-0 flex-1 pb-24 md:pb-0">{children}</div>
        <Toaster />
      </body>
    </html>
  );
}
