import type { Kit } from '../../../look';
import type { Land } from './land';
import { Mesh, Program, type Texture, type Values } from '../../../gl';
import { fragmentHead, screenVertex, vertexHead } from '../../../glsl';
import { clouds, sky } from './sky';
import { glow, light } from './light';
import { deep, layers, paint, press, smudge } from './stuff';

/** The box of points that know what light arrives there, and how far apart they are. */
const APART = [32, 40, 32];
const HEADROOM = 200;

/**
 * Everything that takes too long to work out for every frame, worked out once by the
 * graphics card: what rock and thatch look like, the clouds, and light bouncing around.
 */
export async function bake({ gl, map, small, signal, texture, rest }: Kit, land: Land) {
  const { low, high, sun } = map;
  const { ground } = land;

  const screen = new Mesh(gl, {
    attributes: { aCorner: { data: new Int8Array([-1, -1, 3, -1, -1, 3]), size: 2 } },
  });
  const target = gl.createFramebuffer()!;
  const now = new Float32Array(16 * 3 + 4 * 5);
  now.set(sun, 52);
  now.set(
    [low[0], low[2], 1 / (ground.width * ground.cell), 1 / (ground.height * ground.cell)],
    64
  );
  const buffer = gl.createBuffer()!;
  gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
  gl.bufferData(gl.UNIFORM_BUFFER, now, gl.STATIC_DRAW);

  const empty = (
    kind: number,
    format: number,
    [w, h, d = 0]: number[],
    { mips = false, repeat = false } = {}
  ): Texture => {
    const id = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + 15);
    gl.bindTexture(kind, id);
    const levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    if (d) gl.texStorage3D(kind, levels, format, w, h, d);
    else gl.texStorage2D(kind, levels, format, w, h);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
      gl.texParameteri(
        kind,
        side,
        repeat && side !== gl.TEXTURE_WRAP_R ? gl.REPEAT : gl.CLAMP_TO_EDGE
      );
    return { id, target: kind };
  };

  const program = async (shared: string, fragment: string) => {
    const made = new Program(
      gl,
      vertexHead + shared + screenVertex,
      fragmentHead + shared + fragment,
      ['aCorner']
    );
    await made.ready(signal);
    return made;
  };

  /** Runs a shader over some pictures, one layer of each. Leaves the engine's state as it was. */
  const run = (
    shader: Program,
    [w, h]: number[],
    outputs: [Texture, number][],
    values: Values = {},
    textures: Record<string, Texture> = {},
    strip = [0, 1]
  ) => {
    const before = gl.getIndexedParameter(gl.UNIFORM_BUFFER_BINDING, 0) as WebGLBuffer;
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buffer);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    for (let i = 0; i < 3; i++) {
      const [out, layer] = outputs[i] ?? [];
      const slot = gl.COLOR_ATTACHMENT0 + i;
      if (!out) gl.framebufferTexture2D(gl.FRAMEBUFFER, slot, gl.TEXTURE_2D, null, 0);
      else if (out.target === gl.TEXTURE_2D)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, slot, gl.TEXTURE_2D, out.id, 0);
      else gl.framebufferTextureLayer(gl.FRAMEBUFFER, slot, out.id, 0, layer!);
    }
    gl.drawBuffers(outputs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, w, h);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, Math.floor(strip[0] * h), w, Math.ceil((strip[1] - strip[0]) * h) + 1);
    const frame = { time: 0, lapse: 0, eye: now, ahead: now, width: w, height: h };
    shader.use(frame, values, textures);
    screen.draw();
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, before);
  };

  // Rock, earth, boards and the rest.
  const tile = small ? 512 : 1024;
  const uPaint = empty(gl.TEXTURE_2D_ARRAY, gl.RGBA8, [tile, tile, layers.length], {
    mips: true,
    repeat: true,
  });
  const uRelief = empty(gl.TEXTURE_2D_ARRAY, gl.RGBA8, [tile, tile, layers.length], {
    mips: true,
    repeat: true,
  });
  const uTile = empty(gl.TEXTURE_2D, gl.RGBA16F, [tile, tile], { mips: true, repeat: true });
  const uMottle = empty(gl.TEXTURE_2D, gl.RGBA16F, [512, 512], { repeat: true });
  const [smudger, painter, presser, sower, collector] = await Promise.all([
    program('', smudge),
    program('', paint),
    program('', press),
    program(sky, clouds),
    program(sky + light, glow),
  ]);
  run(smudger, [512, 512], [[uMottle, 0]]);
  for (let i = 0; i < layers.length; i++) {
    run(painter, [tile, tile], [[uTile, 0]], { uLayer: i });
    gl.activeTexture(gl.TEXTURE0 + 15);
    gl.bindTexture(gl.TEXTURE_2D, uTile.id);
    gl.generateMipmap(gl.TEXTURE_2D);
    // prettier-ignore
    run(presser, [tile, tile], [[uPaint, i], [uRelief, i]], { uDeep: deep[i] }, { uTile });
    await rest();
  }
  const finer = gl.getExtension('EXT_texture_filter_anisotropic');
  for (const { id } of [uPaint, uRelief]) {
    gl.activeTexture(gl.TEXTURE0 + 15);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, id);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    if (finer) gl.texParameterf(gl.TEXTURE_2D_ARRAY, finer.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  gl.deleteTexture(uTile.id);
  await rest();

  const dome = small ? [1024, 384] : [2048, 768];
  const uClouds = empty(gl.TEXTURE_2D, gl.RGBA16F, dome, { repeat: true });
  for (let i = 0; i < 16; i++) {
    run(sower, dome, [[uClouds, 0]], {}, { uMottle }, [i / 16, (i + 1) / 16]);
    await rest();
  }

  // Light. The second time round, it has already been everywhere once.
  const uLand = texture({
    from: ground.cells,
    width: ground.width,
    height: ground.height,
    format: 'rg16f',
    clamp: true,
  });
  const uLid = texture({
    from: overhead({ map, land }),
    width: ground.width,
    height: ground.height,
    format: 'rg16f',
    clamp: true,
    nearest: true,
  });
  const size = [high[0] - low[0], high[1] - low[1] + HEADROOM, high[2] - low[2]];
  const count = size.map((n, k) => Math.ceil(n / APART[k]));
  const values: Values = { uGlowLow: low, uGlowScale: size.map(n => 1 / n) };
  const box = () =>
    ['uGlowR', 'uGlowG', 'uGlowB'].map(name => [
      name,
      empty(gl.TEXTURE_3D, gl.RGBA16F, [count[0], count[2], count[1]]),
    ]) as [string, Texture][];
  let before = box();
  for (let bounce = 0; bounce < 2; bounce++) {
    const next = box();
    for (let slice = 0; slice < count[1]; slice++) {
      run(
        collector,
        [count[0], count[2]],
        next.map(([, out]) => [out, slice]),
        { ...values, uSlice: slice, uRays: small ? 48 : 128, uGlowCount: count },
        { uLand, uLid, uMottle, ...Object.fromEntries(before) }
      );
      await rest();
    }
    for (const [, { id }] of before) gl.deleteTexture(id);
    before = next;
  }
  gl.deleteTexture(uLid.id);
  gl.deleteFramebuffer(target);
  gl.deleteBuffer(buffer);
  signal.throwIfAborted();
  return {
    textures: { uPaint, uRelief, uClouds, uLand, uMottle, ...Object.fromEntries(before) },
    values,
  };
}

