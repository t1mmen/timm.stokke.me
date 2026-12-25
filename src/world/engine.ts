/**
 * Draws one place in as many styles as there are eras. A frame holds one look, or two
 * with a hard cut between them at the marker. Both see the same eye, wind and time.
 */
import type { EraId } from '../data/eras';
import type { Player } from './player';
import type { WorldMap } from './map';
import { halfAngle } from './lens';
import { isSmall, type Extras, type Frame, type Kit, type Layer, type Look } from './look';
import { Mesh, Program, texture, units, type Texture } from './gl';
import * as glsl from './glsl';

const NEAR = 4;
const FAR = 7000;
/** A look draws this much past the cut, so blurs near it have something to blur. */
const PAST = 24;
const [BAKED, SUN_MAP, SCENE, DEPTH, SUN_DEPTH] = units.keys();

interface Piece {
  layer: Layer;
  program: Program;
  mesh: Mesh;
}
/** A picture being made: `work` is drawn into, `scene` and `depth` are read from. */
interface Canvas {
  width: number;
  height: number;
  work: WebGLFramebuffer;
  copy: WebGLFramebuffer;
  scene: WebGLTexture;
  depth: WebGLTexture;
  buffers: WebGLRenderbuffer[];
}
interface SunMap {
  target: WebGLFramebuffer;
  depth: WebGLTexture;
  drawn: boolean;
}
interface Style {
  look: Look;
  extras: Extras;
  world: Program;
  shade: Program;
  sky: Program;
  finish: Program;
  pieces: Piece[];
  glass: boolean;
  /** How many of its things have been drawn before it was on screen. */
  rehearsed: number;
  /** Runs of the world's triangles this look draws, first and count. */
  runs: [number, number][];
  sunMatrix: Float32Array;
  canvas?: Canvas;
  sunMap?: SunMap;
}

export class Engine {
  readonly gl: WebGL2RenderingContext;
  readonly kit: Kit;
  /** How much of the screen's sharpness is used. Goes down by itself when frames take too long. */
  private quality = 1;
  /** Things that stand in the place in every era. Asked once per look, before it is first drawn. */
  props?: (era: EraId, look: Look, kit: Kit) => Layer[];
  private styles = new Map<EraId, Style | Promise<Style | undefined>>();
  private shown: [EraId, EraId, number];
  private world: Mesh;
  private screen: Mesh;
  private now = new Float32Array(16 * 3 + 4 * 5);
  private noSun: SunMap;
  private baked: Texture;
  private slow = 0;
  private late = 0;
  /** Ready, but never drawn. A graphics card only really gets a shader ready at its first use. */
  private cold: Style[] = [];
  /** Which one thing of a cold look is being drawn, and how many have been passed on the way there. */
  private trial?: { only: number; passed: number };
  private wait = 0;
  private facing = 0;
  /** The ones that have a picture in memory, oldest first. */
  private held: Style[] = [];
  private fitting = { uFit: new Float32Array(2) };
  private frame: Frame;

