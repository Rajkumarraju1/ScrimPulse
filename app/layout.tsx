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

const DEFAULT_TITLE = "Scrims — Free Fire MAX & BGMI Tournament Platform";
const DEFAULT_DESCRIPTION =
  "Run custom Free Fire MAX & BGMI scrims, automate UPI squad registrations, and generate broadcast-ready PNG points tables in seconds on scrims.site.";

export const metadata: Metadata = {
  metadataBase: new URL("https://scrims.site"),
  title: {
    default: DEFAULT_TITLE,
    template: "%s | Scrims — Free Fire MAX & BGMI Tournament Platform",
  },
  description: DEFAULT_DESCRIPTION,
  keywords: [
    "Free Fire MAX scrims",
    "BGMI custom rooms",
    "esports points table maker",
    "scrims registration",
    "paid custom room tournament",
    "BGMI points table generator",
    "Free Fire tournament organizer",
    "mobile esports India",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: "https://scrims.site",
    siteName: "Scrims",
    locale: "en_IN",
    images: [
      {
        url: "/logo.jpg",
        width: 1024,
        height: 570,
        alt: "Scrims — Free Fire MAX & BGMI Tournament Platform",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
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
