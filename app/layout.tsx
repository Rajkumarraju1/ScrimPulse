import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://scrims.site"),
  title: "Scrims - Run Scrims & Generate Points Tables",
  description:
    "Run custom esports scrims and instant points tables on scrims.site for Free Fire MAX, BGMI, and Valorant. Automate team registrations, lobby tracking, and PNG standings.",
  openGraph: {
    title: "Scrims - Run Scrims & Generate Points Tables",
    description:
      "Run custom esports scrims and instant points tables on scrims.site for Free Fire MAX, BGMI, and Valorant.",
    url: "https://scrims.site",
    siteName: "Scrims",
    images: [
      {
        url: "/logo.jpg",
        width: 1024,
        height: 570,
        alt: "Scrims — Esports Tournament & Scrims Manager",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Scrims - Run Scrims & Generate Points Tables",
    description:
      "Run custom esports scrims and instant points tables on scrims.site.",
    images: ["/logo.jpg"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#09090b] text-zinc-100 selection:bg-emerald-500/30 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
