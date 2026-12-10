# Brand system

The live reference is `/identity`. This file holds the reasoning.

## Principle

The identity is the product's honesty made visible. A glyph, color or animation either represents a real state or is labelled illustrative (PRD guardrail).

## Territories

- **A · Research Institution.** Journals, numbered figures, footnotes. Keep: discipline and citation. Risk: static, academic.
- **B · Computational Observatory.** Readouts, telemetry, plotted traces. Keep: truthful state. Risk: sci-fi dashboard.
- **C · Experimental Laboratory.** Notebooks, specimens, annotation, versions. Keep: visible process and the human hand. Risk: precious.

**Direction: B + C with A's discipline.** The observatory gives the product its job (show an experiment's state truthfully). The laboratory gives it its subject (a process with drafts and a person in it). The institution supplies method: numbered sections, captions, codes as citations.

## Mark: `[∴]`

∴ ("therefore") in brackets. Brackets are machine syntax: a record or an annotation. ∴ is a conclusion drawn from premises; three points are the smallest network that isn't a line. The top point (conclusion) is the accent and the two premises are ink. ∵ ("because") marks provenance throughout. The mark is drawn on a 24-unit grid with 2u strokes and 4u arms. Files: `src/components/brand/Mark.tsx`, `src/app/icon.svg`.

Excluded: robots, brains, neural nets, circuits, infinity loops.

## Type: three voices

| Face             | Voice                   | Used for                                              |
| ---------------- | ----------------------- | ----------------------------------------------------- |
| Instrument Serif | the human               | researcher messages, founding questions, the composer |
| Geist Sans       | the agent and interface | answers, headings, controls                           |
| Geist Mono       | the system              | codes, timestamps, metrics, states, labels            |

Serif appears nowhere else, so a person's words are never mistaken for the model's.

## Color

These are tokens in `src/app/globals.css`.

- **Neutrals:** paper `#F7F7F4`, ink `#17191C`, line `#E4E5E0`.
- **Muted text:** darkened to `#5F656D` so body text passes AA (5.5:1). The brief's `#858B93` is kept as `faint` for rules and large labels (3.3:1).
- **Accent:** signal `#315EF5` (4.8:1 on paper), with `#2149D6` used for small accent text.
- **State colors:** live, warn and alert are reserved for system state and always paired with a word.

## ASCII grammar

| Mark       | Meaning                  |
| ---------- | ------------------------ |
| `>`        | human input              |
| `::`       | system output or section |
| `//`       | breadcrumb path          |
| `∴`        | therefore / accepted     |
| `∵`        | because / provenance     |
| `↺`        | reflection               |
| `→`        | becomes                  |
| `+` / `-`  | added / removed          |
| `01 / 04`  | stage in the loop        |
| `[ WORD ]` | state                    |

Stages (navigation): 01 Observe, 02 Investigate, 03 Reflect, 04 Develop.

## Motion

Motion responds to events (record saved, reflection arriving, stage advancing), never ambient loops. Keep it to 150–250ms, opacity and position only. `MotionConfig reducedMotion="user"`.

## Voice

Say what is true now ("Pending review", not "Learning…"), name the limits, and give every number its formula.
