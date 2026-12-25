"use client";
import React from "react";
import { preconnect } from "react-dom";
import { Button } from "@base-ui/react/button";
import { Checkbox } from "@base-ui/react/checkbox";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { format } from "d3";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import type { SiteLines } from "#/app/(v3)/v3/get-site-lines";
import type { MomentName } from "#/nexrad/records";
import { Explain } from "#/app/(v3)/v3/explain";
import {
  bearingExplanation,
  colorExplanations,
  explainHeightScale,
  explainMinimum,
  fillGapsExplanation,
  gatesExplanation,
  heightExplanation,
  momentExplanations,
  tiltExplanation,
  viewExplanations,
} from "#/app/(v3)/v3/explanations";
import { archiveOrigin, parseScanKey } from "#/nexrad/archive";
import { locateGate, slantRangeKm, toCompass } from "#/nexrad/geometry";
import { momentNames } from "#/nexrad/records";
import { toValue } from "#/nexrad/volume";
import type { Probe, ViewProps } from "./views/view-props";
import { Field, SelectField, SliderField } from "./controls";
import { formatMoment, momentStyles } from "./moments";
import { formatTime } from "./time";
import { useScan, useScans } from "./use-scan";
import { HorizonView } from "./views/horizon-view";
import { PlanView } from "./views/plan-view";
import { SliceView } from "./views/slice-view";
import { UnrolledView } from "./views/unrolled-view";

// The libraries behind these two are large, so they load when first opened.
const VolumeView = dynamic(
  () => import("./views/volume-view").then((module) => module.VolumeView),
  { ssr: false },
);
const ContourView = dynamic(
  () => import("./views/contour-view").then((module) => module.ContourView),
  { ssr: false },
);

const views = [
  {
    hint: "Every gate where it was in the air. Drag to orbit.",
    id: "volume",
    label: "3D",
  },
  {
    hint: "Tap to read a gate and aim the slice.",
    id: "plan",
    label: "Above",
  },
  {
    hint: "A wall cut through the storm along one bearing.",
    id: "slice",
    label: "Slice",
  },
  {
    hint: "The whole sky, seen from the radar tower.",
    id: "horizon",
    label: "Horizon",
  },
  {
    hint: "The sweep as recorded: bearing across, distance up.",
    id: "unrolled",
    label: "Unrolled",
  },
  {
    hint: "Storms on the move: the last dozen scans as contours.",
    id: "contours",
    label: "Motion",
  },
] as const;
type ViewId = (typeof views)[number]["id"];

const momentItems = momentNames.map((name) => ({
  label: momentStyles[name].label,
  value: name,
}));

const formatCount = format(".3s");

