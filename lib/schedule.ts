import { DateTime } from "luxon";

export function safeTimezone(tz: string | null | undefined): string {
  const fallback = "Asia/Kolkata";
  if (!tz) return fallback;
  try {
    return DateTime.local().setZone(tz).isValid ? tz : fallback;
  } catch {
    return fallback;
  }
}

export const DELIVERY_DAYS = ["daily", "weekdays"] as const;
export type DeliveryDays = (typeof DELIVERY_DAYS)[number];

export function safeDeliveryDays(value: string | null | undefined): DeliveryDays {
  return (DELIVERY_DAYS as readonly string[]).includes(value ?? "") ? (value as DeliveryDays) : "daily";
}

// Luxon weekdays: 1 = Monday ... 7 = Sunday, in the reader's own zone.
function deliversOn(weekday: number, days: DeliveryDays): boolean {
  return days === "daily" || weekday <= 5;
}

// Next occurrence (today if the time hasn't passed yet in that zone, else a later day)
// of `hour:minute` local time in `timezone` on a day `days` allows, expressed as a UTC
// Date for Postgres. The dispatcher rolls each slot forward with this, so an off day
// is never scheduled at all.
export function computeNextRunAt(
  hour: number,
  minute: number,
  timezone: string,
  from: Date = new Date(),
  days: DeliveryDays = "daily",
): Date {
  const zone = safeTimezone(timezone);
  const nowLocal = DateTime.fromJSDate(from, { zone });
  const today = nowLocal.startOf("day");
  // Built from the calendar date each time (not by adding days to a DST-shifted
  // instant), so a nonexistent wall time is normalised the same way on every day.
  for (let offset = 0; offset <= 7; offset++) {
    const day = today.plus({ days: offset });
    const candidate = day.set({ hour, minute, second: 0, millisecond: 0 });
    if (candidate > nowLocal && deliversOn(day.weekday, days)) return candidate.toUTC().toJSDate();
  }
  // Unreachable: any week holds a delivery day.
  throw new Error(`No delivery day found for ${days}`);
}
