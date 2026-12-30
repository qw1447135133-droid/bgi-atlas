// ───────────────────────────── final grade ─────────────────────────────
// postprocessing Effect: chromatic aberration + digital tear (UV), tone
// mapping, paper composite through alpha, cyclorama falloff, fibre mottling,
// film grain, vignette.  Works in and returns display (sRGB) values.

export const gradeFragment = /* glsl */ `
uniform float uTime;
uniform bool uExhibit;
uniform float uGlitch;
uniform float uAberration;
uniform float uVignette;
uniform float uDenied;
uniform float uStandby;
uniform float uExposure;
uniform vec2 uCentre;
uniform vec3 uPaperBase;
uniform float uTonemap;
uniform float uSat;

float g_hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
float g_noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(g_hash(i), g_hash(i + vec2(1, 0)), u.x), mix(g_hash(i + vec2(0, 1)), g_hash(i + vec2(1, 1)), u.x), u.y);
}
float g_fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; ++i) { v += a * g_noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return v;
}
// Khronos PBR Neutral: keeps the paper and cards' hues where the film has them
vec3 g_neutral(vec3 color) {
    const float startCompression = 0.8 - 0.04;
    const float desaturation = 0.15;
    float x = min(color.r, min(color.g, color.b));
    float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
    color -= offset;
    float peak = max(color.r, max(color.g, color.b));
    if (peak < startCompression) return color;
    const float d = 1.0 - startCompression;
    float newPeak = 1.0 - d * d / (peak + d - startCompression);
    color *= newPeak / peak;
    float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
    return mix(color, vec3(newPeak), g);
}
// ACES fitted (Stephen Hill): the filmic shoulder Quick3D's Filmic mode resembles
vec3 g_aces(vec3 c) {
    const mat3 i = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 o = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    c = i * c;
    vec3 a = c * (c + 0.0245786) - 0.000090537;
    vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081;
    return clamp(o * (a / b), 0.0, 1.0);
}
vec3 g_tonemap(vec3 c) { return uTonemap > 0.5 ? g_aces(c) : g_neutral(c); }
vec3 g_toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

void mainImage(const in vec4 inputColor, const in vec2 uv0, out vec4 outputColor) {
    vec2 uv = uv0;
    float g = clamp(uGlitch, 0.0, 1.0);
    float tick = floor(uTime * 28.0);
    if (g > 0.001) {
        float band = floor(uv.y * 46.0);
        float on = step(1.0 - g * 0.55, g_hash(vec2(band, tick)));
        uv.x += (g_hash(vec2(band * 1.7, tick + 3.0)) - 0.5) * 0.11 * g * on;
        float br = floor(uv.y * 12.0), bc = floor(uv.x * 9.0);
        float block = step(1.0 - g * 0.18, g_hash(vec2(br + bc * 13.0, tick)));
        uv += (vec2(g_hash(vec2(bc, tick)), g_hash(vec2(br, tick))) - 0.5) * 0.04 * block;
    }
    vec2 d = uv - 0.5;
    float ca = uAberration * dot(d, d) + g * 0.012;
    vec4 base = texture2D(inputBuffer, uv);
    vec4 r = texture2D(inputBuffer, uv + d * ca);
    vec4 b = texture2D(inputBuffer, uv - d * ca);
    vec3 hdr = vec3(r.r, base.g, b.b) * uExposure;
    // the scene was cleared to the colour that tone-maps to the flat paper base,
    // so blur and MSAA already blend against paper; only the paper's spatial
    // variation is added back, weighted by how much background a pixel shows
    vec3 tm = g_tonemap(hdr);
    tm = mix(vec3(dot(tm, vec3(0.2126, 0.7152, 0.0722))), tm, uSat);
    vec3 col = g_toSrgb(clamp(tm, 0.0, 1.0));
    float bgw = 1.0 - clamp(base.a, 0.0, 1.0);

    vec2 res = resolution;
    float aspect = res.x / max(res.y, 1.0);
    vec2 p = (uv0 - uCentre) * vec2(aspect, 1.0);
    float rr = length(p * vec2(0.82, 1.0));
    vec3 light = mix(vec3(0.925, 0.918, 0.902), vec3(0.842, 0.826, 0.800), smoothstep(0.18, 1.3, rr));
    vec2 q = p - vec2(0.62, -0.52);
    if (uExhibit) {
        light = mix(vec3(0.028, 0.100, 0.156), vec3(0.007, 0.032, 0.074), smoothstep(0.18, 1.3, rr));
        light += vec3(0.0, 0.15, 0.165) * exp(-dot(p, p) * 3.0);
    }
    light += vec3(0.030, 0.028, 0.024) * exp(-dot(q, q) * 2.6);
    light += (g_fbm(uv0 * vec2(7.0, 4.0) + uTime * 0.004) - 0.5) * 0.016;
    light -= uStandby * 0.03 * smoothstep(0.2, 1.1, rr);
    vec3 dark = mix(vec3(0.043, 0.043, 0.047), vec3(0.008, 0.008, 0.010), smoothstep(0.15, 1.15, rr));
    dark += (g_fbm(uv0 * vec2(3.0, 2.0) - uTime * 0.02) - 0.5) * 0.02;
    vec3 paper = mix(light, dark, uDenied);
    col += (paper - uPaperBase) * bgw;

    float scan = step(0.5, fract(uv.y * res.y * 0.5));
    col *= 1.0 - g * 0.18 * scan;
    col += g * 0.06 * (g_hash(vec2(floor(uv.y * res.y), tick)) - 0.5);
    float grain = g_hash(uv0 * res + fract(floor(uTime * 24.0) * 0.137) * 1000.0) - 0.5;
    col += grain * mix(0.014, 0.028, uDenied);
    float v = smoothstep(1.05, 0.28, length(d * vec2(1.0, 0.9)));
    col *= mix(1.0, v, uVignette);

    outputColor = vec4(clamp(col, 0.0, 1.0), 1.0);     // display space: output colour space is linear (no re-encode)
}
`;