export function Explorer(props: {
  children: React.ReactNode;
  lines: SiteLines;
  station: string;
}) {
  const { children, lines, station } = props;
  preconnect(archiveOrigin, { crossOrigin: "anonymous" });

  // The address holds the starting point; afterwards state leads.
  const search = useSearchParams();
  const [initial] = React.useState(() => readSearch(search, station));
  const [view, setView] = React.useState<ViewId>(initial.view);
  const [moment, setMoment] = React.useState<MomentName>(initial.moment);
  const [probe, setProbe] = React.useState<Probe>(initial.probe);
  const [pinnedKey, setPinnedKey] = React.useState(initial.scanKey);
  const [tiltIndex, setTiltIndex] = React.useState(0);
  const [exaggeration, setExaggeration] = React.useState(20);
  const [fillGaps, setFillGaps] = React.useState(false);
  const [minimums, setMinimums] = React.useState<
    Partial<Record<MomentName, number>>
  >({});

  // A link to an old scan shows the hour around it instead of the present.
  const [until] = React.useState(() =>
    initial.scanKey ? (parseScanKey(initial.scanKey)?.timestamp ?? null) : null,
  );
  const { error: listError, scans } = useScans(station, until);
  const scanKey = pinnedKey ?? scans?.at(-1)?.key ?? null;
  // The animation reads its own files, so it doesn't wait behind this one.
  const [needsVolume, setNeedsVolume] = React.useState(view !== "contours");
  const scan = useScan(needsVolume ? scanKey : null);
  const { revision, volume } = scan;

  React.useEffect(() => {
    const next = new URLSearchParams({
      azimuth: probe.azimuth.toFixed(0),
      distance: probe.groundKm.toFixed(0),
      moment,
      view,
    });
    if (pinnedKey) next.set("scan", pinnedKey);
    // Safari allows 100 history updates in 30 seconds; a drag makes more.
    const timer = setTimeout(() => {
      window.history.replaceState(null, "", `?${next}`);
    }, 400);
    return () => clearTimeout(timer);
  }, [moment, pinnedKey, probe, view]);

  const tilts = volume.tilts(moment);
  const tilt = tilts[Math.min(tiltIndex, tilts.length - 1)];
  const minimum = minimums[moment] ?? momentStyles[moment].minimum;
  const deferredMinimum = React.useDeferredValue(minimum);
  const scanIndex = scans?.findIndex(({ key }) => key === scanKey) ?? -1;
  const timestamp = scanKey ? parseScanKey(scanKey)?.timestamp : undefined;

  const viewProps: ViewProps = {
    elevationNumber: tilt?.elevationNumber ?? null,
    lines,
    moment,
    onProbe: setProbe,
    probe,
    revision,
    volume,
  };

  const reading = tilt ? readProbe(tilt, moment, probe) : null;
  const usesTilt = view === "plan" || view === "unrolled";

  const step = (offset: number) => {
    if (!scans) return;
    const next = scans[scanIndex + offset];
    // Stepping onto the newest scan goes back to following the radar.
    if (next) {
      const isNewest = next === scans.at(-1);
      setPinnedKey(isNewest && until === null ? null : next.key);
    }
  };

  return (
    <div className="flex min-h-0 grow flex-col sideways:grid sideways:grid-cols-[minmax(0,1fr)_25rem] sideways:grid-rows-[3rem_3rem_1.5625rem_1fr]">
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 ps-3 pe-1">
        {children}
        {view !== "contours" && (
          <div className="flex shrink-0 items-center">
            <StepButton
              disabled={scanIndex <= 0}
              label="Earlier scan"
              onClick={() => step(-1)}
            >
              <ChevronLeftIcon aria-hidden className="size-5" />
            </StepButton>
            <span className="min-w-14 text-center text-sm tabular-nums">
              {timestamp ? formatTime(timestamp) : "–"}
            </span>
            <StepButton
              disabled={
                !scans || scanIndex === -1 || scanIndex >= scans.length - 1
              }
              label="Later scan"
              onClick={() => step(1)}
            >
              <ChevronRightIcon aria-hidden className="size-5" />
            </StepButton>
          </div>
        )}
      </header>
      <ToggleGroup
        aria-label="View"
        className="flex shrink-0 scrollbar-none gap-1 overflow-x-auto px-3 pbe-2 max-sm:gap-0 sideways:gap-0"
        onValueChange={([id]) => {
          // Pressing the current view would leave none, so that does nothing.
          if (!id) return;
          setView(id);
          if (id !== "contours") setNeedsVolume(true);
        }}
        value={[view]}
      >
        {views.map(({ id, label }) => (
          <Toggle
            className="h-10 shrink-0 cursor-pointer rounded-full px-4 text-sm text-white/70 hover:bg-white/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white data-pressed:bg-white data-pressed:text-black data-pressed:focus-visible:outline-black max-sm:grow max-sm:px-1 sideways:grow sideways:px-1"
            key={id}
            value={id}
          >
            {label}
          </Toggle>
        ))}
      </ToggleGroup>

      <p className="shrink-0 px-3 pbe-2 text-xs text-white/70">
        {views.find(({ id }) => id === view)?.hint}{" "}
        <Explain key={view} {...viewExplanations[view]} />
      </p>

      <div className="relative min-h-0 grow border-y border-white/15 select-none sideways:sticky sideways:inset-bs-14 sideways:col-start-1 sideways:row-span-full sideways:row-start-1 sideways:h-[calc(100dvh-3.5rem)] sideways:border-e sideways:border-be-0">
        {view === "plan" && (
          <div className="absolute inset-0 grid grid-rows-[1fr_minmax(7rem,24%)] divide-y divide-white/15">
            <div className="relative">
              <PlanView {...viewProps} focused={initial.scanKey !== null} />
            </div>
            <div className="relative">
              <SliceView
                {...viewProps}
                compact
                fillGaps={fillGaps}
                reachKm={180}
              />
            </div>
          </div>
        )}
        {view === "slice" && (
          <SliceView {...viewProps} fillGaps={fillGaps} reachKm={180} />
        )}
        {view === "horizon" && <HorizonView {...viewProps} />}
        {view === "unrolled" && <UnrolledView {...viewProps} />}
        {view === "volume" && (
          <VolumeView
            {...viewProps}
            exaggeration={exaggeration}
            minimum={deferredMinimum}
          />
        )}
        {view === "contours" && scans && (
          <ContourView lines={lines} scans={scans} />
        )}

        {view !== "contours" && (scan.error ?? listError) && (
          <p
            className="absolute inset-x-0 inset-bs-1/3 px-6 text-center text-sm"
            role="alert"
          >
            {scan.error ?? listError}
          </p>
        )}
        {scans?.length === 0 && !pinnedKey && (
          <p className="absolute inset-x-0 inset-bs-1/3 px-6 text-center text-sm">
            This radar hasn’t sent anything since yesterday.
          </p>
        )}
      </div>

      {view !== "contours" && (
        <div className="shrink-0 space-y-2 px-3 pbs-2 pbe-[max(0.5rem,env(safe-area-inset-bottom))]">
          <div
            className={`flex items-end gap-x-4 gap-y-2 max-sm:gap-x-3 sideways:gap-x-3 ${view === "slice" ? "max-sm:flex-wrap max-sm:justify-between sideways:flex-wrap sideways:justify-between" : "max-[389px]:flex-wrap"}`}
          >
            <SelectField
              // Two sliders don't fit beside it on the smallest phones.
              className={
                view === "volume"
                  ? "w-36 max-[389px]:w-[calc(100vw-1.5rem)]"
                  : "w-36"
              }
              explanation={momentExplanations[moment]}
              items={momentItems}
              label="Measurement"
              onChange={setMoment}
              value={moment}
            />
            {usesTilt && tilts.length > 0 && (
              <SelectField
                className="w-24"
                explanation={tiltExplanation}
                items={tilts.map(({ elevationDegrees }, index) => ({
                  label: `${elevationDegrees.toFixed(1)}°`,
                  value: index,
                }))}
                label="Tilt"
                onChange={setTiltIndex}
                value={Math.min(tiltIndex, tilts.length - 1)}
              />
            )}
            {view === "slice" && (
              <>
                <SliderField
                  className="max-sm:order-last max-sm:basis-full sideways:order-last sideways:basis-full"
                  explanation={bearingExplanation}
                  label={`Bearing ${probe.azimuth.toFixed(0)}° ${toCompass(probe.azimuth)}`}
                  max={359}
                  min={0}
                  onChange={(azimuth) => setProbe({ ...probe, azimuth })}
                  value={Math.round(probe.azimuth)}
                />
                <Field
                  explanation={fillGapsExplanation}
                  label={
                    <label className="cursor-pointer" htmlFor="fill-gaps">
                      Fill gaps
                    </label>
                  }
                >
                  <span className="grid h-10 place-items-center">
                    <Checkbox.Root
                      checked={fillGaps}
                      className="relative grid size-6 cursor-pointer place-items-center rounded-md border border-white/40 before:absolute before:-inset-2 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white data-checked:border-white data-checked:bg-white data-checked:text-black"
                      id="fill-gaps"
                      onCheckedChange={setFillGaps}
                    >
                      <Checkbox.Indicator>
                        <CheckIcon aria-hidden className="size-4" />
                      </Checkbox.Indicator>
                    </Checkbox.Root>
                  </span>
                </Field>
              </>
            )}
            {view === "volume" && (
              <>
                <SliderField
                  explanation={explainMinimum(moment)}
                  label={`From ${formatMoment(moment, minimum)}`}
                  max={momentStyles[moment].domain[1]}
                  min={moment === "VEL" ? 0 : momentStyles[moment].domain[0]}
                  onChange={(value) => {
                    setMinimums({ ...minimums, [moment]: value });
                  }}
                  step={moment === "RHO" ? 0.05 : 1}
                  value={minimum}
                />
                <SliderField
                  explanation={explainHeightScale(exaggeration)}
                  label={`Height ×${exaggeration}`}
                  max={20}
                  min={1}
                  onChange={setExaggeration}
                  value={exaggeration}
                />
              </>
            )}
          </div>

          <div className="flex items-start gap-2">
            <ColorKey moment={moment} />
            <Explain key={moment} {...colorExplanations[moment]} />
          </div>

          <div className="flex items-start justify-between gap-4 text-xs text-white/60 tabular-nums">
            {usesTilt || view === "slice" ? (
              <div className="flex min-w-0 items-end">
                <p className="min-w-0" role="status">
                  <strong className="block text-base font-medium text-white">
                    {reading?.value == null
                      ? "No echo"
                      : formatMoment(moment, reading.value)}
                  </strong>
                  {probe.groundKm.toFixed(0)} km {toCompass(probe.azimuth)}
                  {reading && `, ${reading.heightKm.toFixed(1)} km up`}
                </p>
                {reading && <Explain {...heightExplanation} />}
              </div>
            ) : (
              <p className="min-w-0">{momentStyles[moment].description}</p>
            )}
            <LoadStats scan={scan} />
          </div>
        </div>
      )}
    </div>
  );
}
export type Explorer = typeof Explorer;

