"use client";

import { useEffect, useState } from "react";

const FALLBACK = "Asia/Kolkata";
const select =
  "h-11 w-full min-w-0 rounded-[14px] border border-input bg-night/60 px-4 text-base text-star outline-none transition-colors focus-visible:border-aurora focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

// Some browsers report old names for the same zone.
const canonical = (zone: string) => (zone === "Asia/Calcutta" ? FALLBACK : zone);

export function TimezoneField({ id = "timezone", initial }: { id?: string; initial?: string }) {
  const [value, setValue] = useState(initial ?? FALLBACK);
  const [zones, setZones] = useState<string[]>([]);

  useEffect(() => {
    // Mount-time on purpose: the server can't know the visitor's timezone, so the
    // default renders first and is corrected once client-side Intl is available.
    const browser = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!initial && browser) setValue(canonical(browser));
    setZones(Intl.supportedValuesOf("timeZone").map(canonical));
  }, [initial]);

  const options = [...new Set([value, ...zones])];

  return (
    <select id={id} name="timezone" value={value} onChange={(e) => setValue(e.target.value)} required className={select}>
      {options.map((zone) => (
        <option key={zone} value={zone}>
          {zone.replaceAll("_", " ")}
        </option>
      ))}
    </select>
  );
}
