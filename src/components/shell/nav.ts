export interface NavItem {
  href: string;
  label: string;
  /** One line on what the screen is for, shown in the sidebar's title text. */
  purpose: string;
}

export interface Stage {
  index: string;
  name: string;
  items: NavItem[];
}

/** The four stages of the research loop are the navigation (docs/brand.md). */
export const STAGES: Stage[] = [
  {
    index: "01",
    name: "Observe",
    items: [
      { href: "/", label: "Overview", purpose: "State of the lab, as an instrument panel." },
      {
        href: "/log",
        label: "Research Log",
        purpose: "Every event, reflection and decision, in order.",
      },
    ],
  },
  {
    index: "02",
    name: "Investigate",
    items: [{ href: "/research", label: "Research", purpose: "Run sessions with the agent." }],
  },
  {
    index: "03",
    name: "Reflect",
    items: [
      {
        href: "/memory",
        label: "Memory & Reflection",
        purpose: "Review proposals; inspect memory by type.",
      },
      {
        href: "/knowledge",
        label: "Knowledge",
        purpose: "Concepts, hypotheses and how they connect.",
      },
    ],
  },
  {
    index: "04",
    name: "Develop",
    items: [
      {
        href: "/observatory",
        label: "Observatory",
        purpose: "Defined metrics and evaluation runs.",
      },
    ],
  },
];

export const SYSTEM_ITEMS: NavItem[] = [
  { href: "/identity", label: "Identity", purpose: "The brand system and its reasoning." },
];

export function locate(path: string): { stage: Stage | null; item: NavItem | null } {
  for (const stage of STAGES) {
    for (const item of stage.items) {
      const hit =
        item.href === "/" ? path === "/" : path === item.href || path.startsWith(`${item.href}/`);
      if (hit) return { stage, item };
    }
  }
  const sys = SYSTEM_ITEMS.find((i) => path.startsWith(i.href)) ?? null;
  return { stage: null, item: sys };
}
