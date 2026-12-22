import type { MomentName } from "#/nexrad/records";
import type { Sweep, Volume } from "#/nexrad/volume";
import { beamWidthDegrees, effectiveEarthRadiusKm } from "#/nexrad/geometry";
import { toColorTable } from "./moments";

/** The corners of the canvas in the units of a projection. */
export type Extent = {
  bottom: number;
  left: number;
  right: number;
  top: number;
};

export type Projection =
  /** A vertical slice: km along the ground by km of height. */
  | { azimuth: number; fillGaps: boolean; kind: "slice" }
  /** From above: km east by km north. */
  | { elevationNumber: number; kind: "plan" }
  /** The data as recorded: degrees of azimuth by km of range. */
  | { elevationNumber: number; kind: "unrolled" };

const maxTilts = 32;
const maxRows = 720;

const vertexSource = `#version 300 es
out vec2 corner;
void main() {
  corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * No image of the radar is ever built. Each pixel works out which gate covers
 * it and looks that gate up in the raw data, so every zoom level is exact.
 */
const fragmentSource = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2DArray;

in vec2 corner;
out vec4 color;

uniform usampler2DArray gates;
uniform sampler2D colors;
uniform vec4 extent;
uniform int kind;
uniform int tilt;
uniform int tiltCount;
uniform float sliceAzimuth;
uniform bool fillGaps;
uniform vec2 gateLayout;
uniform vec4 tilts[${maxTilts}]; // elevation, layer, rows, gates

const float earth = ${effectiveEarthRadiusKm.toFixed(3)};
const float halfBeam = ${(beamWidthDegrees / 2).toFixed(4)};

uint gateAt(int index, float azimuth, float range) {
  vec4 info = tilts[index];
  float gate = (range - gateLayout.x) / gateLayout.y + 0.5;
  if (gate < 0.0 || gate >= info.w) return 0u;
  int row = int(floor(fract(azimuth / 360.0) * info.z));
  return texelFetch(gates, ivec3(int(gate), row, int(info.y)), 0).r;
}

void main() {
  vec2 point = mix(extent.xy, extent.zw, corner);
  uint code = 0u;

  if (kind == 0) {
    float ground = length(point);
    float angle = ground / earth;
    float range = earth * sin(angle) / cos(radians(tilts[tilt].x) + angle);
    code = gateAt(tilt, degrees(atan(point.x, point.y)), range);
  } else if (kind == 1) {
    code = gateAt(tilt, point.x, point.y);
  } else if (point.y >= 0.0) {
    float angle = abs(point.x) / earth;
    float radius = earth + point.y;
    vec2 offset = vec2(radius * sin(angle), radius * cos(angle) - earth);
    float elevation = degrees(atan(offset.y, offset.x));
    int nearest = 0;
    float best = 1e9;
    for (int i = 0; i < tiltCount; i++) {
      float distance = abs(tilts[i].x - elevation);
      if (distance < best) { best = distance; nearest = i; }
    }
    bool inside = elevation > tilts[0].x - halfBeam
      && elevation < tilts[max(tiltCount - 1, 0)].x + halfBeam;
    if (tiltCount > 0 && (best <= halfBeam || (fillGaps && inside))) {
      float azimuth = sliceAzimuth + (point.x < 0.0 ? 180.0 : 0.0);
      code = gateAt(nearest, azimuth, length(offset));
    }
  }

  color = texelFetch(colors, ivec2(int(code), 0), 0);
}`;

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Couldn’t create a shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? "Shader error");
  }
  return shader;
}

