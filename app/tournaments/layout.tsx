import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Live Free Fire MAX & BGMI Scrims & Custom Rooms",
  description:
    "Browse live Free Fire MAX, BGMI, and Valorant custom rooms, join open squad registrations with instant UPI checks, and inspect verified points tables on scrims.site.",
  alternates: {
    canonical: "/tournaments",
  },
  openGraph: {
    title: "Live Free Fire MAX & BGMI Scrims & Custom Rooms | Scrims",
    description:
      "Discover open mobile esports custom rooms, verify slot lists, and explore official PNG-ready points tables.",
    url: "https://scrims.site/tournaments",
    siteName: "Scrims",
    locale: "en_IN",
    type: "website",
  },
};

export default function TournamentsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
