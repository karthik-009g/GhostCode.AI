import type { Metadata } from "next";
import { Cormorant_Garamond, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";

import { GHOSTCODE_CONFIG } from "@/config/ghostcode.config";

import "./globals.css";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-display",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${GHOSTCODE_CONFIG.brand.name} — ${GHOSTCODE_CONFIG.brand.edition}`,
  description: GHOSTCODE_CONFIG.brand.tagline,
  openGraph: {
    title: `${GHOSTCODE_CONFIG.brand.name} — ${GHOSTCODE_CONFIG.brand.edition}`,
    description: GHOSTCODE_CONFIG.brand.tagline,
    type: "website",
  },
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${jakarta.variable} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased selection:bg-amber-300/30 selection:text-stone-50">
        {children}
      </body>
    </html>
  );
}
