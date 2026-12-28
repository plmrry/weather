"use client";
import Link from "next/dist/client/link";
import { useSelectedLayoutSegments } from "next/navigation";

const exclude = {
  radials: true,
};

const labels = {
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
      <ul className="rule-dashed flex flex-wrap justify-center gap-x-4 rule rule-color-white rule-inset-1.5 rule-opacity-50 rule-style-dotted">
        {breadcrumbs.map((breadcrumb, index) => (
          <li key={index}>
            {breadcrumb.current ? (
              <span className="block py-2 wrap-anywhere">
                {breadcrumb.label}
              </span>
            ) : (
              <Link
                aria-current={breadcrumb.current}
                className="text-muted-primary block py-2 font-light underline decoration-dotted opacity-50 aria-current:font-bold"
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
