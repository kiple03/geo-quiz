import type { GlobePictures } from './globePaintWorker';
import type { GlobeColors, Rgb } from './landLook';
import { DISC_VERTEX, LAND_FRAGMENT, LIGHT_FRAGMENT, LINE_FRAGMENT, LINE_VERTEX } from './shaders';
import { PIECE_ROWS, SOFT, STATES_WIDTH } from './textures';
import { clamp, type GlobeProjection } from '../globeView';

/** Draws the player's globe with WebGL 2 (ADR 0059). */

const SETTINGS: WebGLContextAttributes = { alpha: true, antialias: true, depth: false };
let able: boolean | null = null;
/** The widest picture the graphics card takes, px. */
let widest = STATES_WIDTH;

/** Whether the browser can: asked once, on a canvas of its own. */
export function canDrawGlobe(): boolean {
  if (able === null) {
    able = typeof Worker === 'function' && typeof OffscreenCanvas === 'function';
    if (able) {
      const gl = document.createElement('canvas').getContext('webgl2', SETTINGS);
      widest = Number(gl?.getParameter(gl.MAX_TEXTURE_SIZE) ?? 0);
      able = widest >= STATES_WIDTH;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }
  return able;
}

/** Later than a check that went well: drawing failed all the same. */
export function giveUpDrawing() {
  able = false;
}

/** How wide the colours' picture is: a phone's screen shows no more, and has less memory. */
export const colorsWidth = () =>
  Math.min(screen.width, screen.height) < 700 || widest < 8192 ? 4096 : 8192;

interface Program {
  program: WebGLProgram;
  at: (uniform: string) => WebGLUniformLocation | null;
}

interface Wrapping {
  texture: WebGLTexture;
  width: number;
}

const CORNERS = Float32Array.of(0, -1, 1, -1, 0, 1, 1, 1);
const DISC_CORNERS = Float32Array.of(-1, -1, 1, -1, -1, 1, 1, 1);

export class GlobeRenderer {
  readonly canvas = document.createElement('canvas');
  private readonly gl: WebGL2RenderingContext;
  private readonly land: Program;
  private readonly light: Program;
  private readonly lines: Program;
  private readonly disc: WebGLVertexArrayObject;
  private readonly pieces: WebGLVertexArrayObject;
  private readonly ends: WebGLBuffer;
  private readonly kinds: WebGLBuffer;
  private pieceCount = 0;
  private wrapping: { colors?: Wrapping; states?: Wrapping; soft?: Wrapping } = {};
  /** What is left to load, a picture a frame. */
  private waiting: { load: () => void; image?: ImageBitmap }[] = [];

  /** Throws if the browser can't after all. */
  constructor() {
    const gl = this.canvas.getContext('webgl2', SETTINGS);
    if (!gl) throw new Error('No WebGL 2');
    this.gl = gl;
    this.land = this.program(DISC_VERTEX, LAND_FRAGMENT);
    this.light = this.program(DISC_VERTEX, LIGHT_FRAGMENT);
    this.lines = this.program(LINE_VERTEX, LINE_FRAGMENT);
    this.disc = gl.createVertexArray();
    gl.bindVertexArray(this.disc);
    this.attribute(this.land, 'corner', this.buffer(DISC_CORNERS), { size: 2 });
    this.pieces = gl.createVertexArray();
    gl.bindVertexArray(this.pieces);
    this.attribute(this.lines, 'corner', this.buffer(CORNERS), { size: 2 });
    this.ends = this.buffer();
    this.attribute(this.lines, 'from', this.ends, { size: 3, stride: 24, each: true });
    this.attribute(this.lines, 'to', this.ends, { size: 3, stride: 24, start: 12, each: true });
    this.kinds = this.buffer();
    this.attribute(this.lines, 'kind', this.kinds, { size: 1, each: true });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  private program(vertex: string, fragment: string): Program {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    // Both use the same corners for the disc.
    gl.bindAttribLocation(program, 0, 'corner');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const shaders = gl.getAttachedShaders(program) ?? [];
      const why = shaders.map((shader) => gl.getShaderInfoLog(shader)).join(' ');
      throw new Error(`Globe shader: ${gl.getProgramInfoLog(program)} ${why}`);
    }
    const known = new Map<string, WebGLUniformLocation | null>();
    return {
      program,
      at: (uniform) => {
        if (!known.has(uniform)) known.set(uniform, gl.getUniformLocation(program, uniform));
        return known.get(uniform)!;
      },
    };
  }

  private buffer(data?: Float32Array<ArrayBuffer>): WebGLBuffer {
    const { gl } = this;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  }

  private attribute(
    { program }: Program,
    name: string,
    buffer: WebGLBuffer,
    {
      size,
      stride = 0,
      start = 0,
      each = false,
    }: {
      size: number;
      stride?: number;
      start?: number;
      /** One value for each piece of line, not each corner. */
      each?: boolean;
    },
  ) {
    const { gl } = this;
    const at = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, start);
    if (each) gl.vertexAttribDivisor(at, 1);
  }

  private texture(width: number, height: number, format: number, small: number): WebGLTexture {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const levels = small === gl.LINEAR ? 1 : Math.log2(width) + 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, width, height);
    return texture;
  }

  /**
   * Takes new pictures. `loadNext` loads them, one at a time: all at once would hold up the
   * page. The globe changes once they are all there.
   */
  load({ colors, states, soft, lines, kinds }: GlobePictures) {
    const { gl } = this;
    const next: { colors?: Wrapping; states?: Wrapping } = {};
    const wrap = (name: 'colors' | 'states', images: ImageBitmap[]) => {
      const { width } = images[0];
      images.forEach((image, i) =>
        this.waiting.push({
          image,
          load: () => {
            next[name] ??= {
              texture: this.texture(width, width / 2, gl.RGBA8, gl.LINEAR_MIPMAP_LINEAR),
              width,
            };
            gl.bindTexture(gl.TEXTURE_2D, next[name].texture);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, i * PIECE_ROWS, gl.RGBA, gl.UNSIGNED_BYTE, image);
          },
        }),
      );
      const shrink = () => {
        gl.bindTexture(gl.TEXTURE_2D, next[name]!.texture);
        gl.generateMipmap(gl.TEXTURE_2D);
      };
      this.waiting.push({ load: shrink });
    };
    if (colors) wrap('colors', colors);
    wrap('states', states);
    const show = () => {
      for (const name of ['colors', 'states'] as const) {
        if (!next[name]) continue;
        gl.deleteTexture(this.wrapping[name]?.texture ?? null);
        this.wrapping[name] = next[name];
      }
      if (soft) this.loadSoft(soft);
      if (lines) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.ends);
        gl.bufferData(gl.ARRAY_BUFFER, lines, gl.STATIC_DRAW);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.kinds);
      gl.bufferData(gl.ARRAY_BUFFER, kinds, gl.DYNAMIC_DRAW);
      this.pieceCount = kinds.length;
    };
    this.waiting.push({ load: show });
  }

  private loadSoft(soft: Uint8Array) {
    const { gl } = this;
    const { width, height } = SOFT;
    const texture = this.texture(width, height, gl.R8, gl.LINEAR);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RED, gl.UNSIGNED_BYTE, soft);
    this.wrapping.soft = { texture, width };
  }

  get isLoading() {
    return this.waiting.length > 0;
  }

  loadNext() {
    const next = this.waiting.shift();
    next?.load();
    next?.image?.close();
  }

  get isReady() {
    const { colors, states, soft } = this.wrapping;
    return Boolean(colors && states && soft);
  }

  resize(width: number, height: number) {
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  /** Draws the globe; `density` canvas px a screen px. Its size is the canvas's. */
  draw(
    { axes, zoom, radius, width, height, pxPerRadian }: GlobeProjection,
    colors: GlobeColors,
    { density, hatchAt }: { density: number; hatchAt: readonly [number, number] },
  ) {
    const { gl, wrapping } = this;
    if (!wrapping.colors || !wrapping.states || !wrapping.soft) return;
    const [east, north, front] = axes;
    const back = [...east, ...north, ...front];
    const turned = [0, 1, 2].flatMap((i) => [east[i], north[i], front[i]]);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const start = ({ program, at }: Program) => {
      gl.useProgram(program);
      gl.uniform2f(at('scale'), (2 * radius) / width, (2 * radius) / height);
      gl.uniform1f(at('px'), radius * density);
      gl.uniform1f(at('zoom'), zoom);
      gl.uniform1f(at('night'), colors.night ? 1 : 0);
      return at;
    };
    let at = start(this.land);
    gl.uniformMatrix3fv(at('back'), false, back);
    // The hatching goes along with the land in the middle; the canvas counts up from below.
    gl.uniform2f(at('hatchAt'), hatchAt[0] * density, -hatchAt[1] * density);
    gl.uniform1f(at('density'), density);
    /** How many of the picture's px go into one on screen, as a power of two. */
    const lod = (size: number) => Math.log2(size / (2 * Math.PI) / (pxPerRadian * density));
    (['colors', 'states', 'soft'] as const).forEach((name, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, wrapping[name]!.texture);
      gl.uniform1i(at(name), i);
    });
    // New pictures are loaded into the first.
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(at('colorsLod'), lod(wrapping.colors.width));
    gl.uniform1f(at('statesLod'), lod(wrapping.states.width));
    for (const name of ['sea', 'seaGlow', 'landGlow', 'ground', 'pencil'] as const) {
      gl.uniform3fv(at(name), colors[name]);
    }
    gl.bindVertexArray(this.disc);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    at = start(this.lines);
    gl.uniformMatrix3fv(at('turned'), false, turned);
    const thick = density * clamp(zoom, 1, 3) ** 0.4;
    // In the order of `LINE`.
    const looks: [Rgb, number, number][] = [
      [colors.grid, 0.2, 0.8 * density],
      [colors.ink, 0.95, 1.15 * thick],
      [colors.ink, 0.62, 0.75 * thick],
      [colors.ink, 0.5, 0.6 * thick],
    ];
    gl.uniform4fv(
      at('tints'),
      looks.flatMap(([color, opacity]) => [...color, opacity]),
    );
    gl.uniform1fv(
      at('widths'),
      looks.map(([, , line]) => line),
    );
    gl.bindVertexArray(this.pieces);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.pieceCount);

    start(this.light);
    gl.bindVertexArray(this.disc);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Gives its memory back: browsers keep only a few of these. */
  remove() {
    for (const { image } of this.waiting) image?.close();
    this.waiting = [];
    this.canvas.remove();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
