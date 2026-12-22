import type { PatternKind } from "#/nexrad/find-patterns";
import type { MomentName } from "#/nexrad/records";

export type Explanation = { text: string; title: string };

/** What each measurement is. */
export const momentExplanations: Record<MomentName, Explanation> = {
  PHI: {
    text: "Rain slows the pulse’s horizontal waves more than its vertical ones. This is how far apart they have drifted, added up along the beam. A quick climb with distance means heavy rain.",
    title: "What is phase?",
  },
  REF: {
    text: "How strongly the air bounces the radar’s pulse back. More drops, and above all bigger ones, bounce back more. Every 10 dBZ is ten times the echo: about 20 is light rain, 40 is heavy, and 60 often has hail in it.",
    title: "What is reflectivity?",
  },
  RHO: {
    text: "Whether everything in a gate looks alike to the radar. All rain or all snow scores above 0.97. Hail and melting snow score lower. Birds, insects and tornado debris often fall below 0.8.",
    title: "What is correlation?",
  },
  SW: {
    text: "How much the speeds differ inside a single gate, which forecasters call spectrum width. High values mean churning air or a sudden change in wind. Weak echoes make it noisy.",
    title: "What is turbulence?",
  },
  VEL: {
    text: "The Doppler shift shows how fast rain, bugs or dust move toward or away from the radar. Wind blowing across the beam doesn’t register, so a zero doesn’t have to mean calm.",
    title: "What is velocity?",
  },
  ZDR: {
    text: "Big raindrops flatten as they fall, so they echo more sideways than up and down and score above zero. Hail tumbles and looks round, so it stays near zero, even in a strong storm.",
    title: "What is drop shape?",
  },
};

/** How to read each measurement's colors. */
export const colorExplanations: Record<MomentName, Explanation> = {
  PHI: {
    text: "The starting number means nothing by itself; watch how it changes with distance. The colors form a loop because 360° is the same as 0°.",
    title: "Reading the colors",
  },
  REF: {
    text: "Most echoes under about 5 dBZ don’t matter for rain. That works out to less than 0.1 mm an hour, and much of it can dry up before it lands. Faint isn’t always nothing, though: light snow, birds and insects show up here too.",
    title: "Why the faint colors rarely matter",
  },
  RHO: {
    text: "Real values stop at 1. Anything above that is measurement noise, mostly in weak echoes.",
    title: "Reading the colors",
  },
  SW: {
    text: "Brighter means more mixed speeds. Muted purple means echoes from two distances arrived together, so the radar couldn’t tell.",
    title: "Reading the colors",
  },
  VEL: {
    text: "Blue comes toward the radar and orange moves away. Bright blue right beside bright orange can be rotation. Muted purple means echoes from two distances arrived together. Very fast wind can wrap around to the opposite color.",
    title: "Reading the colors",
  },
  ZDR: {
    text: "Gray is round, gold is flat like big raindrops, and blue is taller than wide, like some ice crystals.",
    title: "Reading the colors",
  },
};

export const viewExplanations = {
  contours: {
    text: "Each line joins places with equal reflectivity, from 10 to 60 dBZ in steps of 10. The radar only looks every few minutes, so the frames in between are estimated by sliding the storms along.",
    title: "What are the contours?",
  },
  horizon: {
    text: "Each spot shows the strongest echo in that direction, however far away it is. The lowest few degrees get extra room, because that is where most of the weather is.",
    title: "How to read the horizon",
  },
  plan: {
    text: "This isn’t a flat map. The beam climbs as it travels, so echoes far from the radar come from higher up than echoes close to it.",
    title: "What am I looking at?",
  },
  slice: {
    text: "The black gaps are real. The radar looks at a set of fixed tilts and misses what is between them, along with the cone of sky right above it.",
    title: "Why are there gaps?",
  },
  unrolled: {
    text: "The radar records one ray at a time as it turns, so this is the data before it is bent into a circle. North is at both edges, and storms close to the radar look stretched sideways.",
    title: "Why does it look stretched?",
  },
  volume: {
    text: "Each dot is one gate, a small sample of air, drawn where the beam was. The bands are the separate tilts, and the funnel above the radar is the part of the sky it can’t see.",
    title: "What are the dots?",
  },
} satisfies Record<string, Explanation>;

