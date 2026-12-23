/* The tunnel: concrete, road and lamps. Fills the screen and writes depth, so things can hide behind bends. */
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
/* up is the angle from the road, 0 to PI, and soft is how much of the wall a pixel covers. */
vec3 concrete(float up, float z, float soft){
  float at = abs(PI*.5 - up), detail = 1./(1. + soft*14.), along = z + uTravel;
  float n = noise(vec2(at*3., along*1.3))*.6 + noise(vec2(at*11., along*5.))*.4*detail;
  vec3 c = mix(vec3(.25,.285,.285), vec3(.5,.49,.45), n);
  c *= 1. - .65*smoothstep(.03 + soft, .0, .5 - abs(fract(along*.5) - .5))*detail;                   // joints across
  c *= 1. - .35*smoothstep(.485, .5, abs(fract((up - PI*.5)/TAU*10.) - .5))*detail;                  // and along
  c = mix(c, vec3(.13,.14,.145)*(.8 + .4*n), smoothstep(.707, .66, up));                             // the road
  c = mix(c, vec3(.75,.7,.55), smoothstep(.045, .03, up)*step(.5, fract(along*.25))*.8);             // and its dashes
  float lz = fromLamp(z), lamp = abs(PI - up - .5);
  float pool = exp(-lz*lz*.45)*(.28 + .72*smoothstep(-1., .9, -cos(up)));
  vec3 col = c*(vec3(.2,.25,.28) + vec3(1.5,1.04,.54)*pool);
  return col + vec3(1.,.74,.36)*1.5*smoothstep(.06, .035, lamp)*smoothstep(.85, .75, abs(lz));
}

void main(){
  vec2 d = look(gl_FragCoord.xy), p = uCam;
  float z = 0., B = length(uBend) + 1e-6;
  for (int i = 0; i < 16; i++){                      // walk to the wall with a step that can never overshoot
    p = uCam + d*z - uBend*z*z;
    float gap = 1. - length(p);
    if (gap < .003 || z > 70.) break;
    float v = length(d - 2.*uBend*z);
    z += 2.*gap/(v + sqrt(v*v + 4.*B*gap) + 1e-5);
  }
  z = min(z, 70.);
  float up = abs(atan(p.x, -p.y)), soft = z*z*1.2/UNIT;
  vec3 col = concrete(up, z, soft);

  /* studs mark how far up the wall the ship can go */
  float edge = uClimb.x + uClimb.y*(z - EYE) + .1, stud = abs(fract(z + uTravel) - .5);
  if (edge < PI) col += WARM*smoothstep(.022 + soft, .008, abs(up - edge))*smoothstep(.12 + soft*2., .08, stud)*exp(-max(z - EYE, 0.)*.16);
  /* the ship lights the wall under it */
  vec3 near = vec3(p - uShip.xy, (z - EYE - .25)*.55);
  col += (col*2.2 + .05)*WARM*uShip.z*exp(-dot(near, near)*11.);

  frag = vec4(min(mix(HAZE, col, fog(z)), 1.), 1.);
  gl_FragDepth = depthOf(z);
}
`;
