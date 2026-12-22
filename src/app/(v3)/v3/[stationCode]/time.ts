const timeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});
const dayFormat = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
});
const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "short" });
const fullFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "short",
  timeStyle: "short",
});

/** A time in the reader's own time zone, with the date once it isn't today. */
export function formatTime(timestamp: number) {
  const now = Date.now();
  const time = timeFormat.format(timestamp);
  if (dateFormat.format(timestamp) === dateFormat.format(now)) return time;
  const isThisYear =
    new Date(timestamp).getFullYear() === new Date(now).getFullYear();
  return isThisYear
    ? `${dayFormat.format(timestamp)}, ${time}`
    : fullFormat.format(timestamp);
}
export type formatTime = typeof formatTime;
