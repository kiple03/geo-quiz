import type { SheetPieces } from './sheetWorker';

/** Draws the printed globe with WebGL 2: a ball wrapped in the paper map (ADR 0077). */

const VERTEX = `#version 300 es
in vec2 corner;
out vec2 p;
void main() {
  p = corner;
  gl_Position = vec4(corner, 0., 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 p;
out vec4 color;
uniform sampler2D map;
uniform vec2 centre;
uniform float px, wide, night;
uniform vec4 ring;
uniform vec3 red;
const float PI = 3.14159265;
float noise(vec2 at) {
  vec3 q = fract(vec3(at.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec2 q = p * 1.012;
  float r = length(q);
  if (r > 1.012) discard;
  float z = sqrt(max(0., 1. - r * r));
  // Which place is here.
  float cl = cos(centre.y), sl = sin(centre.y);
  float up = q.y * cl + z * sl, front = z * cl - q.y * sl;
  float lat = asin(clamp(up, -1., 1.)), lon = centre.x + atan(q.x, front);
  float lod = max(0., log2(wide / (2. * PI) / (px * max(.35, z))) - .35);
  vec3 k = textureLod(map, vec2(lon / (2. * PI) + .5, .5 - lat / PI), lod).rgb;
  // The ring round the country just found.
  if (ring.w > 0.) {
    vec3 place = vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat));
    float away = abs(acos(clamp(dot(place, ring.xyz), -1., 1.)) - ring.w) * px;
    float line = max(1.3, px * .006);
    k = mix(k, red, 1. - smoothstep(line - .5, line + .8, away));
  }
  k *= 1. - (noise(floor(gl_FragCoord.xy * .8)) - .5) * .07;
  float light = dot(normalize(vec3(q, z)), normalize(vec3(-.42, .55, .75)));
  k *= mix(.52, 1.05, smoothstep(-.25, .8, light));
  k += (1. - night * .75) * vec3(1., .96, .86) * .08 * smoothstep(.72, 1., light);
  k *= mix(.72, 1., smoothstep(0., .42, z));
  float a = 1. - smoothstep(1. - 1.5 / px, 1. + .5 / px, r);
  color = vec4(k * a, a);
}`;

const SETTINGS: WebGLContextAttributes = { alpha: true, antialias: false, depth: false };
let able: boolean | null = null;

/** Whether the browser can: asked once, on a canvas of its own. */
export function canDrawBall(): boolean {
  if (able === null) {
    able = typeof Worker === 'function' && typeof OffscreenCanvas === 'function';
    if (able) {
      const gl = document.createElement('canvas').getContext('webgl2', SETTINGS);
      able = Number(gl?.getParameter(gl.MAX_TEXTURE_SIZE) ?? 0) >= 4096;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }
  return able;
}

/** Later than a check that went well: drawing failed all the same. */
export function giveUpBall() {
  able = false;
}

/** A phone's screen shows no more, and has less memory. */
export const sheetWidth = () => (Math.min(screen.width, screen.height) < 700 ? 2048 : 4096);

/** The ring round a place: how far from it, in radians. */
export interface Ring {
  at: readonly [lon: number, lat: number];
  radius: number;
}

const RAD = Math.PI / 180;

export class BallRenderer {
  readonly canvas = document.createElement('canvas');
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly places = new Map<string, WebGLUniformLocation | null>();
  private wide = 0;

  /** Throws if the browser can't after all. */
  constructor() {
    const gl = this.canvas.getContext('webgl2', SETTINGS);
    if (!gl) throw new Error('No WebGL 2');
    this.gl = gl;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const shaders = gl.getAttachedShaders(program) ?? [];
      throw new Error(`Globe shader: ${shaders.map((s) => gl.getShaderInfoLog(s)).join(' ')}`);
    }
    this.program = program;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    // One triangle over the whole canvas.
    gl.bufferData(gl.ARRAY_BUFFER, Float32Array.of(-1, -1, 3, -1, -1, 3), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  }

  private at(uniform: string) {
    if (!this.places.has(uniform)) {
      this.places.set(uniform, this.gl.getUniformLocation(this.program, uniform));
    }
    return this.places.get(uniform)!;
  }

  /** Puts printed pieces on the map, the first of them the whole of it. */
  load({ width, pieces }: SheetPieces) {
    const { gl } = this;
    if (this.wide !== width) {
      this.wide = width;
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texStorage2D(gl.TEXTURE_2D, Math.log2(width) + 1, gl.RGBA8, width, width / 2);
    }
    for (const { box, image } of pieces) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, box.x, box.y, gl.RGBA, gl.UNSIGNED_BYTE, image);
      image.close();
    }
    if (pieces.length > 0) gl.generateMipmap(gl.TEXTURE_2D);
  }

  get isReady() {
    return this.wide > 0;
  }

  /** Draws the ball facing `centre`, as large as the canvas is on screen. */
  draw(
    centre: readonly [number, number],
    { ring, red, night }: { ring: Ring | null; red: readonly number[]; night: boolean },
  ) {
    const { gl, canvas } = this;
    const size = Math.round(canvas.clientWidth * window.devicePixelRatio);
    if (!size || !this.isReady) return;
    if (canvas.width !== size) canvas.width = canvas.height = size;
    gl.viewport(0, 0, size, size);
    gl.uniform2f(this.at('centre'), centre[0] * RAD, centre[1] * RAD);
    gl.uniform1f(this.at('px'), size / 2);
    gl.uniform1f(this.at('wide'), this.wide);
    gl.uniform1f(this.at('night'), night ? 1 : 0);
    gl.uniform3f(this.at('red'), red[0], red[1], red[2]);
    const [lon, lat] = (ring?.at ?? [0, 0]).map((degrees) => degrees * RAD);
    const across = Math.cos(lat);
    gl.uniform4f(
      this.at('ring'),
      across * Math.cos(lon),
      across * Math.sin(lon),
      Math.sin(lat),
      ring?.radius ?? 0,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Gives its memory back: browsers keep only a few of these. */
  remove() {
    this.canvas.remove();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
