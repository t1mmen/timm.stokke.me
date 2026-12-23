import type { Extras, Kit } from '../../../look';
import type { Material } from '../../../materials';

/**
 * What grows or runs in the 2026 look, on top of the land and the light. See light.ts for
 * the GLSL that every part can call.
 */
export interface Part {
  /** Parts of the original that this one draws itself, `['trunk', 'leaves']` for instance. */
  hide?: Material[];
  /** `map.ground` in this kit, and `ground()` in GLSL, are the 2026 ground, dug and rounded. */
  setup?(kit: Kit): Extras | Promise<Extras>;
}
