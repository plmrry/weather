import Link from "next/link";

export function HomeLink() {
  return (
    <Link
      aria-label="Weather Café, all radars"
      className="-ms-1 grid size-12 place-items-center rounded-full text-4xl leading-none hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
      href="/v3"
    >
      ☕
    </Link>
  );
}
export type HomeLink = typeof HomeLink;
