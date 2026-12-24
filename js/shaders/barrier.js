/* A barrier: dark, with a bright rim and lamps. One card across the tunnel, see-through at its gaps. */
import { THICK, VIEW } from "../config.js";
import { COMMON } from "./common.js";
/* Signed distance, negative = solid. The same maths as shapeSD() in shapes.js. s is type, angle, offset, size. */
export const SHAPE = /* glsl */ `
float shape(vec4 s, vec2 p){
  const float PI = 3.14159265;
  int t = int(s.x + .5);
  float c = cos(s.y), n = sin(s.y);
  vec2 q = vec2(c*p.x + n*p.y, -n*p.x + c*p.y);
  if (t == 0) return q.x - s.z;
  if (t == 1) return abs(q.x - s.z) - s.w;
  if (t == 2) return s.w - length(q - vec2(s.z, 0.));
  if (t == 3) return min(abs(q.x), abs(q.y)) - s.w;
  if (t == 4) return length(q) - s.w;
  if (t == 5) return s.w - abs(q.x - s.z);
  if (t == 6) { float third = PI*2./3., a = mod(atan(q.y, q.x) + third*.5, third) - third*.5; return length(q)*abs(sin(a)) - s.w; }
  return s.w - min(length(q - vec2(s.z, 0.)), length(q + vec2(s.z, 0.)));
}`;
export default COMMON + SHAPE + /* glsl */ `
in vec2 vAt;
out vec4 frag;
uniform vec4 uPlace, uShape;
uniform vec2 uState;   // opacity, is next
const float THICK = ${(THICK*VIEW).toFixed(3)};
void main(){
  vec2 p = vAt*uPlace.w, d = look(gl_FragCoord.xy);
  float z = uPlace.z, r = length(p), sd = shape(uShape, p), aa = z*1.3/UNIT + .002, dim = exp(-z*.02);
  vec3 mine = vec3(1.,.8,.45);
  float cover = smoothstep(aa, -aa, sd);

  vec3 face = vec3(.075,.085,.09)*(.75 + .5*smoothstep(.42, .5, abs(fract(r*4.) - .5)));
  float stripe = step(.5, fract((p.x + p.y)*3.2)), band = smoothstep(-.17 - aa, -.17, sd)*smoothstep(-.035, -.05 - aa, sd);
  face = mix(face, mix(vec3(.05), vec3(.92,.66,.1), stripe), band*.9);
  float lamp = length(vec2(r - .9, (fract(atan(p.y, p.x)/TAU*20.) - .5)*TAU*.9/20.));       // lamps round the outside
  face += LAMP*(smoothstep(.028 + aa, .012, lamp) + .6*exp(-lamp*lamp*220.));
  face += mine*smoothstep(.034 + aa, .012, abs(sd + .018))*(1.05 + .5*uState.y);

  /* the thickness of the slab, traced sideways through the gap */
  float side = 0., s = 0.;
  if (sd > 0.) {
    vec2 v = d - 2.*uBend*z; float k = sd, speed = length(v) + 1e-3;
    for (int i = 0; i < 4; i++){
      s += k/speed; if (s > THICK) break;
      vec2 q = p + v*s;
      if (dot(q, q) > 1.) break;                     // reached the tunnel wall first
      k = shape(uShape, q)*.8;
      if (k < .006) { side = 1.; break; }
    }
  }
  float solid = max(cover, side);
  vec3 col = mix(vec3(.16,.17,.17)*(1. - s*1.1) + mine*.16, face, cover)*dim*solid;
  col += mine*exp(-max(sd, 0.)*20.)*(1. - cover)*(.28 + .3*uState.y)*dim;
  frag = vec4(col, solid)*uState.x;
}
`;
