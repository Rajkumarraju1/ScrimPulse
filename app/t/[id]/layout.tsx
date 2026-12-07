import type { Metadata } from "next";
import { Suspense } from "react";
import { getTournamentForSeo, serializeJsonLd } from "@/lib/seo";

interface TournamentLayoutProps {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const tournament = await getTournamentForSeo(id);

  if (!tournament) {
    return {
      title: "Tournament Registration",
      description:
        "Register your squad or view live points tables for Free Fire MAX & BGMI scrims on scrims.site.",
      alternates: {
        canonical: `/t/${id}`,
      },
    };
  }

  const entryLabel =
    tournament.entry_fee === 0 ? "Free Entry" : `₹${tournament.entry_fee} Entry`;
  const prizeSnippet = tournament.prize_pool
    ? ` • Prize Pool: ${tournament.prize_pool}`
    : "";
  const statusAction =
    tournament.status === "completed"
      ? "Official Points Table & Standings"
      : "Squad Registration Open";

  const title = `${tournament.title} (${tournament.game} • ${tournament.mode})`;
  const description = `${statusAction} for ${tournament.title} — ${tournament.game} ${tournament.mode} custom tournament (${entryLabel}${prizeSnippet}) on scrims.site.`;
  const ogImages = tournament.custom_logo_url
    ? [
        {
          url: tournament.custom_logo_url,
          alt: `${tournament.title} (${tournament.game} ${tournament.mode}) tournament logo`,
        },
      ]
    : [
        {
          url: "/logo.jpg",
          width: 1024,
          height: 570,
          alt: `${tournament.title} on Scrims`,
        },
      ];

  return {
    title,
    description,
    alternates: {
      canonical: `/t/${tournament.id}`,
    },
    openGraph: {
      title: `${tournament.title} — ${tournament.game} ${tournament.mode} (${entryLabel})`,
      description,
      url: `https://scrims.site/t/${tournament.id}`,
      siteName: "Scrims",
      locale: "en_IN",
      type: "website",
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title: `${tournament.title} — ${tournament.game} ${tournament.mode}`,
      description,
      images: tournament.custom_logo_url
        ? [tournament.custom_logo_url]
        : ["/logo.jpg"],
    },
  };
}

async function TournamentJsonLd({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const { id } = await paramsPromise;
  const tournament = await getTournamentForSeo(id);
  if (!tournament) return null;

  const url = `https://scrims.site/t/${tournament.id}`;
  const entryLabel =
    tournament.entry_fee === 0 ? "Free Entry" : `₹${tournament.entry_fee} INR`;
  const prizeLabel = tournament.prize_pool
    ? ` Prize pool: ${tournament.prize_pool}.`
    : "";

  const eventJsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: tournament.title,
    description: `${tournament.game} ${tournament.mode} esports tournament (${entryLabel}).${prizeLabel}`,
    sport: tournament.game,
    startDate: tournament.created_at,
    eventStatus:
      tournament.status === "completed"
        ? "https://schema.org/EventCompleted"
        : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
    url,
    image: tournament.custom_logo_url || "https://scrims.site/logo.jpg",
    location: {
      "@type": "VirtualLocation",
      url,
    },
    organizer: {
      "@type": "Organization",
      name: "Scrims",
      url: "https://scrims.site",
    },
    offers: {
      "@type": "Offer",
      price: tournament.entry_fee,
      priceCurrency: "INR",
      availability:
        tournament.status === "completed"
          ? "https://schema.org/SoldOut"
          : "https://schema.org/InStock",
      url,
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(eventJsonLd) }}
    />
  );
}

export default function TournamentLayout({
  children,
  params,
}: TournamentLayoutProps) {
  return (
    <>
      <Suspense fallback={null}>
        <TournamentJsonLd paramsPromise={params} />
      </Suspense>
      {children}
    </>
  );
}
