/* The ship: the glowing edges of a square that can rise into a cube. */
import { COMMON } from "./common.js";
export const SHIP_VERTEX = COMMON + /* glsl */ `
uniform vec2 uMiddle;   // on screen, in the same units as uCorners
out vec2 vAt;
void main(){
  vAt = (vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.)*.42;
  gl_Position = vec4((uMiddle + vAt)*UNIT*2./uRes, 2.*depthOf(EYE - .5) - 1., 1.);
}`;
export const SHIP_FRAGMENT = COMMON + /* glsl */ `
in vec2 vAt;
out vec4 frag;
uniform vec2 uCorners[8];   // from the middle. Bits of the number: right, up, ahead
uniform float uBlink;
void main(){
  float near = 1.;
  for (int i = 0; i < 8; i++) for (int k = 0; k < 3; k++){
    int j = i ^ (1 << k); if (j < i) continue;
    vec2 e = uCorners[j] - uCorners[i], w = vAt - uCorners[i];
    near = min(near, length(w - e*clamp(dot(w, e)/(dot(e, e) + 1e-6), 0., 1.)));
  }
  float r = length(vAt), edge = smoothstep(.42, .25, r);
  vec3 col = vec3(1.)*smoothstep(.005, .0012, near) + WARM*(exp(-near*110.)*.85 + .3*exp(-r*r*400.));
  frag = vec4(col, .6*smoothstep(.1, .03, r))*edge*uBlink;
}`;
