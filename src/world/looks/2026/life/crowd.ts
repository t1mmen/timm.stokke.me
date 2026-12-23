import type { Frame, Layer } from '../../../look';
import type { Texture } from '../../../gl';

/** The same numbers on every visit: his jungle must not move about between two looks at it. */
export function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Many copies of one thing standing about, x y z and a number of your own each. Every frame
 * the graphics card only hears about the ones that can be seen.
 */
export class Crowd {
  constructor(
    private gl: WebGL2RenderingContext,
    readonly places: Float32Array,
    /** A ball this big holds one of them. */
    private reach: number
  ) {}

  /** Draw a layer for each one between two distances from the eye. */
  draw(layer: Layer, near = 0, far = Infinity): Layer {
    const { gl, places, reach } = this;
    const most = places.length / 4;
    const chosen = new Float32Array(most * 4);
    const uPlaces = strip(gl, chosen);
    const drawn: Layer = {
      ...layer,
      instances: 0,
      textures: { ...layer.textures, uPlaces },
      when(frame) {
        const { eye, ahead } = frame;
        const [cos, sin] = lens(frame);
        let count = 0;
        for (let i = 0; i < places.length; i += 4) {
          const x = places[i] - eye[0];
          const y = places[i + 1] - eye[1];
          const z = places[i + 2] - eye[2];
          const distance = Math.sqrt(x * x + y * y + z * z);
          if (distance < near || distance >= far) continue;
          const along = x * ahead[0] + y * ahead[1] + z * ahead[2];
          const aside = Math.sqrt(Math.max(0, distance * distance - along * along));
          if (distance > reach && aside * cos - along * sin > reach) continue;
          for (let k = 0; k < 4; k++) chosen[count * 4 + k] = places[i + k];
          count++;
        }
        drawn.instances = count;
        if (!count) return false;
        gl.activeTexture(gl.TEXTURE0 + 15);
        gl.bindTexture(gl.TEXTURE_2D, uPlaces.id);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, count, 1, gl.RGBA, gl.FLOAT, chosen);
        return layer.when?.(frame) ?? true;
      },
    };
    return drawn;
  }

  /** All of them, always. For shadows, which are drawn once. */
  all(layer: Layer): Layer {
    const uPlaces = strip(this.gl, this.places);
    return {
      ...layer,
      instances: this.places.length / 4,
      textures: { ...layer.textures, uPlaces },
    };
  }
}

const edge = [0, 0];
/** Cosine and sine of the angle from the middle of the picture to its corner. */
function lens({ width, height }: Frame) {
  const aspect = width / height;
  const corner = Math.atan(Math.tan(aspect < 1 ? 0.78 : 0.6) * Math.hypot(1, aspect));
  edge[0] = Math.cos(corner);
  edge[1] = Math.sin(corner);
  return edge;
}

/** Exact numbers in a texture, four in each texel. */
function strip(gl: WebGL2RenderingContext, data: Float32Array): Texture {
  const id = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0 + 15);
  gl.bindTexture(gl.TEXTURE_2D, id);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, data.length / 4, 1, 0, gl.RGBA, gl.FLOAT, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  return { id, target: gl.TEXTURE_2D };
}
