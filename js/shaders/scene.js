/* Draws the whole scene: tunnel, barriers and ship. Its numbers come from render.js. */
import { EFFECTS } from "../trip.js";
export default /* glsl */ `#version 300 es
precision highp float;
precision highp int;
out vec4 frag;
uniform vec2 uRes, uCamXY, uBend, uShip;
uniform vec2 uTwin;   // the ship's second cube: how visible, how far from level with the first
uniform float uTime, uCam, uTrip, uHyper, uRoll, uDeep, uBulge, uFeed, uBlink, uHasPrev;
uniform vec4 uA[6];   // plain shape: type, angle, offset, size
uniform vec4 uB[6];   // wave: arms, winding, stripes along x, height
uniform vec4 uC[6];   // offsets of the three fields, how well it is turned
uniform vec4 uZ[6];   // distance, opacity, stripes along y, is next
uniform vec3 uTurn;   // direction of the slice, set by the left thumb
uniform vec3 uSpark;  // which way to turn, how brightly
uniform float uFx[${EFFECTS.length}];   // strength of each wall effect
uniform vec2 uV[16];  // ship vertices, already projected
uniform sampler2D uPrev;

const float PI = 3.14159265, TAU = 6.2831853, SHIP_Z = 3.1, THICK = .5;
${EFFECTS.map((name, i) => `const int ${name.toUpperCase()} = ${i};`).join(" ")}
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

/* ---- barriers: signed distance, negative = solid. The same maths as shapes.js. ---- */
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
  return s.w - min(length(q - vec2(s.z, 0.)), length(q + vec2(s.z, 0.)));
}
float slab(int i, vec2 p){
  float r2 = dot(p, p);
  if (r2 > 1.) p = mix(p, p/r2, uHyper);           // beyond the old wall, space turns inside out
  float f = uTurn.z*(shape(uA[i], p) + uC[i].z);
  vec4 w = uB[i];
  if (w.w > .001) {
    float r = length(p) + 1e-5, a = w.w*(w.x > .5 ? min(r*1.6, 1.) : 1.);
    float turn = w.y*r + w.z*p.x + uZ[i].z*p.y;
    if (w.x > .5) turn += w.x*atan(p.y, p.x);
    f += dot(uTurn.xy, a*vec2(cos(turn), sin(turn)) + uC[i].xy);
  }
  return f;
}

/* ---- wall materials ---- */
vec3 concrete(float th, float z, float foot){
  float at = abs(th), detail = 1./(1. + foot*14.);
  float n = noise(vec2(at*3., z*1.3))*.6 + noise(vec2(at*11., z*5.))*.4*detail;
  float s = uFx[MIRROR], m = 0.;
  if (s > .002) {                                  // stains fold into inkblots
    vec2 f = vec2(abs(fract(th/TAU*5. + .25) - .5)*4.4, abs(fract(z*.17) - .5)*5.);
    if (f.y > f.x) f = f.yx;
    m = smoothstep(.36, .62, noise(f*2.6 + uTime*.06)*.65 + noise(f*7. - uTime*.05)*.35*detail);
    s *= .35 + s;                                  // slow to start, as it shows easily
    n = mix(n, m, min(s*1.4, .9));
  }
  vec3 c = mix(vec3(.25,.285,.285), vec3(.5,.49,.45), n);
  c *= 1. + min(s*1.6, 1.)*(m*.8 - .42);
  s = uFx[SHEEN];
  if (s > .002) c *= mix(vec3(1.), pal(noise(vec2(at*1.3, z*.5 - uTime*.1))*1.1 + n*.25 + z*.02 + uTime*.05)*1.5 + .25, min(s*(.4 + s), .8));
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
  s = uFx[HALO];
  if (s > .002) col += s*1.5*pal(lt*2.2 - uTime*.12)*exp(-lt*2.6 - lz*lz*.25)*(.5 + .5*cos(lt*24. - uTime*1.6));
  s = uFx[EYES];
  if (s > .002) {                                  // here and there a stain opens and looks
    vec2 g = vec2(th/TAU*8., z*.4), id = floor(g), e = fract(g) - .5;
    float h = hash(id + 7.), open = s*(.55 + .45*sin(uTime*.6 + h*40.))*step(.45, h);
    e.y *= 1.5;
    float lid = open*.34*(1. - e.x*e.x*7.) - abs(e.y), r = length(e - vec2(.06*sin(uTime*.4 + h*20.), 0.));
    vec3 eye = mix(vec3(.62,.58,.5), mix(vec3(.3), pal(h + r*3.), .45)*.7, smoothstep(.15, .13, r));
    eye = mix(eye, vec3(.02), smoothstep(.07, .055, r));
    float soft = .012 + foot*.5;
    col *= 1. - .6*min(1., s*2.5)*smoothstep(.07, .0, abs(lid))*smoothstep(.04, .14, open)*step(abs(e.x), .378);
    col = mix(col, eye*(.25 + pool), smoothstep(-soft, soft, lid)*min(1., .3 + s*1.4)*detail);
  }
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

/* ---- form constants: the lattices and spirals nearly everyone sees, drawn over any wall ---- */
vec3 forms(vec3 col, float th, float z, float foot){
  float s = uFx[LATTICE], a = th/TAU;
  if (s > .002) {
    vec2 h = vec2(a, z/TAU)*14., k = vec2(1., 1.7320508);
    vec2 p = mod(h, k) - .5*k, q = mod(h - .5*k, k) - .5*k, g = abs(dot(p, p) < dot(q, q) ? p : q);
    float edge = .5 - max(g.x, dot(g, k*.5)), w = .035 + foot*3.;
    float line = smoothstep(w + .03, w*.4, edge)*exp(-foot*4.)*(.6 + .4*sin(z*.7 - uTime*1.3));
    col = mix(col, col*.35 + pal(z*.05 - uTime*.08 + .5)*.42, line*min(1., s*1.5));
  }
  s = uFx[SPIRAL];
  if (s > .002) {
    float u = abs(fract(a*7. + z*.13 - uTime*.07) - .5), v = abs(fract(a*7. - z*.13 - uTime*.05) - .5);
    float w = .02 + foot*2.5, line = max(smoothstep(w + .035, w*.3, u), .7*smoothstep(w + .035, w*.3, v))*exp(-foot*4.);
    col = mix(col, col*.35 + pal(a*2. + z*.04 + uTime*.06)*.42, line*min(1., s*1.5));
  }
  return col;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/min(uRes.x, uRes.y*.72);
  float px = 1./min(uRes.x, uRes.y*.72);
  vec2 d = rot(uRoll)*uv*.74;
  if (uFx[LENS] > .002) d *= 1. + uFx[LENS]*.2*sin(uTime*.8 - length(d)*5.);   // moves everything alike, so hits stay true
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
  float wz = Z + uCam, melt = uFx[FLOW], wave = uFx[RIPPLE], push = 0.;
  if (melt > .002) {
    float t = uTime;
    push = melt*.8*sin(th*4. + 1.5*sin(wz*.7 - t*.3) + t*.4);
    th += melt*.28*sin(wz*.9 + 1.6*sin(th*3. + t*.4) - t*.5);
    th = mod(th + PI, TAU) - PI;
  }
  if (wave > .002) { wave *= sin(Z*2.4 - uTime*2.2); push += wave*.45; }
  wz += push;
  float mask = 0.;
  vec3 J = vec3(0), C = vec3(0);
  if (uTrip > .001) J = jewel(th + twist, wz, foot, mask);
  float seep = uTrip;
  if (uTrip < .999) {
    C = concrete(th, zw + uCam + push, zw*zw*px*1.2);
    float n = noise(vec2(abs(th)*2.5, wz*.8))*.55 + mask*.9;
    seep = smoothstep(n - .22, n + .22, uTrip*1.5 - .25);
  }
  vec3 col = forms(mix(C, J, seep), th, wz, foot);
  col *= 1. + .55*wave;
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
  for (int i = 0; i < 6; i++){
    float zi = uZ[i].x, al = uZ[i].y;
    if (al < .004 || zi < .05 || tr < .02) continue;
    float vis = mix(step(zi, zw), 1., uHyper);
    if (vis < .01) continue;
    bool solid4 = uB[i].w > .001;                  // cold rim when badly turned, warm when the way is open
    vec3 mine = solid4 ? mix(COOL, WARM, uC[i].w) : vec3(1.,.8,.45);
    vec2 p = o + d*zi - b*zi*zi;
    float r = length(p);
    float outside = exp(-max(r - 1., 0.)*mix(0., 2.6, uHyper));
    al *= vis*outside;
    float dim = mix(exp(-zi*.035), exp(-zi*.02), uHyper);
    float sd = slab(i, p), aa = px*zi*1.3 + .002;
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
    if (solid4) face += mine*.16*next*smoothstep(.1, .0, abs(fract(sd*11.) - .5));   // contours, which slide as it turns
    face += mine*rim*(1.05 + .5*next);
    /* the thickness of the slab, traced sideways through the gap */
    float sideHit = 0., s = 0.;
    if (sd > 0.) {
      vec2 vv = d - 2.*b*zi; float vl = length(vv) + 1e-3, k = sd;
      for (int j = 0; j < 4; j++){
        s += k/vl; if (s > THICK) break;
        k = slab(i, p + vv*s)*.8;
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
  }
  col = acc + tr*col;

  /* the ship: a square, then a cube, then a second cube (teal) that comes out through the first */
  vec2 ps = o + d*SHIP_Z - b*SHIP_Z*SHIP_Z - uShip;
  float sl = length(ps);
  if (sl < .42) {
    vec3 m = vec3(1.);                               // distance to the first cube, the second, and the edges joining them
    int count = uTwin.x > .001 ? 16 : 8;
    for (int i = 0; i < count; i++) for (int k = 0; k < 4; k++){
      int j = i ^ (1 << k); if (j < i || j >= count) continue;
      vec2 e = uV[j] - uV[i], w = ps - uV[i];
      float q = length(w - e*clamp(dot(w, e)/(dot(e, e) + 1e-6), 0., 1.));
      if (k == 3) m.z = min(m.z, q); else if (i < 8) m.x = min(m.x, q); else m.y = min(m.y, q);
    }
    vec3 teal = mix(WARM, COOL, uTwin.y), on = vec3(1., uTwin.x, uTwin.y*.45);
    vec3 line = on*smoothstep(vec3(mix(.011, .007, uTwin.y)), vec3(.002), m), glow = on*exp(-m*mix(48., 95., uTwin.y))*.85;
    vec3 ship = max(vec3(line.x), mix(vec3(1.), COOL, .75*uTwin.y)*max(line.y, line.z));   // level cubes blend into one
    col *= 1. - .6*uBlink*smoothstep(.2, .06, sl);
    col += uBlink*(ship + max(WARM*glow.x, teal*max(glow.y, glow.z)) + WARM*exp(-sl*sl*110.)*mix(.35, .12, uTwin.y));
    vec2 to = ps - uSpark.xy*(.2 + .03*sin(uTime*5.));   // a spark on the side the left thumb should go
    col += uSpark.z*mix(COOL, vec3(1.), .4)*(exp(-dot(to, to)*2600.) + .3*exp(-dot(to, to)*350.));
  }
  frag = vec4(min(col, 1.), 1.);
}
`;
