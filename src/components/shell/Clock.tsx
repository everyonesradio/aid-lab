"use client";

import { useEffect, useState } from "react";

import { pad } from "@/components/ui/format";

/** UTC clock for the status bar. Renders nothing until mounted. */
export function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  if (!now) return <span className="tabular">--:--:-- UTC</span>;
  return (
    <span className="tabular">
      {pad(now.getUTCHours(), 2)}:{pad(now.getUTCMinutes(), 2)}:{pad(now.getUTCSeconds(), 2)} UTC
    </span>
  );
}
