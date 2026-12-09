"use client";
import Link from "next/dist/client/link";
import { useSelectedLayoutSegments } from "next/navigation";

const exclude = {
  radials: true,
};

const labels = {
  station: "All Stations",
  stations: "All Stations",
};

export function Breadcrumbs() {
  const segments = useSelectedLayoutSegments();
  const breadcrumbs = segments
    .reduce<{ current?: boolean; href: string; label: string }[]>(
      (prev, segment, index) => {
        const prevHref = prev?.at(index - 1)?.href ?? "/v2";
        const href = [prevHref, segment].join("/");
        const current = index === segments.length - 1;
        return [
          ...prev,
          {
            current,
            href: href,
            label: labels[segment] || segment,
          },
        ];
      },
      [],
    )
    .filter((breadcrumb) => exclude[breadcrumb.label] !== true);
  return (
    <nav aria-label="Breadcrumb">
      <ul className="flex gap-x-4 rule-red [rule-color:red] [rule-style:dashed] [rule-visibility-items:between] [rule-width:thin]">
        {breadcrumbs.map((breadcrumb, index) => (
          <li key={index}>
            {breadcrumb.current ? (
              <span>{breadcrumb.label}</span>
            ) : (
              <Link
                aria-current={breadcrumb.current}
                className="font-light text-muted-primary underline decoration-dotted opacity-50 aria-current:font-bold"
                href={breadcrumb.href}
              >
                {breadcrumb.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
