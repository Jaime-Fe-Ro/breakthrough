/* The tunnel: concrete, road and lamps. Fills the screen and writes depth, so things can hide behind bends.
   The wall is part of a circle of radius 1/uCurl that touches the bottom of the road, so it can be opened out flat. */
import { COMMON } from "./common.js";
export default COMMON + /* glsl */ `
out vec4 frag;
uniform vec3 uShip;    // where it is, and how brightly it lights the wall
uniform vec2 uClimb;   // how high the ship can go: at the ship, and how much more per view unit ahead

float hash(vec2 p){ p = fract(p*vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
/* up is the distance round from the middle of the road, 0 to PI, soft is how much of the wall a pixel covers,
   and edge is where the road ends. */
vec3 concrete(float up, float z, float soft, float edge){
  float at = abs(PI*.5 - up), detail = 1./(1. + soft*14.), along = z + uTravel;
  float n = noise(vec2(at*3., along*1.3))*.6 + noise(vec2(at*11., along*5.))*.4*detail;
  vec3 c = mix(vec3(.25,.285,.285), vec3(.5,.49,.45), n);
  c *= 1. - .65*smoothstep(.03 + soft, .0, .5 - abs(fract(along*.5) - .5))*detail;                   // joints across
  c *= 1. - .35*smoothstep(.485, .5, abs(fract((up - PI*.5)/TAU*10.) - .5))*detail;                  // and along
  float climbed = smoothstep(.75, 1.6, edge);                         // up the wall it is lit more, and shows its joints
  vec3 road = vec3(.13,.14,.145)*(.8 + .4*n)*(1. + .35*climbed);
  road *= 1. - .55*climbed*smoothstep(.03 + soft, .0, .5 - abs(fract(along*.5) - .5))*detail;
  c = mix(c, road, smoothstep(edge + soft, edge - .045 - soft, up));   // the road, as far up as the ship can go
  c = mix(c, vec3(.75,.7,.55), smoothstep(.014 + soft, .008, abs(up - edge + .06))*.7*detail);        // and the line along its side
  c = mix(c, vec3(.75,.7,.55), smoothstep(.045, .03, up)*step(.5, fract(along*.25))*.8);             // and its dashes
  float lz = fromLamp(z), lamp = abs(PI - up - .5);
  float pool = exp(-lz*lz*.45)*(.28 + .72*smoothstep(-1., .9, -cos(up)));
  vec3 col = c*(vec3(.2,.25,.28) + vec3(1.5,1.04,.54)*pool);
  return col + vec3(1.,.74,.36)*1.5*smoothstep(.06, .035, lamp)*smoothstep(.85, .75, abs(lz));
}

void main(){
  vec2 d = look(gl_FragCoord.xy), p = uCam, q;
  float z = 0., B = length(uBend) + 1e-6, k = max(uCurl, .001);
  for (int i = 0; i < 16; i++){                      // walk to the wall with a step that can never overshoot
    p = uCam + d*z - uBend*z*z;
    q = vec2(p.x, p.y + 1.);                         // from the bottom of the road
    float bent = length(vec2(k*q.x, 1. - k*q.y)), gap = (2.*q.y - k*dot(q, q))/(1. + bent);
    if (gap < .003 || z > 70.) break;
    vec2 v = d - 2.*uBend*z;
    float towards = dot(v, vec2(-k*q.x, 1. - k*q.y));
    /* How fast a straight ray would close the gap, on average, until it hits. Never too slow a guess, and the
       bend adds at most B on top. */
    float rate = max(sqrt(towards*towards + k*dot(v, v)*gap*(1. + bent)) - towards, 0.)/(1. + bent);
    z += 2.*gap/(rate + sqrt(rate*rate + 4.*B*gap) + 1e-5);
  }
  z = min(z, 70.);
  p = uCam + d*z - uBend*z*z;
  float up = abs(atan(k*p.x, 1. - k*(p.y + 1.)))/k, soft = z*z*1.2/UNIT;
  float edge = uClimb.x + uClimb.y*(z - EYE) + .1;
  vec3 col = concrete(up, z, soft, edge);
  /* the ship lights the wall under it */
  vec3 near = vec3(p - uShip.xy, (z - EYE - .25)*.55);
  col += (col*2.2 + .05)*WARM*uShip.z*exp(-dot(near, near)*11.);

  col = mix(col, HAZE, smoothstep(PI - soft, PI + soft, up));   // past the edges of an open tunnel is the night
  frag = vec4(min(mix(HAZE, col, fog(z)), 1.), 1.);
  gl_FragDepth = depthOf(z);
}
`;
