// 20 x 20, lines of 1.6. Drawn for this project: add a shape here rather than an icon package.
const shapes = {
  home: "M3 9.2 10 3.5l7 5.7M5 8v8.5h10V8M8.2 16.5v-4.3h3.6v4.3",
  ticket: "M3 6h14v2.6a1.6 1.6 0 0 0 0 2.8V14H3v-2.6a1.6 1.6 0 0 0 0-2.8zM11.5 6v1.4m0 1.9v1.4m0 1.9V14",
  board: "M3 4h3.8v12H3zM8.1 4h3.8v7.5H8.1zM13.2 4H17v9.5h-3.8z",
  plus: "M10 4v12M4 10h12",
  stats: "M3 16.5h14M5 13.5V9m3.4 4.5V5m3.3 8.5V8m3.3 5.5v-3",
  help: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14M7.9 8.1a2.1 2.1 0 1 1 3 1.9c-.6.3-.9.7-.9 1.3M10 13.6v.1",
  building: "M4 17V4.5L11 3v14M11 7.5l5 1.2V17M2.5 17h15M6.5 7h2m-2 3h2m-2 3h2m5-2v0m0 3v0",
  users: "M7.5 9.5a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6M2.5 16.2c.3-2.7 2.2-4.2 5-4.2s4.7 1.5 5 4.2M12.8 4.3a2.6 2.6 0 0 1 0 4.9M14.3 12.2c1.8.5 2.9 1.8 3.2 4",
  user: "M10 9.8a3.1 3.1 0 1 0 0-6.2 3.1 3.1 0 0 0 0 6.2M4 16.8c.3-3 2.7-4.6 6-4.6s5.7 1.6 6 4.6",
  reply: "M8 5 3.5 9.2 8 13.4M3.8 9.2h7.4c3 0 5 1.8 5.3 5.3",
  megaphone: "M3.5 8.3v3.4h2.6L14 15.5v-11L6.1 8.3zM6.4 12l1 4h2M16.4 8.3v3.4",
  book: "M10 5.6C8.4 4.5 6.2 4 3 4v11.5c3.2 0 5.4.5 7 1.6 1.6-1.1 3.8-1.6 7-1.6V4c-3.2 0-5.4.5-7 1.6m0 0v11.5",
  clock: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14M10 6v4.2l2.8 1.7",
  audit: "M5 3h7l3 3v11H5zM12 3v3h3M7.6 9.5h4.8m-4.8 2.6h4.8m-4.8 2.6h2.6",
  search: "M9 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11m4-1.5 4 4",
  bell: "M5 13.5V9a5 5 0 0 1 10 0v4.5l1.3 1.2H3.7zM8.3 16.8c.4.5 1 .7 1.7.7s1.3-.2 1.7-.7",
  menu: "M3.5 6h13M3.5 10h13M3.5 14h13",
  close: "m5 5 10 10M15 5 5 15",
  down: "m5.5 8 4.5 4.5L14.5 8",
  next: "m8 5.5 4.5 4.5L8 14.5",
  back: "M12 5.5 7.5 10l4.5 4.5",
  check: "m4.5 10.6 3.6 3.6 7.4-8",
  alert: "M10 3.5 17.5 16h-15zM10 8.3v3.4m0 2v.1",
  info: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14M10 9.3v4M10 6.7v.1",
  outage: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14M7.5 7.5l5 5m0-5-5 5",
  lock: "M4.5 9h11v7.5h-11zM7 9V6.5a3 3 0 0 1 6 0V9M10 12v1.6",
  clip: "m15.8 9.5-5.6 5.6a3.4 3.4 0 0 1-4.8-4.8l5.9-5.9a2.3 2.3 0 0 1 3.2 3.2l-5.8 5.9a1.1 1.1 0 0 1-1.6-1.6l5.2-5.2",
  download: "M10 3.5v8.8m-3.7-3.4 3.7 3.6 3.7-3.6M3.5 14v2.5h13V14",
  sort: "M6.5 4v12m-3-3 3 3 3-3M13.5 16V4m-3 3 3-3 3 3",
  edit: "m4 13.5-.6 3.1 3.1-.6L16 6.5 13.5 4zM11.8 5.7l2.5 2.5",
  trash: "M4 5.8h12M8 5.6V3.7h4v1.9M5.5 5.8l.7 10.7h7.6l.7-10.7M8.5 9v4.5m3-4.5v4.5",
  sun: "M10 13.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4M10 2.5v1.6m0 11.8v1.6M2.5 10h1.6m11.8 0h1.6M4.7 4.7l1.1 1.1m8.4 8.4 1.1 1.1m0-10.6-1.1 1.1m-8.4 8.4-1.1 1.1",
  moon: "M16.5 11.7A6.8 6.8 0 0 1 8.3 3.5a6.8 6.8 0 1 0 8.2 8.2",
  screen: "M3 4.5h14v9H3zM7 16.5h6m-3-3v3",
  signOut: "M8 3.5H4v13h4M8.5 10H17m-3.5-3.5L17 10l-3.5 3.5",
  star: "m10 3.2 2.1 4.4 4.8.6-3.5 3.3.9 4.8L10 14l-4.3 2.3.9-4.8L3.1 8.2l4.8-.6z",
  eye: "M2.5 10S5 5 10 5s7.5 5 7.5 5-2.5 5-7.5 5-7.5-5-7.5-5M10 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4",
  sidebar: "M3 4h14v12H3zM7.8 4v12",
  more: "M4.8 10v.1M10 10v.1m5.2-.1v.1",
  calendar: "M3.5 5h13v11.5h-13zM3.5 8.5h13M7 3v3.4M13 3v3.4",
  refresh: "M16 10a6 6 0 1 1-1.8-4.3L16 7.5m0-4v4h-4",
  services: "M3.5 3.5h5v5h-5zM11.5 3.5h5v5h-5zM3.5 11.5h5v5h-5zM11.5 11.5h5v5h-5z",
  wifi: "M2.8 8a10.4 10.4 0 0 1 14.4 0M5.4 10.8a6.6 6.6 0 0 1 9.2 0M8 13.5a2.9 2.9 0 0 1 4 0M10 16v.1",
  learning: "m10 4 8 3.6-8 3.6-8-3.6zM5.3 9.3v4.2c1.3 1.1 2.8 1.6 4.7 1.6s3.4-.5 4.7-1.6V9.3M18 7.6v4.6",
  folder: "M3 4.5h5l1.6 2H17v9H3zM6.5 10h7m-7 2.7H11",
  checklist: "M4.5 3h11v14h-11zM7 7l1 1 1.7-2M12.3 7.2h.6M7 12.2l1 1 1.7-2M12.3 12.4h.6",
  video: "M3 5.5h9.5v9H3zM12.5 9 17 6.3v7.4L12.5 11",
  window: "M3 4h14v12H3zM3 7.3h14M8.2 9.8l-1.8 1.8 1.8 1.8m3.6-3.6 1.8 1.8-1.8 1.8",
  globe: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14M3 10h14M10 3c2.1 2 3 4.4 3 7s-.9 5-3 7c-2.1-2-3-4.4-3-7s.9-5 3-7",
  printer: "M6 7V3.5h8V7M6 14H3.5V7h13v7H14M6 11.5h8v5H6zM13.8 9.2v.1",
  assistant: "M3.5 4h13v9.5H9.3L6 16.5v-3H3.5zM7 8.8v.1m3-.1v.1m3-.1v.1",
  copy: "M7.5 7.5h9v9h-9zM12.5 7.5v-4h-9v9h4",
  send: "M3.5 4 17 10 3.5 16l1.8-6zM5.3 10H11",
} as const;

export type IconName = keyof typeof shapes;

// These point along the line of text, so they turn round in Arabic
const directed: ReadonlySet<IconName> = new Set(["next", "back", "reply", "signOut", "send", "sidebar", "megaphone"]);

/** Decoration next to words. An icon alone needs a name: use IconButton. */
export function Icon({ name, className = "size-4.5" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`shrink-0 ${directed.has(name) ? "rtl:-scale-x-100" : ""} ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "more" ? 2.4 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={shapes[name]} />
    </svg>
  );
}
