import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Gamepad2,
  ImageDown,
  ShieldCheck,
  Timer,
  Users,
  Zap,
} from "lucide-react";
import { LivePointsPreview } from "@/components/LivePointsPreview";
import { Navbar } from "@/components/Navbar";
import { serializeJsonLd } from "@/lib/seo";

const FEATURES = [
  {
    icon: Timer,
    title: "60-Second Lobby Setup",
    description:
      "Set game, squad mode, ₹ entry fee, prize pool, kill points, and custom rank 1–10 placement scoring in one clean flow.",
    accent: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
  },
  {
    icon: Users,
    title: "Zero-Friction Team Signups",
    description:
      "Share a single link on WhatsApp or Discord. Squads submit IGNs, UIDs, and UPI payment screenshots without creating accounts.",
    accent: "text-cyan-400 border-cyan-500/30 bg-cyan-500/10",
  },
  {
    icon: ImageDown,
    title: "Instant Points Tables",
    description:
      "Enter match placements and finishes—Scrims computes totals automatically and prepares broadcast-ready PNG standings.",
    accent: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
  },
];

const SUPPORTED_GAMES = [
  { name: "Free Fire MAX", tag: "BR & Clash Squad" },
  { name: "BGMI", tag: "Classic & TDM Scrims" },
  { name: "Valorant", tag: "Custom Bracket & Points" },
];

const HOMEPAGE_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: "Scrims",
      url: "https://scrims.site",
      description:
        "Free Fire MAX & BGMI tournament hosting platform with UPI squad registration and automated broadcast PNG points tables.",
    },
    {
      "@type": "SoftwareApplication",
      name: "Scrims",
      applicationCategory: "GameApplication",
      operatingSystem: "Web",
      url: "https://scrims.site",
      description:
        "Host Free Fire MAX, BGMI, and Valorant custom rooms, automate UPI screenshot verification, and generate instant broadcast PNG points tables.",
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "INR",
        lowPrice: "0",
        highPrice: "399",
        offerCount: "3",
      },
    },
  ],
};

export default function HomePage() {
  return (
    <div className="relative flex min-h-screen flex-col bg-[#09090b] text-zinc-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(HOMEPAGE_JSON_LD),
        }}
      />
      <Navbar />

      {/* Ambient tactical glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-16 -z-0 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.16),rgba(6,182,212,0.06)_45%,transparent_75%)]"
      />

      <main className="relative z-10 flex-1">
        {/* Hero Section */}
        <section className="bg-esports-grid border-b border-zinc-800/70">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:items-center lg:gap-12 lg:py-20">
            <div className="flex flex-col items-start lg:col-span-7">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-emerald-300">
                <Flame className="h-3.5 w-3.5 text-emerald-400" />
                <span>BUILT FOR MOBILE ESPORTS ORGANIZERS</span>
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08]">
                Run Custom Scrims &amp; Instant Points Tables in{" "}
                <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                  60 Seconds
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
                Ditch messy Google Sheets and manual screenshot tracking. Launch
                paid or free lobbies for Free Fire MAX, BGMI, and Valorant,
                approve squads in seconds, and generate live standings.
              </p>

              <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
                <Link
                  href="/create"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-base font-bold text-zinc-950 shadow-[0_0_28px_rgba(16,185,129,0.4)] transition-all hover:bg-emerald-400 active:scale-[0.98] sm:w-auto"
                >
                  <Zap className="h-4.5 w-4.5 fill-zinc-950" />
                  <span>Create Tournament</span>
                  <ArrowRight className="h-4.5 w-4.5" />
                </Link>

                <a
                  href="#features"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 px-5 py-3.5 text-sm font-semibold text-zinc-200 transition-colors hover:border-cyan-500/40 hover:text-cyan-300 sm:w-auto"
                >
                  <span>See How It Works</span>
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs font-medium text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Standard 12-9-8-7-6-5-4-3-2-1 preset
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-cyan-400" />
                  UPI screenshot verification
                </span>
              </div>
            </div>

            {/* Live Standings Preview Card */}
            <div className="lg:col-span-5">
              <LivePointsPreview />
            </div>
          </div>
        </section>

        {/* Supported Games Strip */}
        <section className="border-b border-zinc-800/70 bg-zinc-950/60">
          <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500">
              <Gamepad2 className="h-4 w-4 text-cyan-400" />
              <span>Ready for Top Titles</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-4">
              {SUPPORTED_GAMES.map((game) => (
                <div
                  key={game.name}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 px-4 py-2.5"
                >
                  <span className="text-sm font-semibold text-white">
                    {game.name}
                  </span>
                  <span className="text-xs text-zinc-400">{game.tag}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              Built for Speed
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Everything an esports host needs on match night
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base">
              Designed mobile-first so you can verify slots, track kills, and
              publish standings straight from your phone between custom rooms.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="group rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-6 transition-colors hover:border-emerald-500/40 hover:bg-zinc-900/70"
                >
                  <div
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${feature.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-white">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800/80 bg-[#09090b]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-zinc-500 sm:flex-row sm:px-6">
          <p className="flex items-center gap-2">
            <Image
              src="/logo-mark.png"
              alt="Scrims logo"
              width={20}
              height={20}
              className="h-5 w-5 rounded object-cover"
            />
            <span>
              <span className="font-semibold text-zinc-300">Scrims</span> (
              <span className="text-cyan-400">scrims.site</span>) — Mobile
              Esports Tournament &amp; Scrims Manager
            </span>
          </p>
          <Link
            href="/create"
            className="font-medium text-emerald-400 transition-colors hover:text-emerald-300"
          >
            Launch a Scrim Lobby →
          </Link>
        </div>
      </footer>
    </div>
  );
}
