import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Bamenya — How well do you know me?", description: "A little game for two people who know each other by heart.", applicationName: "Bamenya" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#fffdf8" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
