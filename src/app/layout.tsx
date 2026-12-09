import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegistrar } from "../components/ServiceWorkerRegistrar";
import { NavBar } from "../components/NavBar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nearu — what's around me",
  description: "Lodges, restaurants, bars, night clubs and play parks across Zambia, pinned to the exact spot with real photos and real prices.",
  manifest: "/manifest.webmanifest"
};

export const viewport: Viewport = {
  themeColor: "#0E7C66",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <NavBar />
        {children}
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
