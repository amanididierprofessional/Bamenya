import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Tasgame — Hold your nerve. Don't spill!", description: "A real-time multiplayer water game. Take turns filling one glass. Don't let it overflow.", applicationName: "Tasgame" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7fbf5" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
