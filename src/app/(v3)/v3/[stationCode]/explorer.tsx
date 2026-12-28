"use client";
import React from "react";
import { preconnect } from "react-dom";
import { format } from "d3";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import type { Explanation } from "#/app/(v3)/v3/explanations";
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
    hint: "Every gate where it was in the air. Drag to orbit.",
    id: "volume",
    label: "3D",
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
  const [exaggeration, setExaggeration] = React.useState(8);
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
    <div className="flex min-h-0 grow flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 ps-3 pe-1">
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
      <div
        aria-label="View"
        className="flex shrink-0 scrollbar-none gap-1 overflow-x-auto px-3 pbe-2"
        role="group"
      >
        {views.map(({ id, label }) => (
          <button
            aria-pressed={view === id}
            className="h-10 shrink-0 cursor-pointer rounded-full px-4 text-sm text-white/70 aria-pressed:bg-white aria-pressed:text-black"
            key={id}
            onClick={() => {
              setView(id);
              if (id !== "contours") setNeedsVolume(true);
            }}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>

      <p className="shrink-0 px-3 pbe-2 text-xs text-white/70">
        {views.find(({ id }) => id === view)?.hint}{" "}
        <Explain key={view} {...viewExplanations[view]} />
      </p>

      <div className="relative min-h-0 grow border-y border-white/15">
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
          <div className="flex items-end gap-x-4">
            <Field
              explanation={momentExplanations[moment]}
              id="measurement"
              label="Measurement"
            >
              <select
                className="h-10 rounded-md border border-white/25 bg-black px-2 text-base text-white"
                id="measurement"
                onChange={(event) => {
                  setMoment(event.currentTarget.value as MomentName);
                }}
                value={moment}
              >
                {momentNames.map((name) => (
                  <option key={name} value={name}>
                    {momentStyles[name].label}
                  </option>
                ))}
              </select>
            </Field>
            {usesTilt && tilts.length > 0 && (
              <Field explanation={tiltExplanation} id="tilt" label="Tilt">
                <select
                  className="h-10 rounded-md border border-white/25 bg-black px-2 text-base text-white tabular-nums"
                  id="tilt"
                  onChange={(event) => {
                    setTiltIndex(Number(event.currentTarget.value));
                  }}
                  value={Math.min(tiltIndex, tilts.length - 1)}
                >
                  {tilts.map((sweep, index) => (
                    <option key={sweep.elevationNumber} value={index}>
                      {sweep.elevationDegrees.toFixed(1)}°
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {view === "slice" && (
              <>
                <Slider
                  explanation={bearingExplanation}
                  label={`Bearing ${probe.azimuth.toFixed(0)}° ${toCompass(probe.azimuth)}`}
                  max={359}
                  min={0}
                  onChange={(azimuth) => setProbe({ ...probe, azimuth })}
                  value={Math.round(probe.azimuth)}
                />
                <Field
                  explanation={fillGapsExplanation}
                  id="fill-gaps"
                  label="Fill gaps"
                >
                  <span className="grid h-10 place-items-center">
                    <input
                      checked={fillGaps}
                      className="size-6 cursor-pointer accent-white"
                      id="fill-gaps"
                      onChange={(event) => {
                        setFillGaps(event.currentTarget.checked);
                      }}
                      type="checkbox"
                    />
                  </span>
                </Field>
              </>
            )}
            {view === "volume" && (
              <>
                <Slider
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
                <Slider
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
    view: view ?? "plan",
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

/** A control under its label, with the explanation beside the label. */
function Field(props: {
  children: React.ReactNode;
  className?: string;
  explanation: Explanation;
  id: string;
  label: string;
}) {
  return (
    <div
      className={`grid gap-1 text-xs text-white/60 ${props.className ?? "shrink-0"}`}
    >
      <div className="flex h-4 items-center whitespace-nowrap">
        <label className="cursor-pointer" htmlFor={props.id}>
          {props.label}
        </label>
        <Explain {...props.explanation} />
      </div>
      {props.children}
    </div>
  );
}

function Slider(props: {
  explanation: Explanation;
  label: string;
  max: number;
  min: number;
  onChange: (value: number) => void;
  step?: number;
  value: number;
}) {
  const id = React.useId();
  return (
    <Field
      className="min-w-0 grow tabular-nums"
      explanation={props.explanation}
      id={id}
      label={props.label}
    >
      <input
        className="h-10 w-full accent-white"
        id={id}
        max={props.max}
        min={props.min}
        onChange={(event) => props.onChange(event.currentTarget.valueAsNumber)}
        step={props.step ?? 1}
        type="range"
        value={props.value}
      />
    </Field>
  );
}

function StepButton(props: {
  children: React.ReactNode;
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-label={props.label}
      className="grid size-11 cursor-pointer place-items-center rounded-full disabled:cursor-default disabled:opacity-30"
      disabled={props.disabled}
      onClick={props.onClick}
      type="button"
    >
      {props.children}
    </button>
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
