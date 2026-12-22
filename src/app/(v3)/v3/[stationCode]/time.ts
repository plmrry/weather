const timeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});
const dayFormat = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
});
const yearFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

/** A time in the reader's own time zone, with the date once it isn't today. */
export function formatTime(timestamp: number) {
  const now = Date.now();
  const time = timeFormat.format(timestamp);
  if (yearFormat.format(timestamp) === yearFormat.format(now)) return time;
  const isThisYear =
    new Date(timestamp).getFullYear() === new Date(now).getFullYear();
  // An old scan is known by its date; the hour doesn't fit beside it.
  return isThisYear
    ? `${dayFormat.format(timestamp)}, ${time}`
    : yearFormat.format(timestamp);
}
export type formatTime = typeof formatTime;
