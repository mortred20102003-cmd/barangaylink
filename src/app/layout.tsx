import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "LamionLink | Barangay Lamion Services Portal",
    template: "%s | LamionLink",
  },
  description:
    "Progressive Web App for Barangay Lamion, Municipality of Bongao, Province of Tawi-Tawi — digital document requests, advisories, and resident verification.",
  applicationName: "LamionLink",
  icons: {
    icon: "/bongao-logo.png",
    apple: "/bongao-logo.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "LamionLink",
  },
};

export const viewport: Viewport = {
  themeColor: "#0A3A2A",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-gray-50 text-gray-900">
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}