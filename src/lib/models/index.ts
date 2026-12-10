import "server-only";

import { mockFixtures } from "@/lib/lab/mock-fixtures";

import { createAnthropicProvider } from "./anthropic";
import { createMockProvider } from "./mock";
import { createOllamaProvider } from "./ollama";
import type { ModelProvider, ProviderId } from "./types";

let cached: ModelProvider | null = null;

/** The configured provider. The only place that knows which one is in use. */
export function getProvider(): ModelProvider {
  if (cached) return cached;
  const id = (process.env.MODEL_PROVIDER || "anthropic") as ProviderId;
  cached =
    id === "mock"
      ? createMockProvider(mockFixtures)
      : id === "ollama"
        ? createOllamaProvider()
        : createAnthropicProvider();
  return cached;
}

export type { ModelInfo, ModelProvider } from "./types";
