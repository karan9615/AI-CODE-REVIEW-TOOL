export const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

const UNITS = [
  ["year", 31536000],
  ["month", 2592000],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];

/** "3 hours ago" for an ISO date. */
export function timeAgo(iso) {
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  if (Number.isNaN(seconds)) return "";
  const unit = UNITS.find(([, size]) => seconds >= size);
  if (!unit) return "just now";
  return `${plural(Math.floor(seconds / unit[1]), unit[0])} ago`;
}