function readSearch(search: URLSearchParams, station: string) {
  const view = views.find(({ id }) => id === search.get("view"))?.id;
  const moment = momentNames.find((name) => name === search.get("moment"));
  const scan = parseScanKey(search.get("scan") ?? "");
  const azimuth = Number(search.get("azimuth") ?? 45);
  const groundKm = Number(search.get("distance") ?? 60);
  return {
    moment: moment ?? "REF",
    probe: {
      azimuth: Number.isFinite(azimuth) ? ((azimuth % 360) + 360) % 360 : 45,
      groundKm: Number.isFinite(groundKm)
        ? Math.min(460, Math.max(0, groundKm))
        : 60,
    },
    scanKey: scan?.station === station ? scan.key : null,
    view: view ?? "volume",
  } as const;
}

function readProbe(
  sweep: ReturnType<ViewProps["volume"]["tilts"]>[number],
  moment: MomentName,
  probe: Probe,
) {
  const data = sweep.moments[moment];
  if (!data) return null;
  const rangeKm = slantRangeKm(probe.groundKm, sweep.elevationDegrees);
  const { heightKm } = locateGate(rangeKm, sweep.elevationDegrees);
  const gate = Math.floor((rangeKm - data.firstGateKm) / data.gateSizeKm + 0.5);
  const row = Math.floor((probe.azimuth / 360) * sweep.rowCount);
  const inside = gate >= 0 && gate < data.gateCount;
  return {
    heightKm,
    value: inside
      ? toValue(data, data.codes[row * data.gateCount + gate])
      : null,
  };
}

