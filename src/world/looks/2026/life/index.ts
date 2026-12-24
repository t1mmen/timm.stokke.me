import type { Part } from '../light/part';
import { air } from './air';
import { birds } from './birds';
import { butterflies } from './butterflies';
import { grass } from './grass';
import { plants } from './plants';
import { burst, trees, treesOf } from './trees';

/** Everything that grows, flutters or flies. The trees stand where he put them in 1998. */
export default {
  hide: ['trunk', 'leaves'],
  async setup(kit) {
    const all = treesOf(kit);
    const shock = new Float32Array([0, 0, 0, 99]);
    const crowns = trees(kit, all);
    await kit.rest();
    const { drifts, layers: undergrowth } = plants(kit);
    await kit.rest();
    const meadow = grass(kit);
    await kit.rest();
    return {
      layers: [
        ...crowns,
        ...undergrowth,
        ...meadow,
        birds(kit, all, shock),
        burst(kit, shock),
        butterflies(kit, drifts),
        ...air(kit),
      ],
    };
  },
} satisfies Part;
