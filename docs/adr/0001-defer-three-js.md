# ADR-0001: Knowledge graph in 2D SVG; defer Three.js

**Status:** accepted · 2026-12-10

**Context:** The brief allows R3F "only where it genuinely helps" and warns against it becoming a distraction. The knowledge explorer has to be readable, accessible and inspectable.

**Decision:** Lay out the graph with d3-force on the server and render SVG. Nodes are focusable buttons, and a list view mirrors the graph.

**Consequences:**

- Deterministic layout and no WebGL dependency.
- Works at 390px, and screen readers get the list.
- Revisit 3D only if a measured task, such as navigating more than 2,000 records, is better served by it.
