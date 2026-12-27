"use client";
import React from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { ShownMoment } from "#/nexrad/records";
import type { Volume } from "#/nexrad/volume";
import { beamWidthDegrees, locateGate } from "#/nexrad/geometry";
import { toValue } from "#/nexrad/volume";
import type { ViewProps } from "./view-props";
import { PlayButton } from "../controls";
import { useSize } from "../gate-canvas";
import { toColorTable } from "../moments";
import { CameraTour } from "./camera-tour";

const maxPoints = 450_000;
const reachKm = 230;
const ringsKm = [50, 100, 150, 200];
const topsBinKm = 10;

const vertexShader = `
attribute float code;
attribute float sizeKm;
uniform sampler2D colors;
uniform float exaggeration;
uniform float pixelsPerKm;
varying vec3 tint;
void main() {
  vec4 eye = modelViewMatrix * vec4(position.x, position.y * exaggeration, position.z, 1.0);
  tint = texture2D(colors, vec2((code + 0.5) / 256.0, 0.5)).rgb;
  gl_Position = projectionMatrix * eye;
  gl_PointSize = clamp(sizeKm * pixelsPerKm / -eye.z, 1.5, 28.0);
}`;

const fragmentShader = `
varying vec3 tint;
void main() {
  vec2 offset = gl_PointCoord - 0.5;
  float edge = dot(offset, offset);
  if (edge > 0.25) discard;
  gl_FragColor = vec4(tint * (1.0 - edge * 1.4), 1.0);
}`;

type Stage = {
  camera: THREE.PerspectiveCamera;
  ground: THREE.Group;
  material: THREE.ShaderMaterial;
  points: THREE.Points;
  render: () => void;
  renderer: THREE.WebGLRenderer;
  tour: CameraTour;
};

/** Every dot is one gate, placed where the beam really was in the air. */
export function VolumeView(
  props: {
    children?: React.ReactNode;
    exaggeration: number;
    minimum: number;
  } & ViewProps,
) {
  const { children, exaggeration, lines, minimum, moment, volume } = props;
  const { height, ref, width } = useSize<HTMLDivElement>();
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = React.useState<null | Stage>(null);
  const [tops, setTops] = React.useState<ArrayLike<number>>([]);
  const [playing, setPlaying] = React.useState(false);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const created = createStage(canvas);
    setStage(created.stage);
    return () => {
      created.dispose();
      setStage(null);
    };
  }, []);

  React.useEffect(() => {
    if (!stage || width === 0 || height === 0) return;
    const { camera, material, render, renderer } = stage;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Step back on narrow screens so the whole circle fits.
    camera.fov = camera.aspect < 1 ? 58 : 40;
    camera.updateProjectionMatrix();
    material.uniforms.pixelsPerKm.value =
      (height * renderer.getPixelRatio()) /
      (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    render();
  }, [height, stage, width]);

  React.useEffect(() => {
    if (!stage) return;
    stage.ground.clear();
    stage.ground.add(
      createLines(lines.counties, 0x3a3a3f),
      createLines(lines.states, 0x9a9aa2),
      createLines(ringsKm.map(createRing), 0x55555c),
    );
    stage.render();
    return () => disposeChildren(stage.ground);
  }, [lines, stage]);

  React.useEffect(() => {
    if (!stage) return;
    stage.material.uniforms.exaggeration.value = exaggeration;
    stage.render();
  }, [exaggeration, stage]);

  React.useEffect(() => {
    if (!stage || width === 0 || height === 0) return;
    stage.tour.fit(tops, topsBinKm, exaggeration);
  }, [exaggeration, height, stage, tops, width]);

  React.useEffect(() => {
    if (!stage || !playing) return;
    stage.tour.play();
    stage.render();
    return () => stage.tour.pause();
  }, [playing, stage]);

  // Rebuilding the cloud is the slow part, so do it once per finished sweep.
  let finishedSweeps = 0;
  for (const sweep of volume.sweeps.values()) {
    if (sweep.complete) finishedSweeps++;
  }
  React.useEffect(() => {
    if (!stage) return;
    const { material, points } = stage;
    points.geometry.dispose();
    const cloud = createCloud(volume, moment, minimum);
    points.geometry = cloud.geometry;
    setTops(cloud.tops);
    const layout = volume.tilts(moment)[0]?.moments[moment];
    if (layout) {
      const texture = new THREE.DataTexture(
        toColorTable(moment, layout),
        256,
        1,
      );
      texture.needsUpdate = true;
      material.uniforms.colors.value?.dispose();
      material.uniforms.colors.value = texture;
    }
    stage.render();
  }, [finishedSweeps, minimum, moment, stage, volume]);

  return (
    <div className="absolute inset-0" ref={ref}>
      <canvas
        aria-label="The storm in three dimensions. Drag to orbit, pinch or scroll to zoom."
        className="block size-full cursor-grab touch-none active:cursor-grabbing"
        ref={canvasRef}
        role="img"
      />
      {children}
      <div className="absolute inset-s-3 inset-be-3">
        <PlayButton onChange={setPlaying} playing={playing} />
      </div>
    </div>
  );
}
export type VolumeView = typeof VolumeView;

