import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import "./lily-depth.css";
import "./lily-hero.css";
import { Ambient3D } from "@/components/Ambient3D";
import { AppNav } from "@/components/app/AppNav";
import { LilyDepth } from "@/components/lily/LilyDepth";
import { LilyHero } from "@/components/lily/LilyHero";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#030304",
};

export const metadata: Metadata = {
  title: "Another Universe",
  description: "Another Universe. Just admit it, you're lonely, don't you?",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${spaceGrotesk.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Suspense fallback={null}>
          <Ambient3D />
        </Suspense>
        <Suspense fallback={null}>
          <LilyDepth />
          <LilyHero />
        </Suspense>
        <div className="relative z-10 flex min-h-full flex-1 flex-col">
          {children}
        </div>
        <Suspense fallback={null}>
          <AppNav />
        </Suspense>
      </body>
    </html>
  );
}