/** Roofs and tree crowns: how low and how high they hang over every cell of the ground. */
function overhead({ map, land }: { map: Kit['map']; land: Land }) {
  const { width, height, cell } = land.ground;
  const cells = new Float32Array(width * height * 2).fill(9999);
  const cover = (x: number, z: number, bottom: number, top: number) => {
    const i = Math.floor((x - map.low[0]) / cell);
    const j = Math.floor((z - map.low[2]) / cell);
    if (i < 0 || j < 0 || i >= width || j >= height) return;
    const n = (j * width + i) * 2;
    if (cells[n] === 9999) cells[n + 1] = -9999;
    cells[n] = Math.min(cells[n], bottom);
    cells[n + 1] = Math.max(cells[n + 1], top);
  };
  for (const { x, z, crown, radius } of map.trees)
    for (let dx = -radius; dx <= radius; dx += cell)
      for (let dz = -radius; dz <= radius; dz += cell)
        if (dx * dx + dz * dz < radius * radius) cover(x + dx, z + dz, crown[0], crown[1]);
  const [a, b, c] = [new Float32Array(3), new Float32Array(3), new Float32Array(3)];
  for (const { material, first, count } of map.parts) {
    if (material !== 'roof') continue;
    for (let i = first; i < first + count; i += 3) {
      [a, b, c].forEach((p, k) => {
        for (let j = 0; j < 3; j++) p[j] = map.position[map.index[i + k] * 4 + j] / 8;
      });
      const steps = Math.ceil(
        Math.max(Math.hypot(b[0] - a[0], b[2] - a[2]), Math.hypot(c[0] - a[0], c[2] - a[2])) / 6
      );
      for (let u = 0; u <= steps; u++)
        for (let v = 0; v <= steps - u; v++) {
          const at = (k: number) => a[k] + ((b[k] - a[k]) * u + (c[k] - a[k]) * v) / (steps || 1);
          cover(at(0), at(2), at(1) - 8, at(1) + 8);
        }
    }
  }
  return cells;
}
