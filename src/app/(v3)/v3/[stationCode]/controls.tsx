"use client";
import { Button } from "@base-ui/react/button";
import { Select } from "@base-ui/react/select";
import { Slider } from "@base-ui/react/slider";
import { CheckIcon, ChevronDownIcon, PauseIcon, PlayIcon } from "lucide-react";
import type { Explanation } from "#/app/(v3)/v3/explanations";
import { Explain } from "#/app/(v3)/v3/explain";

export function PlayButton(props: {
  onChange: (playing: boolean) => void;
  playing: boolean;
}) {
  const { onChange, playing } = props;
  return (
    <Button
      aria-label={playing ? "Pause" : "Play"}
      className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white text-black hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      onClick={() => onChange(!playing)}
    >
      {playing ? (
        <PauseIcon aria-hidden className="size-5" />
      ) : (
        <PlayIcon aria-hidden className="size-5" />
      )}
    </Button>
  );
}
export type PlayButton = typeof PlayButton;

/** A control under its label, with the explanation beside the label. */
function Field(props: {
  children: React.ReactNode;
  explanation: Explanation;
  label: React.ReactNode;
}) {
  return (
    <div className="grid gap-1 text-xs text-white/60">
      <div className="flex h-4 items-center whitespace-nowrap">
        {props.label}
        <Explain {...props.explanation} />
      </div>
      {props.children}
    </div>
  );
}

export function SelectField<Value extends number | string>(props: {
  className: string;
  explanation: Explanation;
  items: { label: string; value: Value }[];
  label: string;
  onChange: (value: NoInfer<Value>) => void;
  value: Value;
}) {
  return (
    <Select.Root
      items={props.items}
      onValueChange={(value) => {
        if (value !== null) props.onChange(value);
      }}
      value={props.value}
    >
      <Field
        explanation={props.explanation}
        label={
          <Select.Label className="cursor-default">{props.label}</Select.Label>
        }
      >
        <Select.Trigger
          className={`flex h-10 cursor-pointer items-center justify-between gap-2 rounded-md border border-white/25 bg-black ps-3 pe-2 text-base text-white tabular-nums select-none hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white data-popup-open:bg-white/10 ${props.className}`}
        >
          <Select.Value className="truncate" />
          <Select.Icon className="shrink-0">
            <ChevronDownIcon aria-hidden className="size-4" />
          </Select.Icon>
        </Select.Trigger>
      </Field>
      <Select.Portal>
        <Select.Positioner
          alignItemWithTrigger={false}
          className="z-10 outline-none"
          collisionPadding={12}
          sideOffset={4}
        >
          <Select.Popup className="min-w-(--anchor-width) rounded-lg border border-white/25 bg-neutral-900 text-white shadow-lg shadow-black transition-opacity duration-100 outline-none data-ending-style:opacity-0 data-starting-style:opacity-0">
            <Select.List className="max-h-(--available-height) overflow-y-auto overscroll-contain p-1">
              {props.items.map(({ label, value }) => (
                <Select.Item
                  className="flex h-10 cursor-pointer items-center justify-between gap-3 rounded-md ps-2 pe-1.5 text-base tabular-nums outline-none select-none data-highlighted:bg-white data-highlighted:text-black"
                  key={value}
                  value={value}
                >
                  <Select.ItemText>{label}</Select.ItemText>
                  <Select.ItemIndicator>
                    <CheckIcon aria-hidden className="size-4" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
export type SelectField = typeof SelectField;

type SliderProps = {
  max: number;
  min: number;
  onChange: (value: number) => void;
  step?: number;
  value: number;
};

export function SliderField(
  props: { explanation: Explanation; label: string } & SliderProps,
) {
  return (
    <SliderRoot {...props} className="min-w-0 grow tabular-nums">
      <Field
        explanation={props.explanation}
        label={
          <Slider.Label className="cursor-default">{props.label}</Slider.Label>
        }
      >
        <SliderTrack />
      </Field>
    </SliderRoot>
  );
}
export type SliderField = typeof SliderField;

/** A slider without a visible label. */
export function PlainSlider(
  props: { label: string; valueText?: string } & SliderProps,
) {
  return (
    <SliderRoot {...props} className="min-w-0 grow">
      <SliderTrack label={props.label} valueText={props.valueText} />
    </SliderRoot>
  );
}
export type PlainSlider = typeof PlainSlider;

function SliderRoot(
  props: { children: React.ReactNode; className: string } & SliderProps,
) {
  return (
    <Slider.Root
      className={props.className}
      max={props.max}
      min={props.min}
      onValueChange={props.onChange}
      step={props.step ?? 1}
      thumbAlignment="edge"
      value={props.value}
    >
      {props.children}
    </Slider.Root>
  );
}

function SliderTrack(props: { label?: string; valueText?: string }) {
  const { label, valueText } = props;
  return (
    <Slider.Control className="flex h-10 cursor-pointer touch-none items-center select-none">
      <Slider.Track className="h-1.5 w-full rounded-full bg-white/25">
        <Slider.Indicator className="rounded-full bg-white" />
        <Slider.Thumb
          aria-label={label}
          className="size-5 rounded-full bg-white shadow shadow-black has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white"
          getAriaValueText={valueText ? () => valueText : undefined}
        />
      </Slider.Track>
    </Slider.Control>
  );
}
