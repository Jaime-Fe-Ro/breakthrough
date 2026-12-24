/* A ball of light, added on top: lights to catch, and the lamps on things to avoid. */
import { COMMON } from "./common.js";
export default COMMON + /* glsl */ `
in vec2 vAt;
out vec4 frag;
uniform vec4 uGlow;   // colour, and how big the solid middle is
void main(){
  float r = length(vAt), core = smoothstep(uGlow.w, uGlow.w*.6, r);
  vec3 col = mix(uGlow.rgb, vec3(1.), core*.75)*core + uGlow.rgb*.6*exp(-r*r*7.);
  frag = vec4(col*smoothstep(1., .6, r)*step(.001, dot(uGlow.rgb, vec3(1.))), 0.);
}
`;
