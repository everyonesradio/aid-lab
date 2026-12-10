import "server-only";

import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationNodeDatum,
} from "d3-force";

import type { Db } from "@/lib/db/driver";

import { beliefsAt } from "./beliefs";
import { ref, type RefKind } from "./refs";
import {
  listAllHypotheses,
  listClaims,
  listConcepts,
  listContradictions,
  listQuestions,
  listRelations,
  rows,
} from "./repo";
import type { EventRow, ReviewStatus } from "./types";
import {
  claimView,
  conceptView,
  contradictionView,
  hypothesisView,
  questionView,
  type RecordView,
} from "./views";

export interface GraphNode {
  code: string;
  kind: RefKind;
  label: string;
  status: ReviewStatus;
  weight: number;
  x: number;
  y: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  relation: string;
  status: ReviewStatus;
}

export interface Knowledge {
  nodes: GraphNode[];
  edges: GraphEdge[];
  records: Record<string, RecordView>;
  versions: Record<string, RecordView[]>;
  provenance: Record<string, Pick<EventRow, "id" | "type" | "actor" | "summary" | "created_at">[]>;
  width: number;
  height: number;
}

/**
 * The knowledge graph, laid out on the server. d3-force places nodes
 * deterministically when no starting positions are given, so the same records
 * always draw the same picture, and the client gets coordinates, not physics.
 */
export async function getKnowledge(
  db: Db,
  opts: { includeRejected?: boolean; asOf?: Date | null } = {},
): Promise<Knowledge> {
  const scope = opts.includeRejected ? "all" : "visible";
  const held = opts.asOf ? await beliefsAt(db, opts.asOf) : null;
  const [concepts, hypotheses, questions, contradictions, claims, relations] = held
    ? // As of a past date: only what was held then, shown as accepted (ADR 0006).
      // Questions and contradictions have no dates yet, so they are left out.
      [
        held.concepts.map((c) => ({ ...c, review_status: "accepted" as const })),
        await listAllHypotheses(db),
        [],
        [],
        held.claims.map((k) => ({ ...k, review_status: "accepted" as const })),
        held.relations.map((r) => ({ ...r, review_status: "accepted" as const })),
      ]
    : await Promise.all([
        listConcepts(db, scope),
        listAllHypotheses(db),
        listQuestions(db, "open", scope),
        listContradictions(db, scope),
        listClaims(db, { scope }),
        listRelations(db, scope),
      ]);
  const heldIds = held ? new Set(held.hypotheses.map((h) => h.id)) : null;

  const records: Record<string, RecordView> = {};
  const versions: Record<string, RecordView[]> = {};
  const byId = new Map(hypotheses.map((h) => [h.id, h]));
  const visibleH = heldIds
    ? hypotheses
        .filter((h) => heldIds.has(h.id))
        .map((h) => ({ ...h, review_status: "accepted" as const }))
    : hypotheses.filter(
        (h) =>
          (h.status === "current" || h.status === "candidate") &&
          (opts.includeRejected || h.review_status !== "rejected"),
      );
  for (const h of hypotheses) {
    const v = hypothesisView(h, h.supersedes_id ? byId.get(h.supersedes_id) : null);
    (versions[`L${h.lineage_id}`] ??= []).push(v);
  }
  for (const c of concepts) records[ref("concept", c.id)] = conceptView(c);
  for (const h of visibleH)
    records[ref("hypothesis", h.id)] = hypothesisView(
      h,
      h.supersedes_id ? byId.get(h.supersedes_id) : null,
    );
  for (const q of questions)
    records[ref("question", q.id)] = {
      ...questionView(q),
      status: q.review_status,
      subject: "record",
    };
  for (const x of contradictions) records[ref("contradiction", x.id)] = contradictionView(x);
  for (const k of claims) records[ref("claim", k.id)] = claimView(k);

  const lineageOf: Record<string, string> = {};
  for (const h of visibleH) lineageOf[ref("hypothesis", h.id)] = `L${h.lineage_id}`;

  const edges: GraphEdge[] = relations
    .filter((r) => records[r.source_ref] && records[r.target_ref])
    .map((r) => ({
      source: r.source_ref,
      target: r.target_ref,
      relation: r.relation,
      status: r.review_status,
    }));
  for (const x of contradictions) {
    for (const code of x.refs) {
      if (records[code]) {
        edges.push({
          source: ref("contradiction", x.id),
          target: code,
          relation: "contradicts",
          status: x.review_status,
        });
      }
    }
  }

  const degree = new Map<string, number>();
  for (const e of edges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }
  // Founding questions with no links would only add noise to the picture.
  const codes = Object.keys(records).filter(
    (c) => !(c.startsWith("Q-") && !degree.get(c) && records[c].origin === "founding"),
  );

  type N = SimulationNodeDatum & { code: string };
  const simNodes: N[] = codes.map((code) => ({ code }));
  const simLinks = edges
    .filter((e) => codes.includes(e.source) && codes.includes(e.target))
    .map((e) => ({ source: e.source, target: e.target }));
  const width = 960;
  const height = 620;
  const sim = forceSimulation(simNodes)
    .force(
      "link",
      forceLink<N, { source: string; target: string }>(simLinks)
        .id((d) => d.code)
        .distance(90)
        .strength(0.6),
    )
    .force("charge", forceManyBody().strength(-260))
    .force("collide", forceCollide(34))
    .force("x", forceX(0).strength(0.06))
    .force("y", forceY(0).strength(0.09))
    .stop();
  for (let i = 0; i < 320; i++) sim.tick();

  const xs = simNodes.map((n) => n.x ?? 0);
  const ys = simNodes.map((n) => n.y ?? 0);
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs, 0),
    Math.max(...xs, 0),
    Math.min(...ys, 0),
    Math.max(...ys, 0),
  ];
  const pad = 90;
  const sx = (width - pad * 2) / Math.max(1, maxX - minX);
  const sy = (height - pad * 2) / Math.max(1, maxY - minY);
  const s = Math.min(sx, sy, 1.6);
  const ox = (width - (maxX - minX) * s) / 2;
  const oy = (height - (maxY - minY) * s) / 2;

  const nodes: GraphNode[] = simNodes.map((n) => {
    const r = records[n.code];
    return {
      code: n.code,
      kind: r.kind,
      label:
        r.kind === "concept" ? r.title : r.title.length > 42 ? `${r.title.slice(0, 40)}…` : r.title,
      status: r.status,
      weight: degree.get(n.code) ?? 0,
      x: Math.round(((n.x ?? 0) - minX) * s + ox),
      y: Math.round(((n.y ?? 0) - minY) * s + oy),
    };
  });

  const provRows = codes.length
    ? await rows<EventRow>(
        db,
        `select id, type, actor, summary, created_at, ref from events where ref = any($1::text[]) order by id`,
        [codes],
      )
    : [];
  const provenance: Knowledge["provenance"] = {};
  for (const e of provRows) (provenance[e.ref!] ??= []).push(e);

  const versionsByCode: Record<string, RecordView[]> = {};
  for (const [code, lin] of Object.entries(lineageOf)) versionsByCode[code] = versions[lin];

  return {
    nodes,
    edges: edges.filter((e) => codes.includes(e.source) && codes.includes(e.target)),
    records,
    versions: versionsByCode,
    provenance,
    width,
    height,
  };
}
