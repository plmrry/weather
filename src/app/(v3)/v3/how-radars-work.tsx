"use client";
import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";

export function HowRadarsWork(props: { children: React.ReactNode }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className="h-10 cursor-pointer rounded-full border border-white/25 px-4 text-sm hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white">
        How radars work
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 bg-black/70 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed inset-0 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl flex-col overflow-hidden rounded-xl border border-white/25 bg-neutral-900 text-white transition-[scale,opacity] duration-150 outline-none data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0">
          <div className="flex shrink-0 items-center justify-between border-be border-white/15 py-2 ps-5 pe-2">
            <Dialog.Title className="text-lg font-medium">
              How radars work
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
            >
              <XIcon aria-hidden className="size-5" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain p-5">
            {props.children}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export type HowRadarsWork = typeof HowRadarsWork;
