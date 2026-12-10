import type { Metadata } from "next";

import { Mark, Wordmark } from "@/components/brand/Mark";
import { PageHeader, SectionLabel } from "@/components/ui/Primitives";
import { RefTag } from "@/components/ui/RefTag";
import { Token } from "@/components/ui/Token";
import { drawNetwork } from "@/lib/lab/ascii";

export const metadata: Metadata = { title: "Identity" };

const COLORS = [
  { name: "Paper", token: "paper", hex: "#F7F7F4", role: "Ground. Every screen starts here." },
  { name: "Ink", token: "ink", hex: "#17191C", role: "Text, the mark, primary actions." },
  { name: "Muted", token: "muted", hex: "#5F656D", role: "Secondary text. 5.5:1 on paper." },
  {
    name: "Faint",
    token: "faint",
    hex: "#858B93",
    role: "Rules, glyphs, large labels only. 3.3:1.",
  },
  { name: "Line", token: "line", hex: "#E4E5E0", role: "Borders and the coordinate grid." },
  {
    name: "Signal",
    token: "signal",
    hex: "#315EF5",
    role: "The one accent: conclusions, focus, the agent's voice.",
  },
  { name: "Live", token: "live", hex: "#16784C", role: "State only: accepted, measured, running." },
  {
    name: "Warn",
    token: "warn",
    hex: "#9A5A00",
    role: "State only: pending, simulated, ephemeral.",
  },
  {
    name: "Alert",
    token: "alert",
    hex: "#BF3428",
    role: "State only: rejected, failed, contradiction.",
  },
];

const GRAMMAR = [
  [">", "Input. Something a person said or did."],
  ["::", "System output, or a section of the instrument."],
  ["//", "Path separator in breadcrumbs. Never decoration."],
  ["∴", "Therefore. A conclusion, an accepted record."],
  ["∵", "Because. Provenance: where something came from."],
  ["↺", "Reflection. A second reading of an exchange."],
  ["→", "Becomes. A revision, a link, a next step."],
  ["+ / -", "Added / removed, in the log."],
  ["01 / 04", "Position in the research loop."],
  ["[ WORD ]", "A state. Always a word, never only a color."],
];

const TERRITORIES = [
  {
    key: "A",
    name: "Research Institution",
    idea: "The lab as a serious place: journals, archives, footnotes, numbered figures.",
    keep: "Discipline. Numbered sections, figure captions, citations, restraint.",
    risk: "Alone it reads as a university website: credible, static, and nothing is happening.",
    specimen: (
      <div className="space-y-3">
        <p className="font-mono text-[0.6rem] tracking-[0.12em] text-muted uppercase">
          Vol. 1 · Working paper 003
        </p>
        <p className="font-display text-[1.7rem] leading-[1.1] text-ink">
          On continuity as a precondition for identity
        </p>
        <div className="h-px bg-ink" />
        <p className="text-[0.7rem] leading-relaxed text-muted">
          We report a first measurement of retention across sessions.<sup>1</sup> Fig. 2 shows
          recall@5 against record count.
        </p>
        <p className="text-[0.6rem] text-faint">1. memory-v1, run 004. See Appendix B.</p>
      </div>
    ),
  },
  {
    key: "B",
    name: "Computational Observatory",
    idea: "The lab as an instrument: readouts, telemetry, plotted traces, live state.",
    keep: "Honesty about state. Readouts, timestamps, counts, plots drawn from data.",
    risk: "Alone it drifts into a sci-fi dashboard: dark, glowing, and full of numbers that mean nothing.",
    specimen: (
      <div className="space-y-2 font-mono text-[0.65rem]">
        <div className="flex justify-between text-muted">
          <span>:: RETENTION</span>
          <span>RUN 004</span>
        </div>
        <p className="text-3xl text-ink tabular">0.83</p>
        <p className="text-signal">▁▂▂▃▅▅▆▇</p>
        <div className="grid grid-cols-3 gap-2 border-t border-line pt-2 text-muted">
          <span>C 041</span>
          <span>H 012</span>
          <span>Q 009</span>
        </div>
        <p className="text-faint">02:14:07 UTC · [ LIVE ]</p>
      </div>
    ),
  },
  {
    key: "C",
    name: "Experimental Laboratory",
    idea: "The lab as a bench: notebooks, specimens, annotations, things in progress.",
    keep: "Process made visible. Drafts, versions, margins, the researcher's hand.",
    risk: "Alone it gets precious: sketchbook textures and handwriting that slow real work down.",
    specimen: (
      <div className="space-y-2">
        <p className="font-mono text-[0.6rem] text-muted">&gt; RESEARCHER · M-031</p>
        <p className="font-display text-lg leading-snug text-ink">
          What if continuity is narrative, not causal?
        </p>
        <p className="border-l-2 border-signal pl-2 text-[0.72rem] text-ink-2">
          ◆ H-007 v2 <span className="text-alert line-through">0.60</span> → 0.45 · challenged
        </p>
        <p className="font-mono text-[0.6rem] text-faint">↺ R-019 · proposed · [ PENDING ]</p>
      </div>
    ),
  },
];