export class GateRenderer {
  private capacity = 0;
  private colorKey = "";
  private readonly colorTexture: WebGLTexture;
  private gateTexture: null | WebGLTexture = null;
  private readonly gl: WebGL2RenderingContext;
  private layers = new Map<Sweep, { layer: number; uploaded: string }>();
  private moment: MomentName | null = null;
  private readonly program: WebGLProgram;
  private readonly uniforms = new Map<string, null | WebGLUniformLocation>();
  private volume: null | Volume = null;
  private width = 0;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      depth: false,
      premultipliedAlpha: true,
    });
    if (!gl) throw new Error("This browser can’t draw with WebGL 2");
    this.gl = gl;

    this.program = gl.createProgram();
    gl.attachShader(this.program, compile(gl, gl.VERTEX_SHADER, vertexSource));
    gl.attachShader(
      this.program,
      compile(gl, gl.FRAGMENT_SHADER, fragmentSource),
    );
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(this.program) ?? "Shader error");
    }
    gl.useProgram(this.program);
    gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    this.colorTexture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.colorTexture);
    this.setNearest(gl.TEXTURE_2D);
    gl.uniform1i(this.uniform("gates"), 0);
    gl.uniform1i(this.uniform("colors"), 1);
  }

  dispose() {
    this.gl.deleteTexture(this.gateTexture);
    this.gl.deleteTexture(this.colorTexture);
    this.gl.deleteProgram(this.program);
  }

  draw(options: {
    extent: Extent;
    moment: MomentName;
    projection: Projection;
    volume: Volume;
  }) {
    const { extent, moment, projection, volume } = options;
    const { gl } = this;
    const { height, width } = gl.canvas;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const tilts = volume.tilts(moment).slice(0, maxTilts);
    if (tilts.length === 0) return;
    this.upload(volume, moment, tilts);

    const layout = tilts[0].moments[moment];
    if (!layout) return;
    const info = new Float32Array(maxTilts * 4);
    for (const [index, sweep] of tilts.entries()) {
      info.set(
        [
          sweep.elevationDegrees,
          this.layers.get(sweep)?.layer ?? 0,
          sweep.rowCount,
          sweep.moments[moment]?.gateCount ?? 0,
        ],
        index * 4,
      );
    }

    gl.uniform4fv(this.uniform("tilts"), info);
    gl.uniform1i(this.uniform("tiltCount"), tilts.length);
    gl.uniform2f(
      this.uniform("gateLayout"),
      layout.firstGateKm,
      layout.gateSizeKm,
    );
    gl.uniform4f(
      this.uniform("extent"),
      extent.left,
      extent.bottom,
      extent.right,
      extent.top,
    );

    if (projection.kind === "slice") {
      gl.uniform1i(this.uniform("kind"), 2);
      gl.uniform1f(this.uniform("sliceAzimuth"), projection.azimuth);
      gl.uniform1i(this.uniform("fillGaps"), projection.fillGaps ? 1 : 0);
    } else {
      const tilt = tilts.findIndex(
        ({ elevationNumber }) => elevationNumber === projection.elevationNumber,
      );
      if (tilt === -1) return;
      gl.uniform1i(this.uniform("kind"), projection.kind === "plan" ? 0 : 1);
      gl.uniform1i(this.uniform("tilt"), tilt);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private setNearest(target: number) {
    const { gl } = this;
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private uniform(name: string) {
    const known = this.uniforms.get(name);
    if (known !== undefined) return known;
    const location = this.gl.getUniformLocation(this.program, name);
    this.uniforms.set(name, location);
    return location;
  }

  /** Sends only the sweeps that changed since the last frame to the GPU. */
  private upload(volume: Volume, moment: MomentName, tilts: Sweep[]) {
    const { gl } = this;
    const width = Math.max(
      ...tilts.map((sweep) => sweep.moments[moment]?.gateCount ?? 0),
    );
    if (
      this.volume !== volume ||
      this.moment !== moment ||
      this.width < width ||
      this.capacity < tilts.length
    ) {
      gl.deleteTexture(this.gateTexture);
      this.gateTexture = gl.createTexture();
      this.capacity = Math.min(maxTilts, Math.max(8, tilts.length * 2));
      this.width = width;
      this.volume = volume;
      this.moment = moment;
      this.layers = new Map();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.gateTexture);
      this.setNearest(gl.TEXTURE_2D_ARRAY);
      gl.texStorage3D(
        gl.TEXTURE_2D_ARRAY,
        1,
        gl.R8UI,
        width,
        maxRows,
        this.capacity,
      );
    }

    gl.activeTexture(gl.TEXTURE0);
    for (const sweep of tilts) {
      const data = sweep.moments[moment];
      if (!data) continue;
      const entry = this.layers.get(sweep) ?? {
        layer: this.layers.size,
        uploaded: "",
      };
      this.layers.set(sweep, entry);
      let rows = 0;
      for (const filled of sweep.filled) rows += filled;
      const state = `${rows}:${data.gateCount}`;
      if (entry.uploaded === state) continue;
      entry.uploaded = state;
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        0,
        0,
        0,
        entry.layer,
        data.gateCount,
        sweep.rowCount,
        1,
        gl.RED_INTEGER,
        gl.UNSIGNED_BYTE,
        data.codes,
      );
    }

    const layout = tilts[0].moments[moment];
    if (!layout) return;
    const colorKey = `${moment}:${layout.scale}:${layout.offset}`;
    if (this.colorKey === colorKey) return;
    this.colorKey = colorKey;
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      256,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      toColorTable(moment, layout),
    );
  }
}
