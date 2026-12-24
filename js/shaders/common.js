/* What every scene shader shares: the camera, the bend of the tunnel and the light.
   A point is x, y across the tunnel and z, view units from the camera. Matches onScreen() in render.js. */
import { EYE } from "../config.js";
export const COMMON = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uRes, uCam, uBend;
uniform float uRoll, uTravel, uCurl;   // uCurl: 0 flat, 1 round
const float PI = 3.14159265, TAU = 6.2831853, EYE = ${EYE}, NEAR = .08, FAR = 80.;
const vec3 WARM = vec3(1., .66, .2), COOL = vec3(.25, .95, .92), HAZE = vec3(.035, .045, .05), LAMP = vec3(1., .2, .05);
#define UNIT min(uRes.x, uRes.y*.72)

mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
/* The direction a pixel looks in. The ray is then uCam + look*z - uBend*z*z. */
vec2 look(vec2 pixel){ return rot(uRoll)*(pixel - .5*uRes)/UNIT*.74; }
vec4 project(vec3 p){
  vec2 s = rot(-uRoll)*(p.xy - uCam + uBend*p.z*p.z)/.74*UNIT*2./uRes;
  return vec4(s, ((FAR + NEAR)*p.z - 2.*FAR*NEAR)/(FAR - NEAR), p.z);
}
/* Bends the round tunnel open. The same maths as curl() in config.js. */
vec2 curl(vec2 p){
  if (uCurl >= 1.) return p;
  float k = max(uCurl, .001), s = atan(p.x, -p.y), h = 1. - length(p), half_ = sin(k*s*.5);
  return vec2((1. - k*h)*sin(k*s)/k, -1. + h*cos(k*s) + 2.*half_*half_/k);
}
float depthOf(float z){ return (1./NEAR - 1./z)/(1./NEAR - 1./FAR); }
/* Lamps hang every four units. How far along from the nearest one, -2 to 2. */
float fromLamp(float z){ return (fract((z + uTravel)*.25) - .5)*4.; }
float fog(float z){ return exp(-z*.052); }
`;
/* Covers the screen with one triangle. */
export const FULL_SCREEN = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p*2. - 1., 0., 1.); }`;
/* A flat square facing the camera: uPlace is its x, y, z and half-size. */
export const CARD = COMMON + /* glsl */ `
uniform vec4 uPlace;
out vec2 vAt;   // -1 to 1 across the card
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.;
  gl_Position = project(vec3(uPlace.xy + vAt*uPlace.w, uPlace.z));
}`;