const LOOP = String.raw`
   01 OBSERVE  ─────────────>  02 INVESTIGATE
   overview, log               sessions, answers
        ^                            │
        │                            v
   04 DEVELOP  <─────────────  03 REFLECT
   metrics, runs               review, memory
`;

const PATTERNS = [
  {
    name: "Coordinate grid",
    art: Array.from({ length: 5 }, () => "+ · · · + · · · + · · · +").join("\n"),
  },
  { name: "Trace", art: "▁▁▂▃▃▅▆▅▃▂▂▃▅▇█▇▅▃▂▁" },
  { name: "Lineage", art: "◆ v1 ──> ◆ v2 ──> ◆ v3\n0.60     0.45     0.52" },
  {
    name: "Review",
    art: "↺ R-019\n├─ ● C-041  [ ACCEPTED ]\n├─ ◆ H-012  [ PENDING ]\n└─ ? Q-009  [ REJECTED ]",
  },
];

export default function IdentityPage() {
  const illustrative = drawNetwork(
    ["C-001", "C-002", "H-003", "Q-004", "C-005", "H-006", "C-007"].map((ref, i) => ({
      ref,
      weight: 7 - i,
    })),
    [
      { source: "C-001", target: "H-003" },
      { source: "C-002", target: "C-005" },
      { source: "H-003", target: "Q-004" },
      { source: "H-006", target: "C-007" },
    ],
    { cols: 60, rows: 17, core: "[ ∴ ]" },
  );

  return (
    <div className="space-y-20">
      <PageHeader
        code="System :: Identity"
        title="AID-Lab identity"
        lede="The brand is the product's honesty made visible. Every mark, color and glyph either names a real state or is labelled as illustration. This page is the reference; docs/brand.md has the reasoning."
      />

      <section className="space-y-6">
        <SectionLabel index="01">Positioning</SectionLabel>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <p className="text-2xl leading-snug font-semibold tracking-[-0.02em] text-ink md:text-3xl">
            An experiment in intelligence, memory, and discovery.
          </p>
          <div className="space-y-3 text-sm leading-relaxed text-muted">
            <p>
              AID-Lab is a laboratory, not an assistant. A person and an agent investigate
              questions; the agent proposes what to keep; the person decides. The product is the
              record of that process.
            </p>
            <p>
              It is not a claim of consciousness, and memory here is not training. The identity has
              to make that legible at a glance: what is said, what is remembered, what is proposed,
              what is accepted.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-6">
        <SectionLabel index="02" aside="Three explorations">
          Creative territories
        </SectionLabel>
        <ul className="grid gap-px border border-line bg-line lg:grid-cols-3">
          {TERRITORIES.map((t) => (
            <li key={t.key} className="flex flex-col bg-card">
              <div className="border-b border-line p-5">
                <p className="font-mono text-[0.66rem] tracking-[0.12em] text-muted uppercase">
                  Territory {t.key}
                </p>
                <h3 className="mt-1 text-lg font-semibold tracking-tight text-ink">{t.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t.idea}</p>
              </div>
              <div className="min-h-[13rem] border-b border-line bg-paper p-5">{t.specimen}</div>
              <dl className="space-y-2 p-5 text-sm leading-relaxed">
                <div>
                  <dt className="label text-live">Keep</dt>
                  <dd className="text-ink-2">{t.keep}</dd>
                </div>
                <div>
                  <dt className="label text-alert">Risk</dt>
                  <dd className="text-muted">{t.risk}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
        <div className="grid gap-6 border-l-2 border-signal bg-card p-6 lg:grid-cols-[14rem_1fr]">
          <div>
            <p className="label text-signal-ink">Direction</p>
            <p className="mt-1 text-xl font-semibold tracking-tight text-ink">
              B + C, with A’s discipline
            </p>
          </div>
          <div className="space-y-2 text-sm leading-relaxed text-ink-2">
            <p>
              <strong className="font-medium">The observatory (B)</strong> gives the product its
              job: show the state of an experiment truthfully, with readouts that come from data.{" "}
              <strong className="font-medium">The laboratory (C)</strong> gives it its subject: a
              process with drafts, versions and a person’s hand in it. Neither works alone; an
              instrument without a bench has nothing to measure, and a bench without instruments
              can’t say whether anything changed.
            </p>
            <p>
              <strong className="font-medium">The institution (A)</strong> contributes method rather
              than mood: numbered sections, figure captions, citations as codes. It keeps B from
              turning into sci-fi and C from turning into a sketchbook.
            </p>
            <p>
              In practice: a light paper ground, one accent, a grid you can feel, ASCII as the
              native drawing language, serif only for the human voice.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-6">
        <SectionLabel index="03">The mark</SectionLabel>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <div className="relative grid aspect-square max-w-sm place-items-center border border-line bg-card">
              <svg viewBox="0 0 24 24" className="absolute inset-8 text-line-2" aria-hidden>
                {Array.from({ length: 25 }, (_, i) => (
                  <g key={i}>
                    <line x1={i} y1={0} x2={i} y2={24} stroke="currentColor" strokeWidth={0.04} />
                    <line x1={0} y1={i} x2={24} y2={i} stroke="currentColor" strokeWidth={0.04} />
                  </g>
                ))}
              </svg>
              <Mark size={240} className="relative text-ink" />
            </div>
            <p className="font-mono text-[0.66rem] text-muted">
              Fig. 3 — Construction on a 24-unit grid. 2u strokes, 4u bracket arms, 3.5u points.
            </p>
          </div>
          <div className="space-y-6 text-sm leading-relaxed text-ink-2">
            <p>
              <strong className="font-medium">[∴]</strong> is the symbol <em>therefore</em>, held in
              brackets. Brackets are machine syntax: a record, an array, an annotation. ∴ is the
              oldest notation for a conclusion drawn from premises. Three points are the smallest
              network that isn’t a line.
            </p>
            <p>
              The top point, the conclusion, is the accent. The two premises it rests on are ink.
              Its counterpart ∵ (<em>because</em>) marks provenance throughout the product.
            </p>
            <p className="text-muted">
              No robots, brains, neural nets, circuit traces or infinity loops: they claim things
              this lab doesn’t.
            </p>
            <div className="flex flex-wrap items-end gap-6 border-t border-line pt-6">
              {[16, 24, 40, 64].map((s) => (
                <figure key={s} className="space-y-2 text-center">
                  <Mark size={s} />
                  <figcaption className="font-mono text-[0.6rem] text-faint">{s}px</figcaption>
                </figure>
              ))}
              <figure className="space-y-2 text-center">
                <span className="inline-grid bg-ink p-2 text-paper">
                  <Mark size={40} mono />
                </span>
                <figcaption className="font-mono text-[0.6rem] text-faint">mono, on ink</figcaption>
              </figure>
            </div>
            <div className="border-t border-line pt-6">
              <Wordmark />
              <p className="mt-2 text-xs text-muted">
                The wordmark sets AID and LAB in Geist, tracked wide, joined by a measured accent
                dash.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-6">
        <SectionLabel index="04">Typography: three voices</SectionLabel>
        <ul className="grid gap-px border border-line bg-line lg:grid-cols-3">
          <li className="bg-card p-6">
            <p className="label">Instrument Serif · the human</p>
            <p className="mt-4 font-display text-4xl leading-tight text-ink">
              Is continuity a prerequisite for identity?
            </p>
            <p className="mt-4 text-sm text-muted">
              Researcher messages and founding questions. Nothing else is set in serif, so a
              person’s words are never mistaken for the model’s.
            </p>
          </li>
          <li className="bg-card p-6">
            <p className="label">Geist Sans · the agent & interface</p>
            <p className="mt-4 text-3xl leading-tight font-semibold tracking-[-0.02em] text-ink">
              Continuity may be necessary but not sufficient.
            </p>
            <p className="mt-4 text-sm text-muted">
              The agent’s answers, headings and controls. Distinctive at display sizes, neutral at
              14px.
            </p>
          </li>
          <li className="bg-card p-6">
            <p className="label">Geist Mono · the system</p>
            <p className="mt-4 font-mono text-xl leading-snug text-ink">
              H-007 v2 0.45 [ PENDING ]
            </p>
            <p className="mt-4 text-sm text-muted">
              Codes, timestamps, metrics, states, labels. If it was computed or logged, it’s mono.
            </p>
          </li>
        </ul>
      </section>

      <section className="space-y-6">
        <SectionLabel index="05">Color</SectionLabel>
        <ul className="grid gap-px border border-line bg-line sm:grid-cols-3 xl:grid-cols-9">
          {COLORS.map((c) => (
            <li key={c.token} className="bg-card">
              <div
                className="h-20 border-b border-line"
                style={{ background: `var(--color-${c.token})` }}
              />
              <div className="p-3">
                <p className="text-sm font-medium text-ink">{c.name}</p>
                <p className="font-mono text-[0.66rem] text-muted">{c.hex}</p>
                <p className="mt-1.5 text-xs leading-snug text-muted">{c.role}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="max-w-3xl text-sm text-muted">
          Live, warn and alert are reserved for system state and always appear with a word. Muted is
          darkened from the brief’s #858B93 so body text passes WCAG AA; #858B93 remains as faint.
        </p>
      </section>

      <section className="space-y-6">
        <SectionLabel index="06">ASCII grammar</SectionLabel>
        <div className="grid gap-10 lg:grid-cols-2">
          <dl className="divide-y divide-line border-y border-line">
            {GRAMMAR.map(([glyph, meaning]) => (
              <div key={glyph} className="grid grid-cols-[6rem_1fr] items-baseline gap-4 py-2">
                <dt className="font-mono text-base text-ink">{glyph}</dt>
                <dd className="text-sm text-muted">{meaning}</dd>
              </div>
            ))}
          </dl>
          <div className="space-y-6">
            <div>
              <p className="label">Status tokens</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <Token tone="live">Active</Token>
                <Token tone="warn">Pending</Token>
                <Token tone="live">Accepted</Token>
                <Token tone="alert">Rejected</Token>
                <Token>Deferred</Token>
                <Token>Superseded</Token>
                <Token>Archived</Token>
                <Token tone="warn">Simulated</Token>
              </div>
            </div>
            <div>
              <p className="label">Record codes</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  "C-014",
                  "H-007",
                  "Q-003",
                  "X-002",
                  "K-011",
                  "P-001",
                  "A-004",
                  "R-019",
                  "S-004",
                ].map((c) => (
                  <RefTag key={c} code={c} />
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">
                Concept, hypothesis, question, contradiction, artifact, procedure, self-model,
                reflection, session.
              </p>
            </div>
            <div>
              <p className="label">The research loop</p>
              <pre
                className="ascii mt-3 overflow-x-auto text-[0.72rem] text-ink-2"
                aria-label="The research loop: observe, investigate, reflect, develop, and back to observe."
              >
                {LOOP}
              </pre>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-6">
        <SectionLabel index="07" aside={<Token tone="warn">Illustrative</Token>}>
          Graphic library
        </SectionLabel>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <figure className="border border-line bg-card p-4">
            <pre
              className="ascii overflow-x-auto text-[0.62rem] text-ink-2 sm:text-[0.7rem]"
              aria-label="Illustrative knowledge network drawn in ASCII."
            >
              {illustrative}
            </pre>
            <figcaption className="label mt-3 text-faint">
              Fig. 4 — Node system, illustrative data. On the Overview the same renderer draws the
              real accepted records.
            </figcaption>
          </figure>
          <ul className="grid gap-4 sm:grid-cols-2">
            {PATTERNS.map((p) => (
              <li key={p.name} className="border border-line bg-card p-4">
                <p className="label">{p.name}</p>
                <pre className="ascii mt-3 overflow-x-auto text-[0.7rem] text-ink-2">{p.art}</pre>
              </li>
            ))}
          </ul>
        </div>
        <p className="max-w-3xl text-sm text-muted">
          Rule: an ASCII figure either draws stored data and says so in its caption, or carries an
          Illustrative label. Nothing in the product animates to suggest activity that isn’t
          happening.
        </p>
      </section>

      <section className="space-y-6">
        <SectionLabel index="08">Motion and voice</SectionLabel>
        <div className="grid gap-8 text-sm leading-relaxed text-ink-2 lg:grid-cols-2">
          <ul className="space-y-2">
            <li>
              <span className="font-mono text-signal-ink">01</span> Motion answers an event: a
              record saved, a reflection arriving, a stage advancing. No ambient loops.
            </li>
            <li>
              <span className="font-mono text-signal-ink">02</span> Fast and plain: 150–250ms,
              springs without bounce, opacity and position only.
            </li>
            <li>
              <span className="font-mono text-signal-ink">03</span> Reduced motion is respected
              everywhere, through{" "}
              <code className="font-mono text-xs">MotionConfig reducedMotion=&quot;user&quot;</code>
              .
            </li>
          </ul>
          <ul className="space-y-2">
            <li>
              <span className="font-mono text-signal-ink">01</span> Say what is true now. “Pending
              review”, not “learning…”.
            </li>
            <li>
              <span className="font-mono text-signal-ink">02</span> Name the limits. “Memory is
              records, not training.”
            </li>
            <li>
              <span className="font-mono text-signal-ink">03</span> Short, specific, no hype. A
              number always comes with its formula.
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
