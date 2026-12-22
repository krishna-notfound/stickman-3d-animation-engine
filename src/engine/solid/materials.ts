/** Materials of the 3D style: soft cartoon shading that follows the scene's lights, and the ink outline. */
import * as THREE from 'three';
import { INK } from '../draw.ts';

let ramp: THREE.DataTexture | null = null;
/** Light falls off in one soft step, like a painted cartoon, instead of a long gradient. */
function lightRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  const n = 256;
  const d = new Uint8Array(n * 4);
  const s = (x: number, a: number, b: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    const v = 0.06 + 0.72 * s(x, 0.4, 0.62) + 0.22 * s(x, 0.6, 0.95);
    d.set([v * 255, v * 255, v * 255, 255], i * 4);
  }
  ramp = new THREE.DataTexture(d, n, 1);
  ramp.minFilter = ramp.magFilter = THREE.LinearFilter;
  ramp.needsUpdate = true;
  return ramp;
}

export interface SolidMaterial { material: THREE.MeshToonMaterial; fill: THREE.Color; shade: { value: number }; /** The least brightness this surface may have, 0 to 1. */ floor: { value: number } }

/**
 * `gloss` adds a soft highlight and `rim` a light edge, which is what makes near-black limbs look round.
 * Bright scene lights are held just under white, so faces keep their shape in any scene.
 */
export function solidMaterial(o: { map?: THREE.Texture; vertexColors?: boolean; color?: string; gloss?: number; rim?: number; shine?: boolean; /** How much light still reaches a shadowed spot, 0 to 1. */ lift?: number }): SolidMaterial {
  const material = new THREE.MeshToonMaterial({ map: o.map ?? null, vertexColors: o.vertexColors ?? false, color: o.color ?? '#ffffff', gradientMap: lightRamp(), toneMapped: false });
  const fill = new THREE.Color('#ffffff');
  const shade = { value: 1 };
  const floor = { value: 0 };
  const uniforms = { uShade: shade, uFloor: floor, uFill: { value: fill }, uGloss: { value: o.gloss ?? 0.1 }, uRim: { value: o.rim ?? 0 }, uLift: { value: o.lift ?? 0 } };
  // Only sculpted pieces carry a shine value.
  if (o.shine) material.defines = { ...material.defines, HAS_SHINE: '' };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n#ifdef HAS_SHINE\nattribute float shine;\nvarying float vShine;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef HAS_SHINE\nvShine = shine;\n#endif');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uFill;\nuniform float uGloss;\nuniform float uRim;\nuniform float uShade;\nuniform float uFloor;\nuniform float uLift;\n#ifdef HAS_SHINE\nvarying float vShine;\n#endif')
      // Shadows from hats and hands stay gentle on faces, so expressions can always be read.
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/\? (getShadow\([^;]*\)) : 1\.0;/g, '? mix(uLift, 1.0, $1) : 1.0;'))
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 paint = max(diffuseColor.rgb, vec3(0.004));
        vec3 amount = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / paint;
        // A little light of its own keeps the shaded side readable in dark scenes.
        amount += uFill * vec3(0.075, 0.06, 0.1);
        // A dark scene may not swallow a face. The lift is soft, so light and shade stay different, and bright scenes do not change.
        float lum = dot(amount, vec3(0.3, 0.59, 0.11));
        amount += (sqrt(lum * lum + uFloor * uFloor) - lum) * (1.0 - smoothstep(uFloor, uFloor * 2.0 + 0.001, lum)) * mix(vec3(1.0), uFill, 0.5);
        float peak = max(amount.r, max(amount.g, amount.b));
        float held = peak < 0.7 ? peak : 0.7 + 0.32 * (1.0 - exp(-(peak - 0.7) / 0.32));
        amount *= held / max(peak, 0.001);
        outgoingLight = paint * amount;
        vec3 eye = normalize(vViewPosition);
        float edge = 1.0 - clamp(dot(normal, eye), 0.0, 1.0);
        #if NUM_DIR_LIGHTS > 0
          vec3 sun = directionalLights[0].direction;
          float glint = dot(normal, normalize(sun + eye * 1.4));
          float shine = smoothstep(0.9, 0.99, glint);
          #ifdef HAS_SHINE
            // Leather and metal: a tighter, brighter highlight and a darker band beside it.
            shine += vShine * 5.0 * smoothstep(0.955, 0.985, glint);
            outgoingLight *= 1.0 - 0.3 * vShine * smoothstep(0.5, 0.75, glint) * (1.0 - smoothstep(0.75, 0.93, glint));
          #endif
          float side = 0.35 + 0.65 * smoothstep(-0.3, 0.6, dot(normal, sun));
        #else
          float shine = 0.0;
          float side = 0.6;
        #endif
        outgoingLight += amount * (shine * uGloss + smoothstep(0.35, 0.95, edge) * uRim * side);
        outgoingLight = mix(paint * mix(vec3(0.95), uFill, 0.5), outgoingLight, uShade);
        #include <opaque_fragment>`);
  };
  return { material, fill, shade, floor };
}

/** Outline: the back of the same shape, grown along its normals. About as wide as the 2D ink line. */
export function inkMaterial(): { material: THREE.MeshBasicMaterial; width: { value: number } } {
  const material = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, toneMapped: false });
  const width = { value: 1 };
  material.onBeforeCompile = (s) => {
    s.uniforms.uInk = width;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ink;\nuniform float uInk;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position + normal * ink * uInk * 0.0155;');
  };
  return { material, width };
}
