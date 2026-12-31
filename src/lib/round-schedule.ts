export const MAX_ROUND_HOURS = 168;
export const NEPAL_TIME_ZONE = "Asia/Kathmandu";

export const roundTime = (value: string | null | undefined) => value
  ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: NEPAL_TIME_ZONE }).format(new Date(value))
  : "—";

export function nepalDateTimeInput(value: string) {
  // Future schedules use Nepal's UTC+05:45 offset.
  return new Date(new Date(value).getTime() + 345 * 60_000).toISOString().slice(0, 16);
}
