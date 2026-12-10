import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { Geist, Geist_Mono, Geist_Pixel } from "next/font/google";

const geist = Geist({
  subsets: ["latin"],
  weight: "variable",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: "variable",
});

const geistPixel = Geist_Pixel({
  adjustFontFallback: false,
  subsets: ["latin"],
  weight: "variable",
});

export const metadata: Metadata = {
  description: "Created with v0",
  generator: "v0.app",
  title: "Weather",
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { color: "white", media: "(prefers-color-scheme: light)" },
    { color: "black", media: "(prefers-color-scheme: dark)" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistMono.className} ${geist.className} ${geistPixel.className} antialiased scheme-only-dark bg-background color-foreground`}
      >
        {children}
        {process.env.NODE_ENV === "production" && <Analytics />}
      </body>
    </html>
  );
}