function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    canvas,
  });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 3000);
  // Far enough back that tall storms fit at the height scale it opens with.
  camera.position.set(-150, 330, 560);

  const material = new THREE.ShaderMaterial({
    fragmentShader,
    uniforms: {
      colors: { value: null },
      exaggeration: { value: 1 },
      pixelsPerKm: { value: 1 },
    },
    vertexShader,
  });
  const points = new THREE.Points(new THREE.BufferGeometry(), material);
  points.frustumCulled = false;
  const ground = new THREE.Group();
  scene.add(ground, points);

  let frame = 0;
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxDistance = 900;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.minDistance = 20;
  controls.target.set(0, 110, 0);
  const tour = new CameraTour(camera, controls);

  // Draws only when something moved, so an idle view costs no battery.
  const render = () => {
    frame ||= requestAnimationFrame((now) => {
      frame = 0;
      if (tour.advance(now)) render();
      else controls.update();
      renderer.render(scene, camera);
    });
  };
  controls.addEventListener("change", render);
  controls.addEventListener("end", render);
  controls.update();

  return {
    dispose() {
      cancelAnimationFrame(frame);
      controls.dispose();
      points.geometry.dispose();
      material.uniforms.colors.value?.dispose();
      material.dispose();
      renderer.dispose();
    },
    stage: { camera, ground, material, points, render, renderer, tour },
  };
}

