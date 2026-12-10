import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./globals.css";

import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/shell/Breadcrumbs";
import { Clock } from "@/components/shell/Clock";
import { modelLabel, persistenceLabel } from "@/components/shell/labels";
import { MotionProvider } from "@/components/shell/MotionProvider";
import { Notices } from "@/components/shell/Notices";
import { Sidebar } from "@/components/shell/Sidebar";
import { StatusBar } from "@/components/shell/StatusBar";
import { Token } from "@/components/ui/Token";
import { getLabStatus } from "@/lib/lab/status";

// Every page reads live lab state.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "AID-Lab", template: "%s · AID-Lab" },
  description: "An experiment in intelligence, memory, and discovery.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const status = await getLabStatus();
  const agent = modelLabel(status.model);
  const memory = persistenceLabel(status.persistence);
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-ink focus:px-3 focus:py-2 focus:text-paper"
        >
          Skip to content
        </a>
        <MotionProvider>
          <div className="lg:grid lg:grid-cols-[244px_minmax(0,1fr)]">
            <Sidebar
              status={{
                agent: { ...agent, model: status.model.model, provider: status.model.provider },
                memory,
                pending: status.stats.pending,
              }}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-4 border-b border-line px-5 py-3 md:px-8">
                <Breadcrumbs />
                <div className="ml-auto hidden shrink-0 items-center gap-4 font-mono text-[0.66rem] tracking-[0.08em] text-muted uppercase sm:flex">
                  <span title={memory.hint}>
                    Memory <Token tone={memory.tone}>{memory.text}</Token>
                  </span>
                  <Clock />
                </div>
              </div>
              <Notices status={status} />
              <main id="main" className="px-5 pt-8 md:px-8 md:pt-10">
                {children}
              </main>
              <StatusBar status={status} />
            </div>
          </div>
        </MotionProvider>
      </body>
    </html>
  );
}
