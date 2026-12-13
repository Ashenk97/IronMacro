import { brand } from "@ironmacro/config";
import { SerwistProvider } from "@serwist/turbopack/react";
import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";

import { AppShell } from "@/components/shell/app-shell";
import { CommandPalette } from "@/components/command-palette";
import { OfflineSync } from "@/components/offline-sync";
import { RegisterServiceWorker } from "@/components/register-service-worker";
import { StarterTemplateModal } from "@/components/starter-template-modal";
import { ThemeProvider } from "@/components/theme-provider";
import { TourProvider } from "@/components/tour/tour-provider";
import { WorkoutResume } from "@/components/workout-resume";

import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  applicationName: brand.name,
  title: brand.name,
  description: brand.description,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: brand.name,
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: brand.color.canvas,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <SerwistProvider swUrl="/serwist/sw.js" register={false} reloadOnOnline={false}>
          <RegisterServiceWorker />
          <ThemeProvider>
            <TourProvider>
              <AppShell>{children}</AppShell>
              <WorkoutResume />
              <CommandPalette />
              <OfflineSync />
              <StarterTemplateModal />
            </TourProvider>
          </ThemeProvider>
        </SerwistProvider>
      </body>
    </html>
  );
}
