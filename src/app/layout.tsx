import type { Metadata } from "next";
import {
  Caveat,
  Cormorant_Garamond,
  Geist_Mono,
  LXGW_WenKai_TC,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

/** Site stack — Notebook Hand */
const heading = Caveat({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const sans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const mono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/**
 * Polaroid quote band — editorial print (fits photo product).
 * Latin: Cormorant · TC: 霞鶩文楷 LXGW WenKai (warm literary kai, popular in TW/HK).
 */
const quoteLatin = Cormorant_Garamond({
  variable: "--font-quote",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const quoteCjk = LXGW_WenKai_TC({
  variable: "--font-quote-cjk",
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "Pofo — Client delivery for photographers",
    template: "%s · Pofo",
  },
  description:
    "The simplest, most beautiful, and most affordable client delivery tool for photographers. Private galleries, proofing, and time-limited RAW downloads.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${heading.variable} ${sans.variable} ${mono.variable} ${quoteLatin.variable} ${quoteCjk.variable} font-sans antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
