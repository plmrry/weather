import { LoaderCircleIcon } from "lucide-react";

/** `empty` has nothing to look at yet; `partial` fills in what's on screen. */
export type LoadingState = "done" | "empty" | "partial";

/**
 * A spinner over a radar view: large in the middle while the view is empty,
 * small in the corner once there is a picture to keep clear. Leave it mounted
 * when done, so that screen readers notice the next load.
 */
export function LoadingIndicator(props: {
  label?: string;
  state: LoadingState;
}) {
  const { label = "Loading radar data…", state } = props;
  return (
    <div className="pointer-events-none absolute inset-0" role="status">
      {state !== "done" && <span className="sr-only">{label}</span>}
      {state === "empty" && (
        <div
          aria-hidden
          className="grid size-full place-content-center justify-items-center gap-3 text-sm"
        >
          <Spinner className="size-12" />
          <span className="rounded-full bg-black/70 px-2">{label}</span>
        </div>
      )}
      {state === "partial" && (
        <div
          aria-hidden
          className="absolute inset-e-2 inset-bs-2 flex items-center gap-2 rounded-full bg-black/70 py-1.5 ps-2 pe-3 text-xs"
        >
          <Spinner className="size-5" />
          Loading…
        </div>
      )}
    </div>
  );
}
export type LoadingIndicator = typeof LoadingIndicator;

function Spinner(props: { className: string }) {
  return (
    <LoaderCircleIcon
      className={`animate-spin motion-reduce:animate-pulse ${props.className}`}
    />
  );
}
