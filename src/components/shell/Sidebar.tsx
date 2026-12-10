"use client";

import { Menu, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Wordmark } from "@/components/brand/Mark";
import { Token, type TokenTone } from "@/components/ui/Token";

import { locate, STAGES, SYSTEM_ITEMS, type NavItem } from "./nav";

export interface SidebarStatus {
  agent: { text: string; tone: TokenTone; model: string; provider: string };
  memory: { text: string; tone: TokenTone; hint: string };
  pending: number;
  /** Signed-in email; null when sign-in is off (local development). */
  researcher: string | null;
}

function Item({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      title={item.purpose}
      aria-current={active ? "page" : undefined}
      className={`group relative flex items-center gap-2 py-1.5 pr-2 pl-4 text-[0.85rem] transition-colors ${
        active ? "text-ink" : "text-muted hover:text-ink"
      }`}
    >
      {active && (
        <motion.span
          layoutId="nav-active"
          className="absolute top-1 bottom-1 left-0 w-0.5 bg-signal"
          transition={{ type: "spring", stiffness: 520, damping: 42 }}
        />
      )}
      <span
        aria-hidden
        className={`font-mono text-[0.7rem] ${active ? "text-signal" : "text-faint group-hover:text-muted"}`}
      >
        {active ? ">" : "·"}
      </span>
      {item.label}
    </Link>
  );
}

function Contents({ status, path }: { status: SidebarStatus; path: string }) {
  const here = locate(path);
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pt-5 pb-6">
        <Link href="/" aria-label="AID-Lab overview">
          <Wordmark />
        </Link>
        <p className="mt-2 font-mono text-[0.62rem] leading-4 tracking-[0.08em] text-faint uppercase">
          Artificial Intellectual
          <br />
          Development Laboratory
        </p>
      </div>

      <nav aria-label="Primary" className="flex-1 space-y-5 overflow-y-auto px-3">
        {STAGES.map((stage) => {
          const activeStage = here.stage?.index === stage.index;
          return (
            <div key={stage.index}>
              <p className="flex items-center gap-2 px-2 pb-1 font-mono text-[0.62rem] tracking-[0.14em] uppercase">
                <span className={activeStage ? "text-signal" : "text-faint"}>{stage.index}</span>
                <span className={activeStage ? "text-ink" : "text-muted"}>{stage.name}</span>
              </p>
              <ul>
                {stage.items.map((item) => (
                  <li key={item.href}>
                    <Item item={item} active={here.item?.href === item.href} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}

        <Link
          href="/memory?view=review"
          className="mx-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border border-line bg-card px-3 py-2 text-[0.8rem] text-ink-2 transition-colors hover:border-line-2"
        >
          Review queue
          <Token tone={status.pending ? "warn" : "muted"}>
            {status.pending ? `${status.pending} pending` : "clear"}
          </Token>
        </Link>

        <div className="border-t border-line pt-3">
          {SYSTEM_ITEMS.map((item) => (
            <Item key={item.href} item={item} active={here.item?.href === item.href} />
          ))}
          <a
            href="/api/export"
            className="flex items-center gap-2 py-1.5 pl-4 text-[0.85rem] text-muted transition-colors hover:text-ink"
            title="Download every record as one JSON file."
          >
            <span aria-hidden className="font-mono text-[0.7rem] text-faint">
              ·
            </span>
            Export memory
          </a>
        </div>
      </nav>

      <div className="mx-3 mt-3 flex items-center justify-between gap-2 px-1 font-mono text-[0.68rem] text-muted">
        {status.researcher ? (
          <>
            <span className="truncate text-ink-2" title={`Signed in as ${status.researcher}`}>
              {status.researcher}
            </span>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="shrink-0 underline-offset-2 hover:text-ink hover:underline"
              >
                Sign out
              </button>
            </form>
          </>
        ) : (
          <span title="AID_AUTH=off or Supabase isn't configured. Local only.">Sign-in off</span>
        )}
      </div>

      <div className="m-3 border border-line bg-card p-3" aria-label="Agent identity">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[0.68rem] tracking-[0.12em] text-ink uppercase">
            Research Agent 01
          </p>
          <Token tone={status.agent.tone}>{status.agent.text}</Token>
        </div>
        <dl className="mt-2 space-y-1 font-mono text-[0.68rem] text-muted">
          <div className="flex justify-between gap-2">
            <dt>Model</dt>
            <dd
              className="truncate text-ink-2"
              title={`${status.agent.provider}: ${status.agent.model}`}
            >
              {status.agent.model}
            </dd>
          </div>
          <div className="flex justify-between gap-2" title={status.memory.hint}>
            <dt>Memory</dt>
            <dd className={status.memory.tone === "warn" ? "text-warn" : "text-ink-2"}>
              {status.memory.text}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

export function Sidebar({ status }: { status: SidebarStatus }) {
  const path = usePathname();
  // Open for the page it was opened on; navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (v: boolean) => setOpenOn(v ? path : null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-paper/95 lg:block">
        <Contents status={status} path={path} />
      </aside>

      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-line bg-paper/95 px-4 py-2.5 backdrop-blur lg:hidden">
        <Link href="/" aria-label="AID-Lab overview">
          <Wordmark />
        </Link>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open navigation"
          aria-expanded={open}
          className="-mr-1 p-1.5 text-ink"
        >
          <Menu size={20} strokeWidth={1.75} />
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              aria-label="Close navigation"
              className="absolute inset-0 bg-ink/20"
              onClick={() => setOpen(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              className="absolute inset-y-0 left-0 w-[84%] max-w-[300px] border-r border-line bg-paper"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 40 }}
            >
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close navigation"
                className="absolute top-4 right-3 p-1.5 text-muted"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
              <Contents status={status} path={path} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
