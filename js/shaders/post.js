/* Final pass: colour split, hit tint, vignette, grain and fades. */
export default /* glsl */ `#version 300 es
precision highp float;
out vec4 frag;
uniform sampler2D uTex; uniform vec2 uRes; uniform float uSplit, uHit, uTime, uFade;
void main(){
  vec2 s = gl_FragCoord.xy/uRes, c = s - .5;
  vec2 k = c*uSplit*dot(c, c)*4.;
  vec3 col = vec3(texture(uTex, s + k).r, texture(uTex, s).g, texture(uTex, s - k).b);
  float g = dot(col, vec3(.3,.59,.11));
  col = mix(col, vec3(g)*vec3(1.05,.55,.45), uHit*.75);
  col *= 1. - .75*smoothstep(.3, .95, length(c*vec2(1.05,.95)));
  col += (fract(sin(dot(gl_FragCoord.xy + fract(uTime)*61., vec2(12.99,78.23)))*43758.5) - .5)*.03;
  frag = vec4(col*uFade, 1.);
}
`;
