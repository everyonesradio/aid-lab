import type { Metadata } from "next";

import { Explorer } from "@/components/knowledge/Explorer";
import { AsOfForm } from "@/components/ui/AsOf";
import { PageHeader } from "@/components/ui/Primitives";
import { asOfValue, parseAsOf } from "@/lib/lab/beliefs";
import { getKnowledge } from "@/lib/lab/graph";
import { parseRef, ref } from "@/lib/lab/refs";
import { getDb } from "@/lib/lab/store";

export const metadata: Metadata = { title: "Knowledge" };

type Props = { searchParams: Promise<{ focus?: string; asOf?: string }> };

export default async function KnowledgePage({ searchParams }: Props) {
  const { focus, asOf: asOfParam } = await searchParams;
  const parsed = focus ? parseRef(focus) : null;
  const asOf = parseAsOf(asOfParam);
  const data = await getKnowledge(await getDb(), { asOf });
  const accepted = data.nodes.filter((n) => n.status === "accepted").length;
  return (
    <div className="space-y-8">
      <PageHeader
        code="03 / 04 :: Reflect"
        title="Knowledge"
        lede="Concepts, hypotheses, open questions and saved artifacts, and how they connect. Solid is accepted memory; dashed is still a proposal. Founding questions appear once something links to them."
        aside={
          <dl className="grid grid-cols-3 gap-6 font-mono text-xs">
            <div>
              <dt className="label">Records</dt>
              <dd className="mt-1 text-lg text-ink tabular">{data.nodes.length}</dd>
            </div>
            <div>
              <dt className="label">Accepted</dt>
              <dd className="mt-1 text-lg text-ink tabular">{accepted}</dd>
            </div>
            <div>
              <dt className="label">Links</dt>
              <dd className="mt-1 text-lg text-ink tabular">{data.edges.length}</dd>
            </div>
          </dl>
        }
      />
      <div className="space-y-2">
        <AsOfForm
          action="/knowledge"
          value={asOf ? asOfValue(asOf) : null}
          max={asOfValue(new Date())}
        />
        {asOf && (
          <p className="max-w-3xl text-sm leading-relaxed text-muted">
            Showing only what was accepted memory at the end of {asOfValue(asOf)} (UTC): concepts,
            hypothesis versions, artifacts and the links between them. Questions and contradictions
            have no dates yet and are left out.
          </p>
        )}
      </div>
      <Explorer data={data} focus={parsed ? ref(parsed.kind, parsed.id) : null} />
    </div>
  );
}
