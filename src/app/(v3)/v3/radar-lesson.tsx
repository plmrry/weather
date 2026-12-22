import { beamWidthDegrees, locateGate } from "#/nexrad/geometry";

const steps = [
  {
    text: "The dish sends out a burst of radio waves that lasts a few millionths of a second. Then it goes quiet and listens. Rain, snow, hail and even insects bounce a tiny part of the burst back. The longer an echo takes, the farther away it came from: rain 100 km away answers in less than a thousandth of a second.",
    title: "It shouts, then listens",
  },
  {
    text: "Many big drops send back far more than a few small ones. That strength is called reflectivity, measured in dBZ. Every 10 dBZ is ten times the echo, so a 50 dBZ storm bounces back a thousand times more than 20 dBZ drizzle.",
    title: "Louder echoes mean more rain",
  },
  {
    text: "Waves that bounce off something moving come back slightly shifted, like a siren that changes pitch as it passes. This Doppler shift shows how fast the rain is moving toward or away from the radar. It can’t show movement across the beam.",
    title: "It can feel the wind",
  },
  {
    text: "Each burst holds both flat and upright waves. Big raindrops are wider than they are tall, so they echo the flat waves more. Comparing the two helps tell rain from hail, melting snow, birds, or debris thrown up by a tornado.",
    title: "It can tell shapes apart",
  },
  {
    text: "The dish turns a full circle while pointing just above the horizon, tilts up a little, and goes around again. After 4 to 10 minutes it has looked at a whole stack of circles, up to 19.5° high. Together they make one scan, and that is what you see here from above, from the side and in 3D.",
    title: "It scans the sky in circles",
  },
] as const;

const blindSpots = [
  "Close to the ground far away. The beam climbs, and the earth curves away under it.",
  "Straight up. The dish never points there, which leaves a cone of empty sky above every radar.",
  "Behind mountains, which block the beam.",
  "Small details far away. The beam is about 1.7 km wide after 100 km, and keeps spreading.",
  "Right now. A scan takes minutes, and storms move while it runs.",
];

/** The text of the "How radars work" dialog. */
export function RadarLesson() {
  return (
    <div className="grid gap-6 text-pretty">
      <p className="text-white/75">
        A weather radar finds rain the way a bat finds a moth: it makes a noise
        and listens for the echo. It just uses radio waves instead of sound.
      </p>
      <ol className="grid gap-5" role="list">
        {steps.map(({ text, title }, index) => (
          <li className="grid grid-cols-[1.75rem_1fr]" key={title}>
            <span aria-hidden className="text-white/50 tabular-nums">
              {index + 1}
            </span>
            <div className="grid gap-1">
              <h3 className="font-medium">{title}</h3>
              <p className="text-sm text-white/75">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <BeamDrawing />
      <section className="grid gap-2">
        <h3 className="font-medium">What it can’t see</h3>
        <ul className="grid list-disc gap-1.5 ps-4 text-sm text-white/75">
          {blindSpots.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </section>
      <section className="grid gap-1">
        <h3 className="font-medium">From the dish to your screen</h3>
        <p className="text-sm text-white/75">
          The United States has about 160 of these radars, a network called
          NEXRAD. Each one publishes its raw measurements within minutes. Your
          browser downloads those files and draws every sample itself, so what
          you see here hasn’t been smoothed or cleaned up, unless you turn on
          “Fill gaps” or open the Motion view.
        </p>
      </section>
    </div>
  );
}
export type RadarLesson = typeof RadarLesson;

const reachKm = 200;
const topKm = 20;
const size = { height: 150, width: 480 };
/** A few of the tilts a radar uses, from its lowest to its highest. */
const tilts = [0.5, 2.4, 4.3, 8, 19.5];
const heights = [5, 10, 15];

const x = (groundKm: number) => (groundKm / reachKm) * size.width;
const y = (heightKm: number) => size.height * (1 - heightKm / topKm);

/** The outline of one beam, from the same geometry the explorer uses. */
function toBeamPath(tilt: number) {
  const edge = (degrees: number) =>
    Array.from({ length: 41 }, (_, index) => {
      const { groundKm, heightKm } = locateGate(index * 5.5, degrees);
      return `${x(groundKm).toFixed(1)},${y(heightKm).toFixed(1)}`;
    });
  const lower = edge(tilt - beamWidthDegrees / 2);
  const upper = edge(tilt + beamWidthDegrees / 2).toReversed();
  return `M${[...lower, ...upper].join("L")}Z`;
}

function BeamDrawing() {
  return (
    <figure className="grid gap-2">
      <svg
        aria-label="Five radar beams from the side. Each rises and widens with distance, with gaps between them and empty sky above the radar."
        className="w-full rounded-md bg-black"
        role="img"
        viewBox={`0 0 ${size.width} ${size.height + 18}`}
      >
        {heights.map((height) => (
          <path
            className="stroke-white/15"
            d={`M0 ${y(height)}H${size.width}`}
            key={height}
          />
        ))}
        <svg height={size.height} width={size.width}>
          {tilts.map((tilt) => (
            <path className="fill-sky-400/50" d={toBeamPath(tilt)} key={tilt} />
          ))}
        </svg>
        {heights.map((height) => (
          <text
            className="fill-white text-[10px]"
            key={height}
            textAnchor="end"
            x={size.width - 4}
            y={y(height) - 3}
          >
            {height} km up
          </text>
        ))}
        <path
          className="stroke-white/50"
          d={`M0 ${size.height}H${size.width}`}
        />
        <text className="fill-white/60 text-[10px]" x={4} y={size.height + 13}>
          Radar
        </text>
        <text
          className="fill-white/60 text-[10px]"
          textAnchor="end"
          x={size.width - 4}
          y={size.height + 13}
        >
          {reachKm} km away
        </text>
      </svg>
      <figcaption className="text-xs text-white/60">
        Five of a radar’s tilts from the side, with height stretched about three
        times. The gaps and the empty sky above the radar are real.
      </figcaption>
    </figure>
  );
}