  /** Keeps the picture as big as the stage, and calls `each` before every frame somebody can see. */
  run(stage: HTMLElement, each: (lapse: number, now: number) => void, fitted = () => {}) {
    const { element } = this;
    const fit = () => {
      const sharp = Math.min(devicePixelRatio, 2);
      element.width = Math.max(1, Math.round(stage.clientWidth * sharp));
      element.height = Math.max(1, Math.round(stage.clientHeight * sharp));
      fitted();
    };
    const sizes = new ResizeObserver(fit);
    fit();
    sizes.observe(stage);
    let then = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      // After a pause it goes on from where it was.
      const lapse = Math.min(0.05, (now - (then || now)) / 1000);
      then = now;
      if (!document.hidden) each(lapse, now);
    };
    let frame = requestAnimationFrame(tick);
    this.kit.signal.addEventListener('abort', () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
    });
  }

  constructor(
    readonly element: HTMLCanvasElement,
    readonly map: WorldMap,
    readonly player: Player,
    private load: (era: EraId) => Promise<Look>,
    { signal, calm, era }: { signal: AbortSignal; calm: boolean; era: EraId }
  ) {
    const gl = element.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('This door needs WebGL 2');
    this.gl = gl;
    gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
    this.shown = [era, era, 1];
    this.kit = {
      gl,
      map,
      calm,
      signal,
      small: isSmall(),
      texture: paint => texture(gl, paint),
      rest: () =>
        new Promise(done =>
          this.frame.time ? requestAnimationFrame(() => setTimeout(done)) : setTimeout(done)
        ),
    };
    this.frame = {
      time: 0,
      lapse: 0,
      eye: player.eye,
      ahead: player.ahead,
      width: 1,
      height: 1,
      span: new Float32Array([0, 1]),
    };

    this.world = new Mesh(gl, {
      attributes: {
        aPosition: { data: map.position, size: 4 },
        aNormal: { data: map.normal, size: 4, unit: true },
        aTexel: { data: map.texel, size: 2 },
        aLight: { data: map.light, size: 2, unit: true },
      },
      index: map.index,
    });
    this.screen = new Mesh(gl, {
      attributes: { aCorner: { data: new Int8Array([-1, -1, 3, -1, -1, 3]), size: 2 } },
    });
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, gl.createBuffer());
    gl.bufferData(gl.UNIFORM_BUFFER, this.now.byteLength, gl.DYNAMIC_DRAW);
    const { ground, low } = map;
    const [wx, wz] = [0.86, 0.51];
    this.now.set([wx, wz, calm ? 0.25 : 1, Number(calm)], 60);
    this.now.set(
      [low[0], low[2], 1 / (ground.width * ground.cell), 1 / (ground.height * ground.cell)],
      64
    );
    this.baked = texture(gl, { from: map.atlas, clamp: true });
    this.noSun = this.makeSunMap(1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.noSun.target);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    // The same shadow map once more, as plain depth: how far away is whatever blocks the sun?
    const plain = gl.createSampler()!;
    gl.samplerParameteri(plain, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.samplerParameteri(plain, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindSampler(SUN_DEPTH, plain);
    gl.enable(gl.CULL_FACE);
    gl.depthFunc(gl.LEQUAL);
    signal.addEventListener('abort', () => gl.getExtension('WEBGL_lose_context')?.loseContext());
  }

  /** What `show` was last called with. */
  get onScreen(): readonly [EraId, EraId, number] {
    return this.shown;
  }

  /** `left` gives way to `right` this far across the screen. The marker calls it. */
  show(left: EraId, right: EraId, seam: number) {
    this.shown = [left, right, left === right ? 1 : seam];
    void this.prepare(left);
    void this.prepare(right);
  }

  /** Get an era ready to be drawn. Safe to call as often as you like. */
  prepare(era: EraId): Promise<Style | undefined> {
    const known = this.styles.get(era);
    if (known) return Promise.resolve(known);
    const making = this.make(era).then(
      style => {
        this.styles.set(era, style);
        this.cold.push(style);
        return style;
      },
      error => {
        if (!this.kit.signal.aborted) console.error(`The ${era} look failed.`, error);
        return undefined;
      }
    );
    this.styles.set(era, making);
    return making;
  }

  private async make(era: EraId): Promise<Style> {
    const { gl, kit, map } = this;
    const look = await this.load(era);
    const extras = await look.setup(kit);
    kit.signal.throwIfAborted();
    const mine = `${look.shared ?? ''}\n${look.sky}\n`;
    const vertex = glsl.vertexHead + mine;
    const fragment = glsl.fragmentHead + mine;
    const move = look.move ?? glsl.still;
    const program = (v: string, f: string, names: string[]) =>
      new Program(gl, vertex + v, fragment + f, names);
    const world = program(
      `${move}${glsl.worldVertex}`,
      `${look.surface}${glsl.worldFragment}`,
      glsl.corner
    );
    const shade = program(`${move}${glsl.worldVertex}`, glsl.nothing, glsl.corner);
    const sky = program(glsl.screenVertex, glsl.skyFragment, ['aCorner']);
    const finish = program(glsl.screenVertex, `${look.finish ?? glsl.asIs}${glsl.finishFragment}`, [
      'aCorner',
    ]);
    const made = (layer: Layer): Piece => ({
      layer,
      program: program(layer.vertex, layer.fragment, Object.keys(layer.attributes)),
      mesh: new Mesh(gl, layer),
    });
    const pieces: Piece[] = [];
    for (const layer of extras.layers ?? []) {
      pieces.push(made(layer));
      if (pieces.length % 3 === 0) await kit.rest();
    }
    const props = (this.props?.(era, look, kit) ?? []).map(made);
    for (const each of [world, shade, sky, finish, ...pieces.map(piece => piece.program)])
      await each.ready(kit.signal);
    // A sign that won't compile in one era is no reason to lose the era.
    for (const piece of props)
      await piece.program.ready(kit.signal).then(
        () => pieces.push(piece),
        error => kit.signal.aborted || console.error(`A prop failed in ${era}.`, error)
      );

    const runs: [number, number][] = [];
    for (const { material, first, count } of map.parts) {
      if (material === 'sky' || look.hide?.includes(material)) continue;
      const before = runs.at(-1);
      if (before && before[0] + before[1] === first) before[1] += count;
      else runs.push([first, count]);
    }
    const glass = pieces.some(({ layer }) => layer.kind === 'glass');
    const sunMatrix = this.aimSun(look);
    return {
      look,
      extras,
      world,
      shade,
      sky,
      finish,
      pieces,
      glass,
      rehearsed: 0,
      runs,
      sunMatrix,
    };
  }

  render(time: number, lapse: number) {
    const { gl, element, frame } = this;
    this.pace(lapse);
    frame.time = time;
    frame.lapse = lapse;
    const [left, right, seam] = this.shown;
    const cut = Math.round(seam * element.width);
    const a = this.style(left) ?? this.style(right);
    if (!a) return;
    const b = this.style(right) ?? a;
    this.rehearse(a, b);
    // Two eras on screen, two grounds: the eye stands between them, nearer to the bigger half.
    const share = a === b ? 1 : seam;
    this.player.dug = this.dug(a) * share + this.dug(b) * (1 - share);
    if (a === b) this.draw(a, 0, element.width);
    else {
      if (cut > 0) this.draw(a, 0, cut);
      if (cut < element.width) this.draw(b, cut, element.width);
    }
    gl.bindVertexArray(null);
    this.tidy(a, b);
  }

  /**
   * Draw what is new once, before it is needed, in the corner of a picture that is painted over
   * right away. Each first time holds up the screen for a moment, and a look has twenty of them.
   * So it is one thing at a time, and few while somebody is moving.
   */
  private rehearse(a: Style, b: Style) {
    const { velocity, yaw, pitch } = this.player;
    const facing = yaw + pitch * 7;
    const still = a === b && facing === this.facing && Math.hypot(velocity[0], velocity[2]) < 5;
    this.facing = facing;
    this.wait++;
    this.cold = this.cold.filter(style => style !== a && style !== b);
    const [next] = this.cold;
    if (!next || this.wait < (still ? 3 : 20)) return;
    this.wait = 0;
    const trial = (this.trial = { only: next.rehearsed++, passed: 0 });
    this.draw(next, 0, 1);
    this.trial = undefined;
    if (trial.passed <= trial.only) this.cold.shift();
  }

  /** Whether to draw the next thing: always, unless this is a rehearsal of another one. */
  private due() {
    return !this.trial || this.trial.passed++ === this.trial.only;
  }

  /** Nine full pictures would fill any memory. Keep the last few, and let go of the rest one by one. */
  private tidy(a: Style, b: Style) {
    if (this.held.length <= (this.kit.small ? 2 : 4)) return;
    const old = this.held.find(style => style !== a && style !== b);
    if (old) this.free(old, this.kit.small);
  }

  /** How far this look has dug the ground away where they stand. */
  private dug({ pieces }: Style) {
    const { point } = this.player;
    for (const { layer } of pieces) if (layer.floor) return layer.floor(point[0], point[2]);
    return 0;
  }

  /** The look for an era, or nothing while it is still on its way. */
  private style(era: EraId) {
    const style = this.styles.get(era);
    return style instanceof Promise ? undefined : style;
  }

  /** One look, between two columns of the screen. */
  private draw(style: Style, from: number, to: number) {
    const { gl, element, frame, now } = this;
    const { look, extras } = style;
    // Whole screen pixels per picture pixel, so big ones are all the same size.
    // A phone held upright is a tall slit, and gets finer ones to have enough across.
    const tall = element.height > element.width ? 1.5 : 1;
    const block = look.lines
      ? Math.max(1, Math.round(element.height / look.lines / tall))
      : Math.max(1, Math.sqrt((element.width * element.height) / (look.pixels ?? Infinity))) /
        this.quality;
    const width = Math.ceil(element.width / block);
    const height = Math.ceil(element.height / block);
    const canvas = this.fit(style, width, height);
    frame.width = width;
    frame.height = height;

    const sun = look.sun ?? this.map.sun;
    const size = Math.hypot(...sun);
    now.set(style.sunMatrix, 32);
    now.set(this.player.eye, 48);
    now[51] = frame.time;
    for (let k = 0; k < 3; k++) now[52 + k] = sun[k] / size;
    now[56] = width;
    now[57] = height;
    now[58] = 1 / width;
    now[59] = 1 / height;
    if (look.shadow) this.castShadows(style);
    // A coarse picture sticks out past the screen. The world stays where it is, to the pixel.
    const [fitX, fitY] = [element.width / (width * block), element.height / (height * block)];
    aim(now, this.player.eye, this.player.ahead, element.width / element.height, fitX, fitY);
    now[55] = 0;
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, now);

    gl.enable(gl.SCISSOR_TEST);
    const past = look.past ?? PAST;
    const start = Math.max(0, Math.floor(from / block) - past);
    const end = Math.min(width, Math.ceil(to / block) + past);
    gl.scissor(start, 0, end - start, height);
    frame.span![0] = start / width;
    frame.span![1] = end / width;
    gl.viewport(0, 0, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, canvas.work);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.bind(style.sunMap ?? this.noSun);
    if (this.due()) {
      style.world.use(frame, extras.values, extras.textures);
      for (const [first, count] of style.runs) this.world.draw(first, count);
    }
    this.drawPieces(style, 'solid');
    gl.enable(gl.CULL_FACE);
    gl.depthMask(false);
    if (this.due()) {
      style.sky.use(frame, extras.values, extras.textures);
      this.screen.draw();
    }

    if (style.glass) {
      this.develop(canvas);
      gl.bindFramebuffer(gl.FRAMEBUFFER, canvas.work);
      this.drawPieces(style, 'glass');
      gl.enable(gl.CULL_FACE);
    }
    this.develop(canvas);
    if (look.blurs) {
      gl.activeTexture(gl.TEXTURE0 + SCENE);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.DEPTH_TEST);
    gl.viewport(0, 0, element.width, element.height);
    gl.scissor(from, 0, to - from, element.height);
    this.fitting.uFit[0] = 1 / (width * block);
    this.fitting.uFit[1] = 1 / (height * block);
    if (this.due()) {
      style.finish.use(frame, extras.values, extras.textures);
      style.finish.use(frame, this.fitting);
      this.screen.draw();
    }
    gl.disable(gl.SCISSOR_TEST);
  }

  private drawPieces({ pieces, extras }: Style, kind: 'solid' | 'glass' | 'shadow') {
    const { gl, frame, trial } = this;
    for (const { layer, program, mesh } of pieces) {
      if (kind === 'shadow' ? !layer.casts : (layer.kind ?? 'solid') !== kind) continue;
      if (trial ? !this.due() : layer.when && !layer.when(frame)) continue;
      layer.both ? gl.disable(gl.CULL_FACE) : gl.enable(gl.CULL_FACE);
      gl.depthMask(kind !== 'glass');
      if (layer.blend && kind !== 'shadow') {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, layer.blend === 'add' ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      }
      program.use(frame, extras.values, extras.textures);
      program.use(frame, layer.values, layer.textures);
      mesh.draw(0, undefined, trial ? 1 : 0);
      gl.disable(gl.BLEND);
    }
  }

  /** Copy what is drawn so far to where shaders can read it. */
  private develop({ width, height, work, copy, scene, depth }: Canvas) {
    const { gl } = this;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, work);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copy);
    gl.blitFramebuffer(
      0,
      0,
      width,
      height,
      0,
      0,
      width,
      height,
      gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT,
      gl.NEAREST
    );
    gl.activeTexture(gl.TEXTURE0 + SCENE);
    gl.bindTexture(gl.TEXTURE_2D, scene);
    gl.activeTexture(gl.TEXTURE0 + DEPTH);
    gl.bindTexture(gl.TEXTURE_2D, depth);
  }

  private castShadows(style: Style) {
    const { gl, now, frame } = this;
    const { look, extras } = style;
    const map = (style.sunMap ??= this.makeSunMap(look.shadow!));
    if (map.drawn && !look.live) return;
    // A rehearsal leaves it unfinished.
    map.drawn = !this.trial;
    now.set(style.sunMatrix, 0);
    now[55] = 1;
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, now);
    // Nothing may read the shadow map while it is being drawn.
    this.bind(this.noSun);
    gl.bindFramebuffer(gl.FRAMEBUFFER, map.target);
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, look.shadow!, look.shadow!);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    gl.disable(gl.CULL_FACE);
    if (this.due()) {
      style.shade.use(frame, extras.values, extras.textures);
      for (const [first, count] of style.runs) this.world.draw(first, count);
    }
    this.drawPieces(style, 'shadow');
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.enable(gl.CULL_FACE);
  }

  private bind(sunMap: SunMap) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + BAKED);
    gl.bindTexture(gl.TEXTURE_2D, this.baked.id);
    // Last frame's picture must not be bound while this one is drawn.
    for (const unit of [SCENE, DEPTH]) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    for (const unit of [SUN_MAP, SUN_DEPTH]) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, sunMap.depth);
    }
  }

  private fit(style: Style, width: number, height: number): Canvas {
    const { canvas, look } = style;
    if (canvas?.width === width && canvas.height === height) return canvas;
    if (canvas) this.freeCanvas(canvas);
    else this.held.push(style);
    const { gl } = this;
    const float = look.hdr && !!gl.getExtension('EXT_color_buffer_float');
    const color = float ? gl.RGBA16F : gl.RGBA8;
    const most = gl.getInternalformatParameter(gl.RENDERBUFFER, color, gl.SAMPLES)?.[0] ?? 0;
    const samples = Math.min(look.samples ?? 0, most);
    const image = (format: number, filter: number, levels = 1) => {
      const id = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + 15);
      gl.bindTexture(gl.TEXTURE_2D, id);
      gl.texStorage2D(gl.TEXTURE_2D, levels, format, width, height);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return id;
    };
    const smooth = !look.lines || look.soft;
    const levels = look.blurs ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1;
    const scene = image(color, smooth ? gl.LINEAR : gl.NEAREST, levels);
    const depth = image(gl.DEPTH_COMPONENT24, gl.NEAREST);
    const copy = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, copy);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scene, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    const work = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, work);
    const buffers = [
      [color, gl.COLOR_ATTACHMENT0],
      [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
    ].map(([format, slot]) => {
      const buffer = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, buffer);
      return buffer;
    });
    return (style.canvas = { width, height, work, copy, scene, depth, buffers });
  }

  private makeSunMap(size: number): SunMap {
    const { gl } = this;
    const depth = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + 15);
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const target = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers([gl.NONE]);
    return { target, depth, drawn: false };
  }

  private free(style: Style, sunToo: boolean) {
    const { gl } = this;
    if (style.canvas) this.freeCanvas(style.canvas);
    style.canvas = undefined;
    this.held = this.held.filter(each => each !== style);
    if (!sunToo || !style.sunMap) return;
    gl.deleteFramebuffer(style.sunMap.target);
    gl.deleteTexture(style.sunMap.depth);
    style.sunMap = undefined;
  }
  private freeCanvas(canvas: Canvas) {
    const { gl } = this;
    for (const each of [canvas.work, canvas.copy]) gl.deleteFramebuffer(each);
    for (const each of [canvas.scene, canvas.depth]) gl.deleteTexture(each);
    for (const each of canvas.buffers) gl.deleteRenderbuffer(each);
  }

  /** The sun sees the whole map at once, so its picture only changes if something moves. */
  private aimSun(look: Look) {
    const { low, high, sun } = this.map;
    const z = unit(look.sun ?? sun);
    const x = unit([z[2], 0, -z[0]]);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const matrix = new Float32Array(16);
    [x, y, z.map(n => -n)].forEach((axis, k) => {
      let [least, most] = [Infinity, -Infinity];
      for (let i = 0; i < 8; i++) {
        const along = axis.reduce(
          (sum, n, j) => sum + n * ((i >> j) & 1 ? high[j] + 120 * Number(j === 1) : low[j]),
          0
        );
        least = Math.min(least, along);
        most = Math.max(most, along);
      }
      const scale = 2 / (most - least + 32);
      for (let j = 0; j < 3; j++) matrix[j * 4 + k] = axis[j] * scale;
      matrix[12 + k] = (-(most + least) / 2) * scale;
    });
    matrix[15] = 1;
    return matrix;
  }

  /** Trade sharpness for smoothness, once it is clear that this machine needs it. */
  private pace(lapse: number) {
    const slow = lapse > 1 / 45;
    this.slow = slow ? this.slow + 1 : Math.max(0, this.slow - 2);
    this.late = this.slow ? this.late + (slow ? lapse : 0) : 0;
    if (this.slow < 30 || this.quality <= 0.5) return;
    // The slower it was, the bigger the step, so that it is over in one or two.
    const step = Math.sqrt(1 / 60 / (this.late / this.slow));
    this.quality = Math.max(0.5, this.quality * Math.min(0.85, Math.max(0.6, step)));
    this.slow = this.late = 0;
  }
}

