/* The small things on the wall: cones, drums, concrete blocks and ramps. One eight-sided solid, made here from
   vertex numbers: squared off for a block, drawn in at the top for a cone, down to the ground at one end for a ramp. */
import { COMMON } from "./common.js";
export const VERTICES = 72;
const SHARED = COMMON + /* glsl */ `
uniform vec4 uA;   // angle from the road, half-width, height, z
uniform vec3 uB;   // half-length, look, smashed 0 to 1
`;
export const BLOCK_VERTEX = SHARED + /* glsl */ `
out vec3 vPoint, vLocal;
void main(){
  int side = gl_VertexID/9, k = gl_VertexID%9;       // two triangles up the side, one on top
  float h = k == 2 || k > 3 ? 1. : 0., turn = float(side + (k == 1 || k == 2 || k == 4 || k == 7 ? 1 : 0))*PI*.25;
  vec2 c = k == 8 ? vec2(0.) : vec2(cos(turn), sin(turn));
  bool square = uB.y > 1.5, ramp = uB.y > 2.5;
  if (square) c /= max(max(abs(c.x), abs(c.y)), .5);
  float narrow = mix(1., uB.y < .5 ? .14 : ramp ? 1. : square ? .72 : .88, h)*(1. - .6*uB.z);
  vLocal = vec3(c, h);
  vec2 outward = vec2(sin(uA.x), -cos(uA.x)), along = vec2(cos(uA.x), sin(uA.x));
  float tall = h*(ramp ? .5 + .5*c.y : 1.);
  vPoint = vec3(outward*(1.02 - (tall*uA.z + uB.z*.5)) + along*c.x*uA.y*narrow, uA.w + c.y*uB.x*narrow);
  vPoint.xy = curl(vPoint.xy);
  gl_Position = project(vPoint);
}`;
export const BLOCK_FRAGMENT = SHARED + /* glsl */ `
in vec3 vPoint, vLocal;
out vec4 frag;
void main(){
  vec3 n = normalize(cross(dFdx(vPoint), dFdy(vPoint)));
  if (n.z > 0.) n = -n;                              // towards the camera
  float h = vLocal.z, lz = fromLamp(vPoint.z), pool = exp(-lz*lz*.45);
  if (uB.y > 2.5) {                                  // arrows that point the way, lit from inside
    float arrow = step(.5, fract(vLocal.y*1.1 + abs(vLocal.x)*.55 - .1)), side = smoothstep(.86, .92, abs(vLocal.x));
    vec3 ramp = h > .99 ? mix(vec3(.03,.06,.07), COOL*.95, max(arrow, side)) : vec3(.05,.12,.13);
    frag = vec4(mix(HAZE, ramp, pow(fog(vPoint.z), .4)), 1.);
    return;
  }
  vec3 c = vec3(.95,.27,.04), white = vec3(1.,.95,.85);
  if (uB.y < .5) c = mix(c, white, step(.34, h)*step(h, .56) + step(.7, h)*step(h, .82));
  else if (uB.y < 1.5) c = mix(c, white, step(.5, fract(h*2.5 + .1)));
  else {
    float stripe = step(.5, fract((vLocal.x*uA.y - h*uA.z)*9.));
    c = mix(vec3(.42,.42,.39), mix(vec3(.05), vec3(1.,.72,.1), stripe), step(.3, h)*step(h, .92));
  }
  c *= mix(.45, 1., smoothstep(.0, .12, h));         // sits on the ground
  vec2 inward = -normalize(vPoint.xy - vec2(0., 1./max(uCurl, .001) - 1.));
  float lit = .3 + .5*pool*(.4 + .6*max(dot(n.xy, inward), 0.)) + .55*max(-n.z, 0.)*exp(-max(vPoint.z - EYE, 0.)*.02);
  /* the paint is reflective, so it shows further off than the walls */
  vec3 col = c*lit*vec3(1.1,1.,.85) + WARM*.35*smoothstep(.93, 1., h);
  frag = vec4(min(mix(HAZE, col, sqrt(fog(vPoint.z))), 1.), 1.);
}`;
