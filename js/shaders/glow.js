/* Things made of light, added on top: lights to catch, and the key. */
import { COMMON } from "./common.js";
export default COMMON + /* glsl */ `
in vec2 vAt;
out vec4 frag;
uniform vec3 uGlow;   // is the key, brightness, how it is turned
float box(vec2 p, vec2 b){ vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
void main(){
  float edge = smoothstep(1., .6, length(vAt));
  vec3 col;
  if (uGlow.x < .5) {
    float d = abs(vAt.x) + abs(vAt.y);
    col = mix(WARM, vec3(1.), smoothstep(.3, .1, d))*(smoothstep(.34, .22, d) + .5*exp(-d*d*9.));
  } else {
    float turn = cos(uGlow.z);
    vec2 p = vec2(vAt.x/(turn < 0. ? min(turn, -.4) : max(turn, .4)), vAt.y);   // spins, but never goes edge-on
    float d = abs(length(p - vec2(0., .34)) - .19) - .055;                       // a ring, a shaft and two teeth
    d = min(d, box(p + vec2(0., .2), vec2(.05, .34)));
    d = min(d, min(box(p - vec2(.13, -.48), vec2(.1, .05)), box(p - vec2(.11, -.3), vec2(.08, .05))));
    col = mix(COOL, vec3(1.), smoothstep(.02, -.04, d))*smoothstep(.03, -.01, d) + COOL*(.5*exp(-max(d, 0.)*8.) + .22*exp(-dot(vAt, vAt)*4.));
  }
  frag = vec4(col*edge*uGlow.y, 0.);
}
`;
