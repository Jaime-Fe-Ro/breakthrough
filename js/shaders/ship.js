/* The ship: the glowing edges of a square that can rise into a cube. Each side fills from the middle as
   lights are caught: with light at first, and with the print on the tab once that has been taken. */
import { COMMON } from "./common.js";
import { BLOTTER } from "./tab.js";
export const SHIP_VERTEX = COMMON + /* glsl */ `
uniform vec2 uMiddle;   // on screen, in the same units as uCorners
out vec2 vAt;
void main(){
  vAt = (vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.)*.42;
  gl_Position = vec4((uMiddle + vAt)*UNIT*2./uRes, 2.*depthOf(EYE - .5) - 1., 1.);
}`;
export const SHIP_FRAGMENT = COMMON + BLOTTER + /* glsl */ `
in vec2 vAt;
out vec4 frag;
uniform vec2 uCorners[8];   // from the middle. Bits of the number: right, up, ahead
uniform vec4 uState;        // how visible, how full, has the tab, warning that it is not full yet
void main(){
  float near = 1.;
  for (int i = 0; i < 8; i++) for (int k = 0; k < 3; k++){
    int j = i ^ (1 << k); if (j < i) continue;
    vec2 e = uCorners[j] - uCorners[i], w = vAt - uCorners[i];
    near = min(near, length(w - e*clamp(dot(w, e)/(dot(e, e) + 1e-6), 0., 1.)));
  }
  /* the sides that face the camera */
  vec4 side = vec4(0.);
  float size = sqrt(uState.y);
  for (int f = 0; f < 6; f++){
    int k = f/2, s = f%2, b1 = 1 << ((k + 1)%3), b2 = 1 << ((k + 2)%3), o = s << k;
    vec2 A = uCorners[o], B = uCorners[o | b1], C = uCorners[o | b2], D = uCorners[o | b1 | b2];
    vec2 u = (B - A + D - C)*.25, v = (C - A + D - B)*.25, w = vAt - (A + B + C + D)*.25;
    float area = u.x*v.y - u.y*v.x;
    vec2 q = vec2(w.x*v.y - w.y*v.x, u.x*w.y - u.y*w.x)/(abs(area) < 1e-5 ? 1. : area);
    float r = max(abs(q.x), abs(q.y)), soft = fwidth(r) + .001;
    vec3 print = mix(vec3(1.,.8,.45), blotter(q), uState.z)*(k == 1 ? 1. : k == 0 ? .7 : .85);
    if ((s == 1 ? area : -area) > -2e-5) continue;
    float inside = smoothstep(1. + soft, 1. - soft, r), full = inside*smoothstep(size + soft, size - soft, r)*step(.001, size);
    side = vec4(mix(vec3(1.,.12,.05)*uState.w*.8, print, full)*inside, inside*max(full, .6));
  }
  float r = length(vAt), edge = smoothstep(.42, .25, r);
  vec3 col = side.rgb + vec3(1.)*smoothstep(.005, .0012, near) + WARM*(exp(-near*110.)*.85 + (.3 + .25*uState.y)*exp(-r*r*(400. - 250.*uState.y)))*(1. - side.a*.75);
  frag = vec4(col, max(side.a, .6*smoothstep(.1, .03, r)))*edge*uState.x;
}`;
