import type { TokenTone } from "@/components/ui/Token";
import type { LabStatus } from "@/lib/lab/status";

export function persistenceLabel(mode: LabStatus["persistence"]): {
  text: string;
  tone: TokenTone;
  hint: string;
} {
  return {
    postgres: { text: "Postgres", tone: "live" as const, hint: "Persisted to Postgres." },
    local: {
      text: "Local",
      tone: "live" as const,
      hint: "Persisted to ./.data (PGlite) on this machine.",
    },
    ephemeral: {
      text: "Ephemeral",
      tone: "warn" as const,
      hint: "In memory only. Records are lost when the server restarts. Set DATABASE_URL or connect Supabase.",
    },
  }[mode];
}

export function modelLabel(model: LabStatus["model"]): { text: string; tone: TokenTone } {
  if (model.simulated) return { text: "Simulated", tone: "warn" };
  if (!model.configured) return { text: "Offline", tone: "alert" };
  return { text: "Active", tone: "live" };
}