function createCloud(volume: Volume, moment: ShownMoment, minimum: number) {
  const geometry = new THREE.BufferGeometry();
  /** The highest echo at each distance, which the camera makes room for. */
  const tops = new Float32Array(Math.ceil(reachKm / topsBinKm));
  const tilts = volume.tilts(moment).filter(({ complete }) => complete);
  if (tilts.length === 0) return { geometry, tops };

  const isShown = (value: null | number) =>
    value !== null &&
    (moment === "VEL" ? Math.abs(value) >= minimum : value >= minimum);

  // Near the radar the gates crowd together. Keeping a share of them that
  // grows with range leaves an even density when there are too many to draw.
  const binKm = 1;
  const counts = new Float64Array(reachKm / binKm + 1);
  const prepared = tilts.flatMap((sweep) => {
    const data = sweep.moments[moment];
    if (!data) return [];
    const shown = Uint8Array.from({ length: 256 }, (_, code) =>
      isShown(toValue(data, code)) ? 1 : 0,
    );
    const gates = Math.min(
      data.gateCount,
      Math.floor((reachKm - data.firstGateKm) / data.gateSizeKm),
    );
    for (let gate = 0; gate < gates; gate++) {
      const bin = Math.floor(
        (data.firstGateKm + gate * data.gateSizeKm) / binKm,
      );
      let count = 0;
      for (let row = 0; row < sweep.rowCount; row++) {
        count += shown[data.codes[row * data.gateCount + gate]];
      }
      counts[bin] += count;
    }
    return [{ data, gates, shown, sweep }];
  });

  const shareAt = (rangeKm: number, density: number) =>
    Math.min(1, density * rangeKm);
  const countAt = (density: number) =>
    counts.reduce(
      (sum, count, bin) => sum + count * shareAt((bin + 0.5) * binKm, density),
      0,
    );
  let density = 1;
  if (countAt(density) > maxPoints) {
    let low = 0;
    for (let step = 0; step < 24; step++) {
      const middle = (low + density) / 2;
      if (countAt(middle) > maxPoints) density = middle;
      else low = middle;
    }
  }

  const capacity = Math.ceil(countAt(density) * 1.05) + 1000;
  const positions = new Float32Array(capacity * 3);
  const codes = new Uint8Array(capacity);
  const sizes = new Float32Array(capacity);
  const beam = (beamWidthDegrees * Math.PI) / 180;
  let length = 0;

  for (const { data, gates, shown, sweep } of prepared) {
    const directions = Array.from({ length: sweep.rowCount }, (_, row) => {
      const angle = ((row + 0.5) / sweep.rowCount) * 2 * Math.PI;
      return [Math.sin(angle), -Math.cos(angle)] as const;
    });
    for (let gate = 0; gate < gates; gate++) {
      const rangeKm = data.firstGateKm + gate * data.gateSizeKm;
      const share = shareAt(rangeKm, density);
      const { groundKm, heightKm } = locateGate(
        rangeKm,
        sweep.elevationDegrees,
      );
      const size = Math.max(data.gateSizeKm, rangeKm * beam * 0.8);
      const before = length;
      for (let row = 0; row < sweep.rowCount; row++) {
        const code = data.codes[row * data.gateCount + gate];
        if (!shown[code]) continue;
        if (share < 1 && scatter(row, gate) >= share) continue;
        if (length >= capacity) break;
        const [east, south] = directions[row];
        positions[length * 3] = east * groundKm;
        positions[length * 3 + 1] = heightKm;
        positions[length * 3 + 2] = south * groundKm;
        codes[length] = code;
        sizes[length] = size;
        length++;
      }
      if (length > before) {
        const bin = Math.floor(groundKm / topsBinKm);
        tops[bin] = Math.max(tops[bin], heightKm);
      }
    }
  }

  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(positions.subarray(0, length * 3), 3),
  );
  geometry.setAttribute(
    "code",
    new THREE.BufferAttribute(codes.subarray(0, length), 1),
  );
  geometry.setAttribute(
    "sizeKm",
    new THREE.BufferAttribute(sizes.subarray(0, length), 1),
  );
  return { geometry, tops };
}

/** A steady pseudo-random number in [0, 1), so the cloud doesn't flicker. */
function scatter(row: number, gate: number) {
  let hash = Math.imul(row + 1, 0x9e3779b1) ^ Math.imul(gate + 1, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  hash ^= hash >>> 13;
  return (hash >>> 0) / 2 ** 32;
}

function createRing(radiusKm: number) {
  return Array.from({ length: 97 }, (_, step) => {
    const angle = (step / 96) * 2 * Math.PI;
    return [Math.sin(angle) * radiusKm, Math.cos(angle) * radiusKm];
  }).flat();
}

function createLines(lines: number[][], color: number) {
  const segments: number[] = [];
  for (const line of lines) {
    for (let i = 2; i < line.length; i += 2) {
      if (Math.hypot(line[i], line[i + 1]) > reachKm * 1.15) continue;
      segments.push(line[i - 2], 0, -line[i - 1], line[i], 0, -line[i + 1]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(segments, 3),
  );
  return new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({ color }),
  );
}

function disposeChildren(group: THREE.Group) {
  for (const child of group.children) {
    if (!(child instanceof THREE.LineSegments)) continue;
    child.geometry.dispose();
    child.material.dispose();
  }
}
