import type { Shape, Paint, Texture, Values } from './gl';
import type { WorldMap, Vec3 } from './map';
import type { Material } from './materials';

/** A phone, more or less. It gets the same places with fewer brush strokes. */
export const isSmall = () =>
  matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 500;

/**
 * One era's way of drawing the place. Everything but the shaders is optional.
 * Shaders are pieces of GLSL: glsl.ts lists what they can call.
 */
export interface Look {
  /** How many lines the picture has. Left out, it is as sharp as the screen. */
  lines?: number;
  /** Most pixels the picture may have. Past that, sharper is only slower. */
  pixels?: number;
  /** Blend the big pixels into each other instead of showing them. */
  soft?: boolean;
  /** Samples per pixel, against jagged edges. 4 is plenty. */
  samples?: number;
  /** Light brighter than white survives until `finish`. */
  hdr?: boolean;
  /** Gives `finish` ever blurrier copies of the picture: textureLod(uScene, uv, 4.0). */
  blurs?: boolean;
  /** Picture pixels drawn past the cut, for blurs wider than the usual 24. */
  past?: number;
  /** Size of the sun's shadow map, 2048 for instance. `live` draws it every frame. */
  shadow?: number;
  live?: boolean;
  /** Where the sun is. Left out, it is where it was in 1998. */
  sun?: Vec3;
  /** Parts of the original to leave out, because a layer draws them instead. */
  hide?: Material[];

  /** Helpers that all of this look's shaders can use. */
  shared?: string;
  /** `vec3 sky(vec3 direction)` */
  sky: string;
  /** `vec3 surface(Surface s)` */
  surface: string;
  /** `vec3 move(vec3 position, vec3 normal, int material)`, for swaying and the like. */
  move?: string;
  /** `vec3 finish(vec2 uv, vec2 pixel)`, over the whole picture. */
  finish?: string;

  /** Runs once, before the look is first drawn. */
  setup(kit: Kit): Extras | Promise<Extras>;
}

export interface Extras {
  layers?: Layer[];
  /** For the look's own shaders. */
  textures?: Record<string, Texture>;
  values?: Values;
}

/** Geometry a look adds to the world. */
export interface Layer extends Shape {
  /**
   * `solid` layers are drawn with the world. `glass` ones come after it and see it:
   * uScene and uDepth hold everything solid. Water, light shafts and mist are glass.
   * `shadow` ones are only in the shadow map.
   */
  kind?: 'solid' | 'glass' | 'shadow';
  /** Also drawn into the shadow map. */
  casts?: boolean;
  /** How far under the ground of 1998 the feet go at x, z in this look. For a river you can wade in. */
  floor?(x: number, z: number): number;
}

export interface Kit {
  gl: WebGL2RenderingContext;
  map: WorldMap;
  /** Less motion, please. */
  calm: boolean;
  /** A small screen with a small battery. Draw less of everything. */
  small: boolean;
  signal: AbortSignal;
  texture(paint: Paint): Texture;
  /** Await this between two heavy steps of `setup`: whoever is walking around gets a frame first. */
  rest(): Promise<void>;
}

/** What is true of this moment. The same object every frame: read it, don't keep it. */
export interface Frame {
  /** Seconds since the visitor came in. */
  time: number;
  lapse: number;
  eye: Float32Array;
  /** Which way they look. */
  ahead: Float32Array;
  /** Size of this look's picture. */
  width: number;
  height: number;
  /** The part of the picture that is really drawn, across, 0…1. Past the cut it holds old frames. */
  readonly span?: Float32Array;
}
