import type { Extras, Kit } from '../../../look';
import type { Material } from '../../../materials';

/**
 * What grows or runs in the 2026 look, on top of the land and the light. See light.ts for
 * the GLSL that every part can call.
 */
export interface Part {
  /** GLSL that all shaders of this look can use. */
  shared?: string;
  /** Parts of the original that this one draws itself, `['trunk', 'leaves']` for instance. */
  hide?: Material[];
  /** `float river(vec2 xz)`: units to the water's edge, negative in the water. */
  river?: string;
  /** How deep the ground is cut away at x, z, in units. Asked once for every corner of it. */
  dig?(x: number, z: number): number;
  /** `map.ground` in this kit, and `ground()` in GLSL, are the 2026 ground, dug and rounded. */
  setup?(kit: Kit): Extras | Promise<Extras>;
}
