import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "PulseBot — Internet Music Finder & Discord-Style Jukebox",
  description:
    "Search & stream music across YouTube, Spotify links, Deezer, iTunes, and Audius with slash commands, persistent room queues, Auto-DJ, and lyrics.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable} dark`}>
      <body className="bg-[#0B0D13] font-sans text-slate-100 antialiased selection:bg-[#5865F2]/40 selection:text-white">
        {children}
      </body>
    </html>
  );
}
