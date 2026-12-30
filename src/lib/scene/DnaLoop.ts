import * as THREE from "three";
import { arcSamples, cut, helixRadius, pairs, recoil, turns } from "./helix";

// A single indexed sweep. Each sample carries the same moving frame for the
// two backbones, their junctions and both halves of the base pair.
const steps = pairs * 8;
const tau = 2 * Math.PI;

export function dnaLoop(uniforms: Record<string, THREE.IUniform>, low: boolean) {
  const { uRadius, uAspect, uDepth } = uniforms;
  const curve = (u: number) => {
    const s = Math.sin(tau * u), x = uRadius.value * Math.cos(tau * u);
    return new THREE.Vector3(x, uAspect.value * x * s, uDepth.value * s);
  };

  const { length, params } = arcSamples(steps, curve);
  const frames = params.map((u, i) => {
    const s = i / steps;
    const tangent = curve(u + .0001).sub(curve(u - .0001)).normalize();
    return { p: curve(u), tangent, s, u };
  });

  const centers: number[] = [], tangents: number[] = [], normals: number[] = [];
  const path: number[] = [], profile: number[] = [], indices: number[] = [];
  const sides = low ? 10 : 16;

  // A ring of a tube, sphere or rounded cylinder. The GPU rotates its local
  // coordinates about the curve without rebuilding or uploading geometry.
  function ring(i: number, kind: number, side: number, offset: number, radius: number,
                latitude: number, join: boolean, bank = -1) {
    const { p, tangent, s, u } = frames[i];
    const base = centers.length / 3;
    const c = Math.cos(latitude);
    const weight = recoil(s, bank);
    for (let k = 0; k < sides; k++) {
      const a = tau * k / sides;
      centers.push(p.x, p.y, p.z);
      tangents.push(tangent.x, tangent.y, tangent.z);
      normals.push(c * Math.cos(a), c * Math.sin(a), Math.sin(latitude));
      path.push(s, u, kind, side);
      profile.push(offset, radius, weight);
      if (join) {
        const v = base + k, w = base + (k + 1) % sides;
        indices.push(v - sides, w - sides, v, v, w - sides, w);
      }
    }
  }

  const seam = Math.round(cut * steps);
  function bead(i: number, side: number, bank = 0) {
    const segments = low ? 6 : 10;
    for (let k = 0; k <= segments; k++) {
      ring(i, bank ? 3 : 1, side, side * helixRadius, bank ? 5.6 : 6.35,
        Math.PI * (k / segments - .5), k > 0, bank);
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i <= steps; i++) {
      ring(i, 0, side, side * helixRadius, 4.6, 0, i > 0);
      // Coincident rings at rest, with no faces stretched across the break.
      if (i === seam) ring(i, 0, side, side * helixRadius, 4.6, 0, false, 1);
    }
    bead(seam, side, -1);
    bead(seam, side, 1);
    for (let i = 0; i < steps; i += steps / pairs) {
      bead(i, side);
      // Two rounded ends leave a fine cleft down the centre of the helix.
      const a = side < 0 ? -helixRadius : 3.1, b = side < 0 ? -3.1 : helixRadius;
      for (let k = -3; k <= 2; k++) {
        ring(i, 2, side, k < 0 ? a : b, 2.45, (k < 0 ? k + 1 : k) * Math.PI / 4, k > -3);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(centers, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("aTangent", new THREE.Float32BufferAttribute(tangents, 3));
  geometry.setAttribute("aPath", new THREE.Float32BufferAttribute(path, 4));
  geometry.setAttribute("aProfile", new THREE.Float32BufferAttribute(profile, 3));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    uniforms,
    defines: { TURNS: turns.toFixed(1), PAIRS: pairs.toFixed(1), RATE: (tau * turns / length).toFixed(8) },
    vertexShader, fragmentShader,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

const vertexShader = /* glsl */ `
  attribute vec3 aTangent;
  attribute vec4 aPath;
  attribute vec3 aProfile;
  uniform float uSeparation;
  uniform float uTime, uSpin, uAssemble, uDissolve;
  uniform float uPulseT[16], uPulseO[16];
  varying vec3 vNormalEye, vEye, vTint;
  varying float vLight;

  void main() {
    float s = aPath.x, u = aPath.y, kind = aPath.z, side = aPath.w;
    float pulse = 0.0;
    for (int i = 0; i < 16; i++) {
      float age = uTime - uPulseT[i];
      if (age >= 0.0 && age < 2.6) {
        float d = fract(u - uPulseO[i] - age * .32 + .5) - .5;
        pulse += exp(-900.0*d*d - age*1.5) * smoothstep(0.0,.07,age);
      }
    }
    pulse = min(pulse, 1.3);
    float advance = uAssemble * 1.065 - s;
    float grow = smoothstep(0.0,.065,advance) * (1.0 - smoothstep(0.0,.1,uDissolve*1.1-s));
    float tip = exp(-2000.0 * pow(abs(advance-.045),2.0)) * (1.0 - smoothstep(.93,1.0,uAssemble));
    float phase = 6.2831853 * TURNS * s + uSpin * 2.1 + uTime * .055 + .38 + pulse * .32;
    float pull = aProfile.z * uSeparation;
    float flash = 4.0 * uSeparation * (1.0 - uSeparation);
    phase += .48 * pull;
    vec3 t = aTangent;
    vec3 b = normalize(cross(t,vec3(0,0,1)));
    vec3 n = cross(b,t);
    vec3 radial = n*cos(phase) + b*sin(phase);
    vec3 across = cross(t,radial);
    float radius = aProfile.x * (1.0 + pulse * .22);
    vec3 axis = kind < .5 ? normalize(t + across * RATE * radius) : radial;
    vec3 x = kind < .5 ? radial : t;
    vec3 norm = mat3(x,cross(axis,x),axis) * normal;
    // Release the tips along the branch, then settle after the initial snap.
    float cap = kind > 2.5 ? smoothstep(0.,.08,uSeparation) : 1.;
    vec3 shift = vec3(-41.,-10.,4.) * pull * (1. + .54*flash);
    vec3 pos = position + grow * (shift + radial*radius + norm*aProfile.y*cap);
    vec4 eye = modelViewMatrix * vec4(pos,1.);
    vNormalEye = normalMatrix * norm;
    vEye = -eye.xyz;
    vec3 tint = side > 0. ? vec3(.006,.69,.54) : vec3(.004,.27,.67);
    if (kind > 2.5) {
      tint = vec3(.35,1.,.89);
    } else if (kind > 1.5) {
      float pair = floor(s*PAIRS+.5);
      float accent = step(.91,fract(pair*.38197+.57));
      tint = side > 0. ? vec3(.13,.62,.68) : vec3(.035,.35,.59);
      tint = mix(tint,vec3(.93,.39,.085),accent);
    } else if (kind > .5) {
      tint = mix(tint,vec3(.35,.89,.95),.24);
    }
    vTint = tint;
    float edge = pow(abs(aProfile.z),18.);
    vLight = pulse * 1.6 + tip * 2.0 + edge * (.18*uSeparation + 1.4*flash);
    gl_Position = projectionMatrix * eye;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vNormalEye, vEye, vTint;
  varying float vLight;
  void main() {
    vec3 n = normalize(vNormalEye), v = normalize(vEye);
    vec3 key = normalize(vec3(-.45,.8,.58));
    vec3 h = normalize(key+v);
    float rim = pow(1.0-clamp(dot(n,v),0.,1.),2.2);
    float spec = pow(max(dot(n,h),0.),54.);
    vec3 r = reflect(-v,n);
    float strip = pow(max(0.,1.-abs(r.y-.62)),12.) + .48*pow(max(0.,1.-abs(r.x+.67)),18.);
    float light = .14 + .78*max(dot(n,key),0.) + .22*max(dot(n,vec3(.8,-.55,.15)),0.);
    float depth = mix(1.,.21,smoothstep(985.,1220.,vEye.z));
    vec3 rgb = vTint*light + vec3(.41,.92,1.)*rim*.66 + vec3(.88,1.,1.)*spec*.95;
    rgb += vec3(.48,.85,1.) * strip * .55;
    rgb += vLight * (vTint + vec3(.12,.52,.49));
    gl_FragColor = vec4(rgb * depth, 1.);
  }
`;