export const tiltExplanation: Explanation = {
  text: "How far the dish points above the horizon. It sweeps a circle at one tilt, then moves up, from about half a degree to 19.5° at most. Low tilts see near the ground and high ones see storm tops.",
  title: "What is tilt?",
};

export const heightExplanation: Explanation = {
  text: "The beam starts out tilted slightly up, and the earth curves away beneath it. At half a degree it is already about 1.5 km up after 100 km, so rain it sees there may change or dry up before it lands.",
  title: "Why is it so high up?",
};

export const bearingExplanation: Explanation = {
  text: "A compass direction from the radar: 0° is north and 90° is east. The slice runs that way to the right, and the opposite way to the left.",
  title: "What is the bearing?",
};

export const fillGapsExplanation: Explanation = {
  text: "Stretches each tilt until it meets its neighbors. It is easier to look at, but whatever fills a gap is a guess, not something the radar measured.",
  title: "What does filling do?",
};

export const gatesExplanation: Explanation = {
  text: "A gate is one sample of air, 250 m long and about a degree wide. A radial is a single ray of them. Your browser reads all of these straight from the radar’s own file.",
  title: "What are gates and radials?",
};

export const motionExplanation: Explanation = {
  text: "Found by sliding older scans until they line up best with newer ones. It is one average for the whole picture, so a single storm can move differently.",
  title: "How is the motion found?",
};

export const nexradExplanation: Explanation = {
  text: "NEXRAD is the network of weather radars across the United States. Each one turns nonstop and finishes a new scan of the sky every 4 to 10 minutes.",
  title: "Where does this come from?",
};

export const patternExplanations: Record<PatternKind, Explanation> = {
  debris: {
    text: "Rotation where the echoes suddenly stop looking alike, as they do when a tornado lifts branches and pieces of buildings. Other things can look the same, so check for a warning.",
    title: "What suggests debris?",
  },
  downpour: {
    text: "An area above 50 dBZ. That usually means very heavy rain, hail or both.",
    title: "What is a storm core?",
  },
  hail: {
    text: "A very strong echo that looks round instead of flat. Big raindrops flatten as they fall, while hail tumbles.",
    title: "What suggests hail?",
  },
  line: {
    text: "Strong echoes joined in a long, narrow band. Lines like this often bring gusty wind as they pass.",
    title: "Why do lines matter?",
  },
  rotation: {
    text: "Fast wind toward the radar right beside fast wind away from it. Most rotating storms never produce a tornado.",
    title: "What suggests rotation?",
  },
  widespread: {
    text: "Echoes of at least 20 dBZ over 40% or more of the area within 150 km of the radar.",
    title: "What counts as widespread?",
  },
  wildlife: {
    text: "Radar sees animals too. Birds, bats and insects make a broad, faint bloom whose echoes don’t match one another the way rain does.",
    title: "How can radar see birds?",
  },
};

const steepestTilt = 19.5;

/** Why the 3D view stretches heights, for the stretch in use. */
export function explainHeightScale(exaggeration: number): Explanation {
  const title = "Why is height exaggerated?";
  if (exaggeration === 1) {
    return {
      text: "This is the true scale. Storms are rarely more than 20 km tall and the view is 460 km across, so they look almost flat. Slide right to stretch them.",
      title,
    };
  }
  const radians = Math.PI / 180;
  const looksLike =
    Math.atan(Math.tan(steepestTilt * radians) * exaggeration) / radians;
  return {
    text: `Storms are rarely more than 20 km tall and this view is 460 km across, so at true scale they look almost flat. The radar doesn’t really tilt this high, either: its steepest beam is about ${steepestTilt}°, but at ×${exaggeration} it looks like ${looksLike.toFixed(0)}°.`,
    title,
  };
}
export type explainHeightScale = typeof explainHeightScale;

/** Why the 3D view leaves weak echoes out. */
export function explainMinimum(moment: MomentName): Explanation {
  return {
    text:
      moment === "REF"
        ? "Weaker echoes are left out, because a haze of them would hide the storms. Slide left to bring back light snow, birds and insects."
        : moment === "VEL"
          ? "Slower air is left out in both directions, so the fastest wind stands out. Slide left to see everything."
          : "Lower values are left out so that you can see into the cloud. Slide left to see everything.",
    title: "Why is some of it hidden?",
  };
}
export type explainMinimum = typeof explainMinimum;
