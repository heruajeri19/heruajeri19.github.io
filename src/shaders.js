/* shaders.js — program kecil yang berjalan di GPU */

// Simplex noise 3D (Ian McEwan / Stefan Gustavson, lisensi MIT).
export const NOISE_GLSL = /* glsl */ `
  vec3 mod289(vec3 x){return x - floor(x * (1.0 / 289.0)) * 289.0;}
  vec4 mod289(vec4 x){return x - floor(x * (1.0 / 289.0)) * 289.0;}
  vec4 permute(vec4 x){return mod289(((x * 34.0) + 10.0) * x);}
  vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}

  float snoise(vec3 v){
    const vec2 C = vec2(1.0/6.0, 1.0/3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.5 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 105.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }
`;

/* Layar TV: aliran noise berwarna aksen + riak yang mengikuti kursor */
export const SCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SCREEN_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uGlow;     // kecerahan layar (0 = mati)
  uniform float uHover;    // 0..1 kursor sedang di atas layar
  uniform vec2  uMouse;    // posisi kursor pada layar (uv 0..1)
  uniform vec3  uAccent;
  uniform vec3  uAccent2;
  uniform vec3  uDark;
  uniform float uScan;     // 0 = tanpa garis pindai (tema soft)
  uniform float uScale;    // skala noise
  uniform float uRipple;   // kekuatan riak kursor
  varying vec2 vUv;

  ${NOISE_GLSL}

  void main() {
    vec2 asp = vec2(1.8, 1.0);
    vec2 p = vUv * asp;
    vec2 m = uMouse * asp;

    float d = distance(p, m);
    float ripple = sin(d * 30.0 - uTime * 4.0) * exp(-d * 3.2) * uHover * uRipple;

    float n  = snoise(vec3(p * 2.0 * uScale, uTime * 0.22));
    float n2 = snoise(vec3(p * 5.5 * uScale + 10.0, uTime * 0.38));
    float v = n * 0.62 + n2 * 0.22 + ripple * 0.7;

    float k = smoothstep(-0.35, 0.95, v);
    vec3 hue = mix(uAccent, uAccent2, smoothstep(-0.3, 0.7, n2 + n * 0.4));
    vec3 col = mix(uDark, hue, k * uGlow);

    // cahaya lembut di bawah kursor
    col += uAccent * exp(-d * 5.5) * uHover * 0.55;

    // garis pindai tipis + vignette
    col *= 1.0 - uScan * 0.07 + uScan * 0.07 * sin(vUv.y * 520.0);
    float vig = smoothstep(0.95, 0.25, distance(vUv, vec2(0.5)));
    col *= mix(0.55, 1.0, vig);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
