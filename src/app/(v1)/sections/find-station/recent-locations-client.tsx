"use client";
import { Button } from "@base-ui/react/button";
import { Menu } from "@base-ui/react/menu";
import { ChevronDown } from "lucide-react";
import React from "react";
import { findStation } from "./actions";

const STORAGE_KEY = "recentLocations";

type RecentLocation = {
  lastUsedAt: string;
  name: string;
};

export function getRecentLocations(): RecentLocation[] {
  try {
    const storedSearches: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "[]",
    );

    if (!Array.isArray(storedSearches)) return [];

    return storedSearches
      .flatMap((search, index): RecentLocation[] => {
        if (typeof search === "string") {
          return [{ lastUsedAt: new Date(index).toISOString(), name: search }];
        }

        if (
          typeof search === "object" &&
          search !== null &&
          "name" in search &&
          typeof search.name === "string" &&
          "lastUsedAt" in search &&
          typeof search.lastUsedAt === "string"
        ) {
          return [{ lastUsedAt: search.lastUsedAt, name: search.name }];
        }

        return [];
      })
      .sort((a, b) => Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt));
  } catch {
    return [];
  }
}

function SaveSearch({
  name,
  onSave,
}: {
  name: null | string;
  onSave: (searches: RecentLocation[]) => void;
}): null {
  React.useEffect(() => {
    if (!name) return;

    const searches = getRecentLocations();
    const nextSearches = [
      { lastUsedAt: new Date().toISOString(), name },
      ...searches.filter((search) => search.name !== name),
    ];

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSearches));
      onSave(nextSearches);
    } catch {
      // Ignore unavailable storage.
    }
  }, [name, onSave]);

  return null;
}

export function RecentLocationsClient({
  name,
}: {
  name: null | string;
}): React.JSX.Element {
  const [recentLocations, setRecentLocations] = React.useState<
    RecentLocation[]
  >([]);
  const [isPending, startTransition] = React.useTransition();

  React.useEffect(() => {
    setRecentLocations(getRecentLocations());
  }, []);

  function selectRecentLocation(name: string): void {
    const formData = new FormData();
    formData.set("query", name);

    startTransition(() => findStation(formData));
  }

  function removeRecentLocation(name: string): void {
    setRecentLocations((searches) => {
      const nextSearches = searches.filter((search) => search.name !== name);

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSearches));
      } catch {
        // Ignore unavailable storage.
      }

      return nextSearches;
    });
  }

  return (
    <>
      <Menu.Root>
        <Menu.Trigger
          render={
            <Button
              className="text-primary-foreground focus-visible:ring-ring/50 inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-base font-medium whitespace-nowrap transition-colors outline-none hover:bg-primary/90 focus-visible:ring-2 enabled:cursor-pointer disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0"
              disabled={recentLocations.length === 0 || isPending}
            />
          }
        >
          Recent Locations
          <ChevronDown aria-hidden="true" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner
            align="start"
            className="z-50 outline-none"
            side="bottom"
            sideOffset={4}
          >
            <Menu.Popup className="bg-popover text-popover-foreground max-h-(--available-height) w-(--anchor-width) min-w-32 origin-(--transform-origin) overflow-y-auto rounded-lg border border-border p-1 shadow-md outline-none">
              {[...recentLocations]
                .sort(
                  (a, b) => Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt),
                )
                .map((location) => (
                  <Menu.Item
                    className="focus:bg-muted relative flex min-h-12 cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-sm outline-none select-none focus:text-foreground focus:**:text-foreground data-disabled:pointer-events-none data-disabled:opacity-50"
                    key={location.name}
                    label={location.name}
                    onClick={() => selectRecentLocation(location.name)}
                  >
                    {location.name}
                    <button
                      aria-label={`Remove ${location.name} from recent searches`}
                      className="text-muted-foreground hover:bg-muted ms-auto cursor-pointer rounded px-2 py-1 text-sm hover:text-foreground"
                      onClick={(event) => {
                        event.stopPropagation();
                        removeRecentLocation(location.name);
                      }}
                      type="button"
                    >
                      Delete
                    </button>
                  </Menu.Item>
                ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <SaveSearch name={name} onSave={setRecentLocations} />
    </>
  );
}
