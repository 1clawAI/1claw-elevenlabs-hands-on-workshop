import type { Metadata } from "next";
import { Bakbak_One, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const bakbak = Bakbak_One({ variable: "--font-bakbak", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: "1Claw × ElevenLabs · Hands-on workshop",
  description: "A voice chat bot whose API keys move from .env to a 1Claw vault, then behind 1Claw Shroud.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${bakbak.variable}`}>
      <body>{children}</body>
    </html>
  );
}