const unit = (v: number[]) => v.map(n => n / Math.hypot(...v));

const view = new Float32Array(16);
const lens = new Float32Array(16);
/** Fills in uViewProjection and uInverse. `fitX` and `fitY`: the part of the picture that is on screen. */
function aim(
  now: Float32Array,
  eye: Float32Array,
  ahead: Float32Array,
  aspect: number,
  fitX: number,
  fitY: number
) {
  const flat = Math.hypot(ahead[0], ahead[2]);
  const [sx, sz] = [-ahead[2] / flat, ahead[0] / flat];
  const [ux, uy, uz] = [-sz * ahead[1], sz * ahead[0] - sx * ahead[2], sx * ahead[1]];
  view.set([sx, ux, -ahead[0], 0, 0, uy, -ahead[1], 0, sz, uz, -ahead[2], 0]);
  view[12] = -(sx * eye[0] + sz * eye[2]);
  view[13] = -(ux * eye[0] + uy * eye[1] + uz * eye[2]);
  view[14] = ahead[0] * eye[0] + ahead[1] * eye[1] + ahead[2] * eye[2];
  view[15] = 1;
  const zoom = 1 / Math.tan(halfAngle(aspect));
  lens[0] = (zoom / aspect) * fitX;
  lens[5] = zoom * fitY;
  lens[8] = 1 - fitX;
  lens[9] = 1 - fitY;
  lens[10] = (FAR + NEAR) / (NEAR - FAR);
  lens[11] = -1;
  lens[14] = (2 * FAR * NEAR) / (NEAR - FAR);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += lens[k * 4 + j] * view[i * 4 + k];
      now[i * 4 + j] = sum;
    }

  // Undo the lens, then the view. Simpler and steadier than inverting the product.
  const [a, b, c] = [1 / lens[0], 1 / lens[5], 1 / lens[14]];
  for (let j = 0; j < 3; j++) {
    now[16 + j] = view[j * 4] * a;
    now[20 + j] = view[j * 4 + 1] * b;
    now[24 + j] = eye[j] * c;
    now[28 + j] =
      view[j * 4] * a * lens[8] +
      view[j * 4 + 1] * b * lens[9] -
      view[j * 4 + 2] +
      eye[j] * lens[10] * c;
  }
  now[19] = now[23] = 0;
  now[27] = c;
  now[31] = lens[10] * c;
}
