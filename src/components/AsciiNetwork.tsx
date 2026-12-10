"use client";

import { motion } from "motion/react";

/** An ASCII figure. A single scan line marks the moment it was drawn from the database. */
export function AsciiNetwork({ art, caption }: { art: string; caption: string }) {
  return (
    <figure className="relative">
      <div className="relative overflow-hidden">
        <pre
          className="ascii overflow-x-auto py-2 text-[0.62rem] text-ink-2 sm:text-[0.7rem]"
          aria-label={caption}
          role="img"
        >
          {art}
        </pre>
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 h-8 bg-gradient-to-b from-transparent via-signal/10 to-transparent"
          initial={{ top: "-15%" }}
          animate={{ top: "105%" }}
          // One pass when the figure is drawn: the plate is read, not animated for show.
          transition={{ duration: 2.4, ease: "linear" }}
        />
      </div>
      <figcaption className="label mt-3 text-faint">{caption}</figcaption>
    </figure>
  );
}
