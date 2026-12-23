/** The globe's shaders (ADR 0059): a disc wrapped in flat pictures, the lines, and the light. */

/** The disc's box, a little larger than the globe. */
export const DISC_VERTEX = `#version 300 es
in vec2 corner;
out vec2 p;
uniform vec2 scale;
void main() {
  p = corner * 1.02;
  gl_Position = vec4(p * scale, 0., 1.);
}`;

export const LAND_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 p;
out vec4 color;
uniform mat3 back;
uniform vec2 hatchAt;
uniform float px, colorsLod, statesLod, density, night, zoom;
uniform sampler2D colors, states, soft;
uniform vec3 sea, seaGlow, landGlow, ground, pencil;
const float PI = 3.14159265;
void main() {
  float r = length(p);
  if (r > 1.) discard;
  // Which place is here: the zoom stretches the angles from the middle.
  float angle = asin(r) / zoom;
  vec3 at = back * vec3(r > 1e-5 ? p / r * sin(angle) : p, cos(angle));
  vec2 uv = vec2(atan(at.y, at.x) / (2. * PI) + .5, .5 - asin(clamp(at.z, -1., 1.)) / PI);
  // Coarser towards the edge, where the land is foreshortened.
  float slant = log2(1. / max(sqrt(1. - r * r), .12)) * .7;
  vec3 state = textureLod(states, uv, max(0., statesLod + slant)).rgb;
  float near = textureLod(soft, uv, 0.).r;
  float land = clamp(state.r + state.g + state.b, 0., 1.);
  vec3 water = mix(sea, seaGlow, (1. - exp(-4.2 * near)) * mix(.62, .42, night));
  // Pencil strokes, not quite straight, that keep their size on screen.
  vec2 s = (gl_FragCoord.xy - hatchAt) / density;
  float across = dot(s, vec2(-.616, .788));
  across += .35 * sin(dot(s, vec2(.788, .616)) * .09 + floor(across / 3.6) * 2.1);
  float stroke = abs(fract(across / 3.6) - .5) * 3.6;
  vec3 hatched = mix(ground, pencil, .8 * smoothstep(1.25, 1.65, stroke));
  vec3 tint = textureLod(colors, uv, max(0., colorsLod + slant)).rgb;
  vec3 paint = (tint * state.b + hatched * state.g + ground * state.r) / max(land, .001);
  paint = mix(paint, landGlow, .26 * (1. - smoothstep(.45, 1., near)));
  color = vec4(mix(water, paint, smoothstep(.25, .75, land)), 1.) * smoothstep(1., 1. - 1.5 / px, r);
}`;

/** Light from the upper left, and the paper's grain. */
export const LIGHT_FRAGMENT = `#version 300 es
precision highp float;
in vec2 p;
out vec4 color;
uniform float px, night;
float noise(vec2 at) {
  vec3 q = fract(vec3(at.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  float r = length(p);
  if (r > 1.) discard;
  float light = dot(vec3(p, sqrt(1. - r * r)), normalize(vec3(-.42, .5, .76)));
  float shade = smoothstep(.62, -.25, light) * .39;
  float shine = smoothstep(.72, 1., light) * mix(.16, .07, night);
  float grain = (noise(floor(gl_FragCoord.xy * .7)) - .5) * .05;
  vec3 c = (night > .5 ? vec3(0.) : vec3(.16, .13, .12)) * shade;
  float a = shade;
  c = mix(c, vec3(1., .97, .88), shine);
  a += (1. - a) * shine;
  c = grain > 0. ? c + grain * (1. - c) : c * (1. + grain);
  a += (1. - a) * abs(grain);
  color = vec4(c, a) * smoothstep(1., 1. - 1.5 / px, r);
}`;

/** One instance is a piece of a line, from "from" to "to" on the sphere. */
export const LINE_VERTEX = `#version 300 es
in vec2 corner;
in vec3 from, to;
in float kind;
out vec4 tint;
out float side;
uniform mat3 turned;
uniform vec2 scale;
uniform float px, zoom;
uniform vec4 tints[4];
uniform float widths[4];
vec3 stretch(vec3 v) {
  if (zoom <= 1.) return v;
  float away = length(v.xy), angle = atan(away, v.z) * zoom;
  if (angle > 1.5708) return vec3(0., 0., -1.);
  return vec3(away > 1e-7 ? v.xy / away * sin(angle) : v.xy, cos(angle));
}
void main() {
  vec3 a = stretch(turned * from), b = stretch(turned * to);
  int which = int(kind + .5);
  float width = widths[which], depth = min(a.z, b.z);
  vec2 way = b.xy - a.xy;
  float far = length(way);
  vec2 along = far > 1e-7 ? way / far : vec2(1., 0.), beside = vec2(-along.y, along.x);
  float half_ = width * .5 + .5;
  vec2 at = mix(a.xy, b.xy, corner.x) + (beside * corner.y + along * (corner.x - .5)) * half_ / px;
  side = corner.y * half_;
  tint = tints[which];
  // Gone before the horizon; a line thinner than a pixel is fainter instead.
  tint.a *= smoothstep(0., .12, depth) * min(1., width);
  gl_Position = depth < 0. ? vec4(2., 2., 0., 1.) : vec4(at * scale, 0., 1.);
}`;

export const LINE_FRAGMENT = `#version 300 es
precision highp float;
in vec4 tint;
in float side;
out vec4 color;
void main() {
  float a = tint.a * clamp(1.3 - abs(side) * .55, 0., 1.);
  color = vec4(tint.rgb * a, a);
}`;
