/* The acid tab: a square of blotting paper with a printed flower. BLOTTER is the print, which the ship also
   wears once it has been taken. */
import { COMMON } from "./common.js";
export const BLOTTER = /* glsl */ `
vec3 blotter(vec2 q){   // q is -1 to 1 across the square
  float r = length(q), wave = cos(atan(q.y, q.x)*8.), soft = fwidth(r) + .01;
  vec3 c = vec3(.97,.91,.78);
  c = mix(c, vec3(.95,.55,.1), smoothstep(soft, -soft, length(abs(q) - 1.) - .3));
  c = mix(c, vec3(.05,.55,.56), smoothstep(soft, -soft, r - .8 - .11*wave));
  c = mix(c, vec3(.86,.1,.4), smoothstep(soft, -soft, r - .62 + .15*wave));
  c = mix(c, vec3(1.,.74,.12), smoothstep(soft, -soft, r - .4 - .07*wave));
  c = mix(c, vec3(.2,.1,.45), smoothstep(soft, -soft, r - .25));
  return mix(c, vec3(.97,.91,.78), smoothstep(soft, -soft, r - .11));
}`;
export const TAB_VERTEX = COMMON + /* glsl */ `
uniform vec4 uPlace;   // x, y, z and half-size
uniform float uLean;   // angle round the tunnel
out vec2 vAt;
void main(){           // lies back on the road, tilted enough to be read
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.;
  vec2 along = vec2(cos(uLean), sin(uLean)), up = vec2(-along.y, along.x);
  gl_Position = project(vec3(uPlace.xy + (along*vAt.x + up*vAt.y*.62)*uPlace.w, uPlace.z + vAt.y*uPlace.w*.78));
}`;
export const TAB_FRAGMENT = COMMON + BLOTTER + /* glsl */ `
in vec2 vAt;
out vec4 frag;
void main(){
  vec2 e = abs(vAt), hole = vec2(abs(fract((e.x > e.y ? vAt.y : vAt.x)*4.) - .5)/4., 1. - max(e.x, e.y));
  if (length(hole) < .055) discard;                  // torn along the perforations
  frag = vec4(blotter(vAt*1.12), 1.);
}`;
