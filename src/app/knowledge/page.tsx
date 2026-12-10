import type { Metadata } from "next";

import { Explorer } from "@/components/knowledge/Explorer";
import { PageHeader } from "@/components/ui/Primitives";
import { getKnowledge } from "@/lib/lab/graph";
import { parseRef, ref } from "@/lib/lab/refs";
import { getDb } from "@/lib/lab/store";

export const metadata: Metadata = { title: "Knowledge" };

type Props = { searchParams: Promise<{ focus?: string }> };

export default async function KnowledgePage({ searchParams }: Props) {
  const { focus } = await searchParams;
  const parsed = focus ? parseRef(focus) : null;
  const data = await getKnowledge(await getDb());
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
      <Explorer data={data} focus={parsed ? ref(parsed.kind, parsed.id) : null} />
    </div>
  );
}
