"use client";
import { Popover } from "@base-ui/react/popover";
import { InfoIcon } from "lucide-react";
import type { Explanation } from "./explanations";

/**
 * A small info button with a short explanation. Base UI turns its Tooltip off
 * on touch screens, so this is its Popover opened by hover, tap or keyboard.
 */
export function Explain(props: Explanation) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={`About: ${props.title}`}
        className="relative -my-1 inline-grid size-6 shrink-0 cursor-help place-items-center rounded-full align-middle text-white/50 before:absolute before:-inset-x-2 before:-inset-bs-2 before:inset-be-0 hover:text-white focus-visible:outline-2 focus-visible:outline-white data-popup-open:text-white"
        closeDelay={100}
        delay={150}
        openOnHover
      >
        <InfoIcon aria-hidden className="size-3.5" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          className="z-10"
          collisionPadding={12}
          side="top"
          sideOffset={6}
        >
          <Popover.Popup className="grid max-w-72 gap-1 rounded-lg border border-white/25 bg-neutral-900 p-3 text-sm text-white shadow-lg shadow-black transition-opacity duration-100 outline-none data-ending-style:opacity-0 data-starting-style:opacity-0">
            <Popover.Title className="font-medium">{props.title}</Popover.Title>
            <Popover.Description className="text-pretty text-white/75">
              {props.text}
            </Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
export type Explain = typeof Explain;
