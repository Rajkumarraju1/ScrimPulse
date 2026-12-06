import Link from "next/link";
import { Plus, Zap } from "lucide-react";

interface NavbarProps {
  showCreateCta?: boolean;
}

export function Navbar({ showCreateCta = true }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090b]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-2.5 focus:outline-none"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.2)] transition-transform group-hover:scale-105">
            <Zap className="h-4.5 w-4.5 fill-emerald-400/20" />
          </span>
          <div className="flex flex-col">
            <span className="text-base font-bold tracking-tight text-white">
              Scrim<span className="text-emerald-400">Pulse</span>
            </span>
            <span className="text-[10px] font-medium uppercase tracking-widest text-zinc-500">
              Esports Ops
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
          {showCreateCta && (
            <Link
              href="/create"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-sm font-semibold text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all hover:bg-emerald-400 active:scale-[0.98]"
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