function StepButton(props: {
  children: React.ReactNode;
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      aria-label={props.label}
      className="grid size-11 cursor-pointer place-items-center rounded-full hover:not-data-disabled:bg-white/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white data-disabled:cursor-default data-disabled:opacity-30"
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.children}
    </Button>
  );
}

function ColorKey(props: { moment: MomentName }) {
  const { domain, label, scale, ticks, unit } = momentStyles[props.moment];
  const [low, high] = domain;
  const stops = Array.from({ length: 41 }, (_, index) =>
    scale(low + ((high - low) * index) / 40),
  );
  return (
    <div
      aria-label={`Color key for ${label}`}
      className="min-w-0 grow"
      role="img"
    >
      <div
        className="h-2 rounded-full"
        style={{
          backgroundImage: `linear-gradient(to right, ${stops.join(", ")})`,
        }}
      />
      <div className="relative mbs-1 h-4 text-[10px] text-white/60 tabular-nums">
        {ticks.map((tick, index) => {
          const share = (tick - low) / (high - low);
          return (
            <span
              className="absolute whitespace-nowrap"
              key={tick}
              style={{
                insetInlineStart: `${share * 100}%`,
                translate: `${share * -100}%`,
              }}
            >
              {String(tick).replace("-", "−")}
              {index === ticks.length - 1 && ` ${unit}`}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function LoadStats(props: { scan: ReturnType<typeof useScan> }) {
  const { firstRadialsMs, receivedBytes, status, totalBytes, totalMs, volume } =
    props.scan;
  // Counting tens of millions of gates is cheap: it's rows times columns.
  let gates = 0;
  for (const sweep of volume.sweeps.values()) {
    for (const data of Object.values(sweep.moments)) {
      gates += data.gateCount * sweep.rowCount;
    }
  }
  if (firstRadialsMs === null) {
    return status === "loading" && <p>Downloading raw data…</p>;
  }
  const megabytes = (bytes: number) => (bytes / 1e6).toFixed(1);
  return (
    <p className="shrink-0 text-end">
      <Explain {...gatesExplanation} />
      First radials in {(firstRadialsMs / 1000).toFixed(2)} s
      <span className="block">
        {totalMs === null
          ? `${megabytes(receivedBytes)} of ${megabytes(totalBytes)} MB`
          : `${formatCount(gates)} gates, ${megabytes(totalBytes)} MB in ${(totalMs / 1000).toFixed(1)} s`}
      </span>
    </p>
  );
}
