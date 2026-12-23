/* Draws the whole scene: tunnel, barriers and ship. Its numbers come from render.js. */
export default /* glsl */ `#version 300 es
precision highp float;
precision highp int;
out vec4 frag;
uniform vec2 uRes, uCamXY, uBend, uShip;
uniform float uTime, uCam, uTrip, uHyper, uPhase, uRoll, uDeep, uBulge, uFeed, uBlink, uHasPrev;
uniform vec4 uA[6];   // slice at w=0: type, angle, offset, size
uniform vec4 uB[6];   // slice at w=1
uniform vec4 uZ[6];   // distance, opacity, has a second slice, is next
uniform vec2 uV[16];  // ship vertices, already projected
uniform sampler2D uPrev;

const float PI = 3.14159265, TAU = 6.2831853, SHIP_Z = 3.1, THICK = .5;
const vec3 WARM = vec3(1., .66, .2), COOL = vec3(.25, .95, .92);

mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
vec3 pal(float t){
  vec3 c = .5 + .5*cos(TAU*(t*vec3(1., 1., .85) + vec3(.02, .38, .6) + uDeep*vec3(.13, -.06, .27)));
  c = c*c*(1.6 - .6*c);
  c.b += .5*c.g*(1. - c.r);                        // lone green leans to turquoise
  c.g *= .55 + .4*max(c.r, c.b);                   // so no colour drowns the others
  return min(c, 1.);
}

/* ---- barriers: signed distance, negative = solid. Mirrored in JS. ---- */
float shape(vec4 s, vec2 p){
  int t = int(s.x + .5);
  float c = cos(s.y), n = sin(s.y);
  vec2 q = vec2(c*p.x + n*p.y, -n*p.x + c*p.y);
  if (t == 0) return q.x - s.z;
  if (t == 1) return abs(q.x - s.z) - s.w;
  if (t == 2) return s.w - length(q - vec2(s.z, 0.));
  if (t == 3) return min(abs(q.x), abs(q.y)) - s.w;
  if (t == 4) return length(q) - s.w;
  if (t == 5) return s.w - abs(q.x - s.z);
  if (t == 6) { float a = mod(atan(q.y, q.x) + PI/3., TAU/3.) - PI/3.; return length(q)*abs(sin(a)) - s.w; }
  if (t == 8) return s.w - min(length(q - vec2(s.z, 0.)), length(q + vec2(s.z, 0.)));
  return -.5;
}
float slab(int i, vec2 p, float w){
  float r2 = dot(p, p);
  if (r2 > 1.) p = mix(p, p/r2, uHyper);           // beyond the old wall, space turns inside out
  float a = shape(uA[i], p);
  if (uZ[i].z < .5 || w < .001) return a;
  return mix(a, shape(uB[i], p), w);
}

/* ---- wall materials ---- */
vec3 concrete(float th, float z, float foot){
  float at = abs(th), detail = 1./(1. + foot*14.);
  float n = noise(vec2(at*3., z*1.3))*.6 + noise(vec2(at*11., z*5.))*.4*detail;
  vec3 c = mix(vec3(.25,.285,.285), vec3(.5,.49,.45), n);
  float sz = .5 - abs(fract(z*.5) - .5);
  c *= 1. - .65*smoothstep(.03 + foot, .0, sz)*detail;
  float jt = abs(fract(th/TAU*10.) - .5);
  c *= 1. - .35*smoothstep(.485, .5, jt)*detail;
  float down = -sin(th);
  c = mix(c, vec3(.13,.14,.145)*(.8 + .4*n), smoothstep(.76, .79, down));
  c = mix(c, vec3(.75,.7,.55), smoothstep(.045, .03, abs(th + PI*.5))*step(.5, fract(z*.25))*.8);
  float lz = (fract(z*.25) - .5)*4., lt = abs(abs(th - PI*.5) - .5);
  float pool = exp(-lz*lz*.45)*(.28 + .72*smoothstep(-1., .9, sin(th)));
  vec3 col = c*(vec3(.2,.25,.28) + vec3(1.5,1.04,.54)*pool);
  col += vec3(1.,.74,.36)*1.5*smoothstep(.06,.035,lt)*smoothstep(.85,.75,abs(lz));
  return col;
}
vec3 jewel(float th, float z, float foot, out float mask){
  /* chrysanthemum: overlapping petals wrapped round the tube */
  float u = th/TAU*12., v = z*.85;
  float row = floor(v), fv = v - row;
  float xa = fract(u + .5*mod(row, 2.)) - .5, xb = fract(u + .5*mod(row + 1., 2.)) - .5;
  float da = length(vec2(xa, fv*.62)), db = length(vec2(xb, (1. - fv)*.62));
  float inA = step(da, .5), d = mix(db, da, inA), id = row + 1. - inA;
  mask = d;
  float detail = exp(-foot*5.);
  vec3 c = pal(id*.11 + d*.95 - uTime*.09);
  c *= .5 + .5*mix(1., smoothstep(.5, .4, d)*.8 + .45, detail);
  float ring = .5 + .5*cos(d*38. - uTime*2.2);
  c = mix(c, pal(id*.11 + .45 + d), ring*ring*.55*detail);
  /* eyes open in the petals once the trip is well under way */
  float eye = smoothstep(.55, .95, uTrip)*detail;
  c = mix(c, vec3(.03,.0,.07), eye*smoothstep(.135,.12,d));
  c = mix(c, vec3(1.,.96,.82), eye*smoothstep(.055,.04,d));
  /* filigree: mirrored folds */
  vec2 q = vec2(abs(fract(th/TAU*6.) - .5)*2., abs(fract(z*.21) - .5)*2.);
  float m = 1e3, e = 1.;
  mat2 r = rot(.6 + .35*sin(uTime*.13 + uDeep));
  for (int i = 0; i < 4; i++){
    q = abs(q*1.75 - vec2(.8,.72)); q = r*q; e *= 1.75;
    m = min(m, abs(min(abs(q.x), abs(q.y)))/e*4.);
  }
  float line = smoothstep(.13, .02, m)*detail;
  c = mix(c, pal(m*2. + z*.05 + .3)*1.35, line*(.35 + .45*sin(uTime*.17 + z*.03)*sin(uTime*.17 + z*.03)));
  return c*1.1;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/min(uRes.x, uRes.y*.72);
  float px = 1./min(uRes.x, uRes.y*.72);
  vec2 d = rot(uRoll)*uv*.74;
  float dl = length(d) + 1e-4;
  vec2 o = uCamXY, b = uBend;
  float B = length(b) + 1e-6;

  /* walk the ray to the (bending, breathing) wall with a step that can never overshoot */
  float zw = 0.; vec2 pw = o;
  for (int i = 0; i < 16; i++){
    pw = o + d*zw - b*zw*zw;
    float R = 1. + uBulge*(1. + sin(pw.x*4. + (zw + uCam)*.7)*sin(pw.y*4. - (zw + uCam)*.5 + uTime));
    float c = R - length(pw);
    if (c < .003 || zw > 70.) break;
    c *= mix(1., .7, step(.001, uBulge));
    float v = length(d - 2.*b*zw);
    zw += 2.*c/(v + sqrt(v*v + 4.*B*c) + 1e-5);
  }
  zw = min(zw, 70.);

  /* the tube unrolls onto the flat of the screen: perspective depth becomes log depth */
  float zFlat = -4.2*log(dl*1.4);
  float Z = mix(zw, zFlat, uHyper);
  vec2 dir = mix(normalize(pw + 1e-5), d/dl, uHyper);
  float th = atan(dir.y, dir.x);
  float twist = uHyper*.16*sin(uTime*.11)*zFlat + uTrip*.16*sin(Z*.28 - uTime*.6)*(1. - .5*uHyper);
  float foot = mix(zw*zw*px*1.2, 4.2*px/dl*1.5, uHyper);
  float wz = Z + uCam;
  float mask;
  vec3 J = vec3(0), C = vec3(0);
  if (uTrip > .001) J = jewel(th + twist, wz, foot, mask);
  float seep = uTrip;
  if (uTrip < .999) {
    C = concrete(th, zw + uCam, zw*zw*px*1.2);
    float n = noise(vec2(abs(th)*2.5, wz*.8))*.55 + mask*.9;
    seep = smoothstep(n - .22, n + .22, uTrip*1.5 - .25);
  }
  vec3 col = mix(C, J, seep);
  float fog = exp(-zw*.052);
  vec3 far = mix(vec3(.035,.045,.05), pal(uTime*.05 + .1)*.35, uTrip);
  col = mix(mix(far, col, fog), col*(.82 + .18*sin(zFlat*1.4 - uTime*1.6)), uHyper);
  /* the light at the end */
  col += mix(vec3(0), mix(vec3(1.,.93,.78), pal(uTime*.04), .35), uHyper)*exp(-dl*15.)*1.1;
  col *= mix(1., .95, uHyper);

  /* echo of the last frame, drifting outward */
  if (uHasPrev > .5 && uFeed > .001) {
    vec2 s = gl_FragCoord.xy/uRes - .5;
    vec3 e = texture(uPrev, rot(.004*uHyper)*s*.978 + .5).rgb;
    col = mix(col, e*.985, uFeed);
  }

  /* barriers, front to back */
  vec3 acc = vec3(0); float tr = 1.;
  vec3 mine = mix(WARM, COOL, uPhase), other = mix(COOL, WARM, uPhase);
  mine = mix(vec3(1.,.8,.45), mine, max(uTrip*.6, uHyper));
  for (int i = 0; i < 6; i++){
    float zi = uZ[i].x, al = uZ[i].y;
    if (al < .004 || zi < .05 || tr < .02) continue;
    float vis = mix(step(zi, zw), 1., uHyper);
    if (vis < .01) continue;
    vec2 p = o + d*zi - b*zi*zi;
    float r = length(p);
    float outside = exp(-max(r - 1., 0.)*mix(0., 2.6, uHyper));
    al *= vis*outside;
    float dim = mix(exp(-zi*.035), exp(-zi*.02), uHyper);
    float sd = slab(i, p, uPhase), aa = px*zi*1.3 + .002;
    float cover = smoothstep(aa, -aa, sd);
    float next = uZ[i].w;
    /* face */
    float str = step(.5, fract((p.x + p.y)*3.2));
    float band = smoothstep(-.17 - aa, -.17, sd)*smoothstep(-.035, -.05 - aa, sd);
    vec3 body = mix(vec3(.075,.085,.09), vec3(.025,.01,.05) + .1*pal(r*.8 - uTime*.1), uTrip);
    body *= .75 + .5*smoothstep(.42, .5, abs(fract(r*4.) - .5));
    vec3 hazard = mix(mix(vec3(.05), vec3(.92,.66,.1), str), mix(vec3(.03,.0,.06), pal(r*.6 + uTime*.12 + .1), str)*.8, uTrip);
    vec3 face = mix(body, hazard, band*.9);
    float rim = smoothstep(.034 + aa, .012, abs(sd + .018));
    face += mine*rim*(1.05 + .5*next);
    /* the thickness of the slab, traced sideways through the gap */
    float sideHit = 0., s = 0.;
    if (sd > 0.) {
      vec2 vv = d - 2.*b*zi; float vl = length(vv) + 1e-3, k = sd;
      for (int j = 0; j < 4; j++){
        s += k/vl; if (s > THICK) break;
        k = slab(i, p + vv*s, uPhase);
        if (k < .006) { sideHit = 1.; break; }
      }
      if (uHyper < .5 && zi + s > zw) sideHit = 0.;
    }
    vec3 side = mix(vec3(.16,.17,.17), pal(.2 + s*.8 + uTime*.1)*.4, uTrip)*(1. - s*1.1) + mine*.16;
    float solid = max(cover, sideHit*(1. - cover));
    vec3 cB = mix(side, face, cover)*dim;
    float alpha = solid*al*mix(1., .93, uHyper);
    acc += tr*alpha*cB;
    tr *= 1. - alpha;
    acc += tr*al*mine*exp(-max(sd, 0.)*26.)*(1. - cover)*(.18 + .3*next)*dim;
    /* the other slice of the same solid, one step away in w */
    if (uZ[i].z > .5 && r < 1.15) {
      float sg = slab(i, p, 1. - uPhase);
      float dash = smoothstep(.3, .4, abs(fract((atan(p.y, p.x) + r*1.5)*4.) - .5)*2.);
      float g = smoothstep(.02 + aa, .004, abs(sg))*dash + .1*smoothstep(0., .02, sg);
      acc += other*g*al*uHyper*(.35 + .5*next)*dim;
    }
  }
  col = acc + tr*col;

  /* the ship: a cube that turns out to have been a tesseract */
  vec2 ps = o + d*SHIP_Z - b*SHIP_Z*SHIP_Z - uShip;
  float sl = length(ps);
  if (sl < .42) {
    float m = 1.;
    for (int i = 0; i < 16; i++) for (int k = 0; k < 4; k++){
      int j = i ^ (1 << k); if (j < i) continue;
      vec2 e = uV[j] - uV[i], w = ps - uV[i];
      m = min(m, length(w - e*clamp(dot(w, e)/(dot(e, e) + 1e-6), 0., 1.)));
    }
    vec3 sc = mix(WARM, COOL, uPhase);
    col *= 1. - .6*uBlink*smoothstep(.2, .06, sl);
    col += uBlink*(vec3(1.)*smoothstep(.011, .003, m) + sc*exp(-m*48.)*.85 + sc*exp(-sl*sl*110.)*.35);
  }
  frag = vec4(min(col, 1.), 1.);
}
`;
