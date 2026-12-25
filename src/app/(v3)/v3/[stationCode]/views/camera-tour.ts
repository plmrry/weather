import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as THREE from "three";

const loopSeconds = 20;
const glideSeconds = 1.6;
const speedUpSeconds = 0.8;
/** How far the camera swings down from straight overhead. */
const lowestAngle = THREE.MathUtils.degToRad(68);
/** Exactly overhead, "up" on screen would have no direction. */
const highestAngle = 0.001;
/** The tour looks at the middle of a storm about this tall. */
const middleKm = 5.5;
/** The ring that should stay in the picture even without any echo. */
const mapRadiusKm = 200;
const margin = 1.04;

/**
 * Flies the camera in a loop: from straight above the radar, down and once
 * around it, and back to exactly where it began.
 *
 * Dragging or zooming takes the camera over for as long as it lasts. Then the
 * loop carries on, at the reader's zoom.
 */
export class CameraTour {
  private readonly aim = new THREE.Spherical();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private distance = 0;
  private fittedDistance = 0;
  private readonly from = new THREE.Spherical();
  private readonly fromTarget = new THREE.Vector3();
  /** From 0, where the camera was left, to 1, back on the loop. */
  private glide = 1;
  private heldDistance = 0;
  private isHeld = false;
  private isPlaying = false;
  private readonly offset = new THREE.Vector3();
  private previous: null | number = null;
  /** The share of the loop that is behind us. */
  private progress = 0;
  private speed = 0;
  private readonly target = new THREE.Vector3();
  private targetHeight = 0;
  private zoom = 1;

  constructor(camera: THREE.PerspectiveCamera, controls: OrbitControls) {
    this.camera = camera;
    this.controls = controls;
    controls.addEventListener("start", () => {
      this.isHeld = true;
      this.heldDistance = controls.getDistance();
    });
    controls.addEventListener("end", () => {
      this.isHeld = false;
      this.zoom *= controls.getDistance() / this.heldDistance;
      if (this.isPlaying) this.depart();
    });
  }

  /** Moves the camera, and says whether there is more to come. */
  advance(now: number) {
    if (!this.isPlaying || this.isHeld) return false;
    // A slow frame, or a while in another tab, shouldn't make it leap.
    const seconds = Math.min((now - (this.previous ?? now)) / 1000, 0.1);
    this.previous = now;

    if (this.glide < 1) {
      this.glide = Math.min(1, this.glide + seconds / glideSeconds);
    } else {
      this.speed = Math.min(1, this.speed + seconds / speedUpSeconds);
      this.progress =
        (this.progress + (seconds * this.speed) / loopSeconds) % 1;
    }
    const catchUp = 1 - Math.exp(-3 * seconds);
    this.distance += (this.fittedDistance - this.distance) * catchUp;
    this.target.y += (this.targetHeight - this.target.y) * catchUp;

    this.updateAim();
    const { aim, camera, controls, from, glide } = this;
    controls.target.copy(this.target);
    if (glide < 1) {
      const share = THREE.MathUtils.smootherstep(glide, 0, 1);
      const turn =
        THREE.MathUtils.euclideanModulo(
          aim.theta - from.theta + Math.PI,
          2 * Math.PI,
        ) - Math.PI;
      aim.theta = from.theta + turn * share;
      aim.phi = THREE.MathUtils.lerp(from.phi, aim.phi, share);
      aim.radius = THREE.MathUtils.lerp(from.radius, aim.radius, share);
      controls.target.lerpVectors(this.fromTarget, this.target, share);
    }
    camera.position.setFromSpherical(aim).add(controls.target);
    camera.lookAt(controls.target);
    return true;
  }

  /**
   * Keeps everything in the picture all the way around. `tops` has the height
   * of the highest echo for each stretch of `binKm` away from the radar.
   */
  fit(tops: ArrayLike<number>, binKm: number, exaggeration: number) {
    this.targetHeight = middleKm * exaggeration;
    const slopeY = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const slopeX = slopeY * this.camera.aspect;
    let distance = 0;
    const include = (groundKm: number, height: number) => {
      const y = height - this.targetHeight;
      for (let tilt = 0; tilt <= 8; tilt++) {
        const angle = (tilt / 8) * lowestAngle;
        const sin = Math.sin(angle);
        const cos = Math.cos(angle);
        // The loop goes all the way around, so any echo can be on any side.
        for (let side = 0; side <= 12; side++) {
          const bearing = (side / 12) * Math.PI;
          const x = Math.sin(bearing) * groundKm;
          const z = Math.cos(bearing) * groundKm;
          distance = Math.max(
            distance,
            y * cos + z * sin + x / slopeX,
            y * cos + z * sin + Math.abs(y * sin - z * cos) / slopeY,
          );
        }
      }
    };
    include(mapRadiusKm, 0);
    for (let bin = 0; bin < tops.length; bin++) {
      if (tops[bin] > 0) include((bin + 1) * binKm, tops[bin] * exaggeration);
    }
    this.fittedDistance = Math.min(
      distance * margin,
      this.controls.maxDistance,
    );
    // Nothing to ease from until the tour has been somewhere.
    if (this.distance === 0 || !this.isPlaying) {
      this.distance = this.fittedDistance;
      this.target.y = this.targetHeight;
    }
  }

  pause() {
    this.isPlaying = false;
  }

  play() {
    this.isPlaying = true;
    this.depart();
  }

  /** Starts from wherever the camera is now. */
  private depart() {
    const { camera, controls, from } = this;
    this.offset.subVectors(camera.position, controls.target);
    from.setFromVector3(this.offset);
    this.fromTarget.copy(controls.target);

    // One update without damping uses up what is left of the last drag. That
    // moves the camera all at once, so put it back where it was.
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
    controls.target.copy(this.fromTarget);
    camera.position.addVectors(this.fromTarget, this.offset);
    camera.lookAt(this.fromTarget);

    this.previous = null;
    this.speed = 0;

    this.updateAim();
    const gap =
      this.offset.distanceTo(new THREE.Vector3().setFromSpherical(this.aim)) +
      controls.target.distanceTo(this.target);
    this.glide = gap < 1 ? 1 : 0;
  }

  private updateAim() {
    const { controls, progress } = this;
    const angle = progress * 2 * Math.PI;
    this.aim.set(
      THREE.MathUtils.clamp(
        this.distance * this.zoom,
        controls.minDistance,
        controls.maxDistance,
      ),
      Math.max(highestAngle, (lowestAngle * (1 - Math.cos(angle))) / 2),
      // Turns slowest near the top, where the map would only spin in place.
      angle - 0.7 * Math.sin(angle),
    );
  }
}
