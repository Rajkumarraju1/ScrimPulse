"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { LayoutDashboard, Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface NavbarProps {
  showCreateCta?: boolean;
}

export function Navbar({ showCreateCta = true }: NavbarProps) {
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (active) {
          setHasSession(Boolean(session?.user));
        }
      } catch {
        // Ignore auth check errors if env vars aren't configured yet
      }
    }

    checkSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setHasSession(Boolean(session?.user));
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090b]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-2.5 focus:outline-none"
        >
          <Image
            src="/logo-mark.png"
            alt="Scrims logo"
            width={38}
            height={38}
            priority
            className="h-9.5 w-9.5 rounded-xl border border-emerald-400/35 object-cover shadow-[0_0_20px_rgba(16,185,129,0.22)] transition-transform group-hover:scale-105"
          />
          <div className="flex flex-col">
            <span className="text-base font-extrabold tracking-tight text-white">
              Scrim
              <span className="bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
                s
              </span>
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-widest text-cyan-400/80">
              scrims.site
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-zinc-400 transition-colors hover:text-white sm:inline-flex"
          >
            Overview
          </Link>
          <Link
            href="/tournaments"
            className="rounded-lg px-2.5 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:text-emerald-400 sm:px-3 sm:text-sm"
          >
            Browse Scrims
          </Link>
          {hasSession && (
            <Link
              href="/create"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/20 sm:text-sm"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>My Tournaments</span>
            </Link>
          )}
          {showCreateCta && (
            <Link
              href="/create"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all hover:bg-emerald-400 active:scale-[0.98] sm:text-sm"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Create Tournament</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
