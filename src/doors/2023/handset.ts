/** The zucchini. One flat quad: its roundness is worked out per pixel, so nothing is traced. */
import { KEYS } from './sound';

/** The vegetable's own units. `--u` in the stylesheet is one of them in pixels. */
export const WIDTH = 300;
export interface Build {
  height: number;
  top: number;
  length: number;
  ear: number;
  rows: number;
  gap: number;
  key: number;
}
/** All of it, for a wide window. */
export const WHOLE: Build = {
  height: 730,
  top: 62,
  length: 640,
  ear: 128,
  rows: 308,
  gap: 68,
  key: 29,
};
/** Only the top half, coming up from the bottom of a phone. */
export const HALF: Build = {
  height: 380,
  top: 44,
  length: 640,
  ear: -99,
  rows: 146,
  gap: 58,
  key: 26.5,
};

const LETTERS = ['', 'abc', 'def', 'ghi', 'jkl', 'mno', 'pqrs', 'tuv', 'wxyz', '', '', ''];

export const bend = (build: Build, y: number) =>
  10 * Math.sin((Math.PI * (y - build.top)) / build.length) - 5;
export const keyAt = (build: Build, i: number): [x: number, y: number] => {
  const y = build.rows + Math.floor(i / 3) * build.gap;
  return [WIDTH / 2 + bend(build, y) + ((i % 3) - 1) * 65, y];
};

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.;
  gl_Position = vec4(p, 0, 1);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform float dots;      // device pixels per unit
uniform float height;
uniform vec4 build;      // top, length, ear, key radius
uniform vec4 keys[12];   // x, y, pressed, size
uniform vec2 light;
uniform float roll;
uniform float voice;
uniform float dusk;      // 1 when the slices are the light in the room
out vec4 color;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float girth(float y) {
  float t = (y - build.x) / build.y;
  if (t <= 0. || t >= 1.) return 0.;
  float a = 1. - min(t / .17, 1.), b = 1. - min((1. - t) / .15, 1.);
  float round = pow(1. - pow(a, 2.5), .42) * pow(1. - pow(b, 2.4), .44);
  return 118. * mix(.80, 1., smoothstep(.0, .8, t)) * round;
}
float middle(float y) {
  return ${WIDTH / 2}. + 10. * sin(3.14159 * (y - build.x) / build.y) - 5.;
}
/* A kitchen at night: a warm ceiling, one window and a row of bulbs. */
vec3 room(vec3 r) {
  vec3 c = mix(vec3(.05, .045, .04), vec3(.42, .37, .29), smoothstep(-.2, .9, r.y));
  float window = smoothstep(.09, .0, abs(r.x + .52) - .1) * smoothstep(.12, .0, abs(r.y - .16) - .46);
  window *= 1. - .75 * smoothstep(.022, .0, abs(r.y - .2) - .008);
  c += window * vec3(1.35, 1.4, 1.38);
  c += smoothstep(.09, .02, length(r.xy - vec2(.66, .52))) * vec3(1.8, 1.45, .9);
  c += smoothstep(.07, .015, length(r.xy - vec2(.76, .36))) * vec3(1.3, 1., .6);
  return c;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, 0) / dots;
  p.y = height - gl_FragCoord.y / dots;
  vec4 sum = vec4(0);

  /* its shadow on the page */
  vec2 q = p - vec2(4., 12.);
  vec2 half_ = vec2(104. , build.y * .5 - 3.) - 88.;
  vec2 o = abs(q - vec2(middle(q.y), build.x + build.y * .5)) - half_;
  float d = max(length(max(o, 0.)) - 88., 0.);
  sum.a = .30 * exp(-d * d / 150.);

  /* skin */
  float R = girth(p.y);
  float x = p.x - middle(p.y);
  if (R > 0.) {
    float slope = (girth(p.y + .7) - girth(p.y - .7)) / 1.4;
    float s = clamp(x / R, -1., 1.);
    float turn = asin(s);
    float around = turn + roll;
    float along = (p.y - build.x) / build.y;
    float z = sqrt(max(1. - s * s, 0.));
    float ribs = 4.5;
    float rib = sin(around * ribs * 2.);
    float crown = smoothstep(.22, .0, along) + smoothstep(.86, 1., along);
    float dent = rib * (.10 + .24 * crown);
    dent += (noise(vec2(around * 9., p.y * .035)) - .5) * .16;
    float lean = turn + dent;
    vec3 n = normalize(vec3(sin(lean), slope * -1., max(cos(lean), .02)));
    n.y = -n.y;
    n = normalize(n + .035 * vec3(noise(p * .5) - .5, noise(p * .5 + 9.) - .5, 0));

    float grain = noise(vec2(around * 26., p.y * .05)) * .6 + noise(vec2(around * 60., p.y * .13)) * .4;
    float stripe = smoothstep(.1, .95, cos(around * ribs * 2.) * .5 + .5);
    vec3 skin = mix(vec3(.004, .017, .007), vec3(.020, .062, .017), stripe * .6 + grain * .45);
    skin = mix(skin, vec3(.07, .14, .03), crown * .4 * grain);
    /* scars and freckles, as in the photo */
    vec2 cell = vec2(around * 13., p.y * .1);
    vec2 id = floor(cell);
    float dot_ = length((fract(cell) - .5 - (vec2(hash(id), hash(id + 7.)) - .5) * .7) * vec2(1., 1.2));
    skin = mix(skin, vec3(.55, .58, .33), smoothstep(.11, .04, dot_) * step(.8, hash(id + 3.)) * .75);
    float scar = smoothstep(.76, .86, noise(vec2(around * 34., p.y * .11 + 40.))) * smoothstep(.62, .9, noise(vec2(around * 2.2 + 5., p.y * .008 + 11.)));
    skin = mix(skin, vec3(.40, .40, .24), scar * .7);

    vec3 l = normalize(vec3(light, 1.1));
    float diffuse = max(dot(n, l), 0.);
    vec3 r = reflect(vec3(0, 0, -1), n);
    r.xy += (light - vec2(-.45, .6)) * .35;
    float fresnel = .085 + .7 * pow(1. - z, 4.);
    vec3 c = skin * (.5 + 2.2 * diffuse) + room(r) * fresnel * (.7 + .8 * grain) * (1. - .55 * dusk);
    c += vec3(.02, .05, .012) * pow(1. - z, 2.);

    /* listening holes */
    vec2 e = p - vec2(middle(build.z), build.z);
    vec2 g = vec2(e.x / 10. + .5 * mod(floor(e.y / 8.7 + .5), 2.), e.y / 8.7);
    vec2 h = (fract(g + .5) - .5) * vec2(10., 8.7);
    vec2 at = e - h;
    float in_ = step(length(at), 25.);
    float hole = smoothstep(3.3, 2.5, length(h)) * in_;
    float lip = smoothstep(3.6, 3., length(h - vec2(.35, .9))) * in_;
    c += lip * .10 * (1. - hole);
    c = mix(c, vec3(.004, .008, .004) + voice * vec3(.42, .5, .10) * (.5 + .5 * noise(at + voice * 40.)), hole);

    c *= mix(vec3(1), vec3(.62, .78, .60), dusk);

    /* slices for keys */
    for (int i = 0; i < 12; i++) {
      vec4 k = keys[i];
      vec2 o = p - k.xy;
      float size = build.w * k.w;
      if (abs(o.x) > 64. || abs(o.y) > 64. || k.w < .02) {
        float socket = length(o) - build.w * .93;
        if (k.w < .02) c = mix(c, vec3(.42, .52, .20) * mix(.08, .75, smoothstep(-16., 16., o.y + o.x * .4)), smoothstep(.6, -.6, socket));
        continue;
      }
      float dist = length(o);
      float up = 1. - k.z;
      float shade = smoothstep(size + 3. + 8. * up, size - 3., length(o - vec2(1.5, 5.) * up));
      c *= 1. - .72 * shade;
      float lit = max(k.z, dusk * .42);
      c += lit * vec3(.62, .60, .10) * exp(-max(dist - size, 0.) / 9.) * .8;
      float edge = (dist - size) * dots;
      if (edge < 1.) {
        float rr = dist / size;
        vec2 dir = o / max(dist, .001);
        float a = atan(o.y, o.x) + float(i) * 1.7;
        /* flesh, paler outside the seed ring, with three faint chambers */
        float ripple = noise(vec2(a * 5., rr * 6. + float(i) * 9.));
        vec3 flesh = mix(vec3(.90, .89, .64), vec3(.86, .90, .60), rr);
        flesh = mix(flesh, vec3(.70, .80, .36), smoothstep(.74, .93, rr) * .85);
        flesh += (ripple - .5) * .05;
        float chamber = smoothstep(.10, .0, abs(sin(a * 1.5)) - .0) * smoothstep(.72, .4, rr) * smoothstep(.05, .3, rr);
        flesh -= chamber * vec3(.05, .04, .09);
        float slot = a * 15. / 6.28318;
        float which = floor(slot);
        vec2 seed = vec2((fract(slot) - .5) * rr * 6.28318 / 15., rr - .57 - .05 * hash(vec2(which, i)));
        float pip = length(seed * vec2(1.5, .72)) - .045;
        float sown = step(.24, hash(vec2(which, float(i) + 3.)));
        flesh = mix(flesh, vec3(.74, .74, .44), smoothstep(.06, .0, pip) * sown * .55);
        flesh = mix(flesh, vec3(.97, .96, .80), smoothstep(.014, -.02, pip) * sown * .8);
        /* rind */
        float rind = smoothstep(.875, .925, rr);
        vec3 face = mix(flesh * flesh, vec3(.022, .075, .022), rind);
        vec3 m = normalize(vec3(dir * smoothstep(.84, 1.02, rr) * vec2(1, -1) * .95 + vec2(n.x, n.y) * .22, 1.));
        float struck = max(dot(m, l), 0.);
        vec3 key = face * (.32 + .92 * struck);
        vec3 between = normalize(l + vec3(0, 0, 1));
        key += pow(max(dot(m, between), 0.), 90.) * (.10 + .55 * rind);
        key = mix(key, face * vec3(1.35, 1.22, .55) + vec3(.16, .13, 0.) * (1. - rr), lit * (1. - rind) * .85);
        c = mix(c, key, clamp(.5 - edge, 0., 1.));
      }
    }
    float cover = clamp((R - abs(x)) / sqrt(1. + slope * slope) * dots + .5, 0., 1.);
    c = pow(c / (1. + c * .28), vec3(1. / 2.2));
    sum = vec4(c, 1) * cover + sum * (1. - cover);
  }

  /* stem */
  float up = (build.x + 17. - p.y) / 58.;
  if (up > -.25 && up < 1.) {
    float sx = p.x - middle(build.x) + 19. * up * up * step(0., up);
    float w = mix(17., 9.5, smoothstep(0., .8, up)) + 8. * smoothstep(.25, -.2, up) * (.6 + .4 * cos(sx * .55));
    w += 2.5 * smoothstep(.86, .95, up);
    float s = clamp(sx / w, -1., 1.);
    float ridge = sin(asin(s) * 5. + .4);
    vec3 n = normalize(vec3(s + ridge * .22, .25, sqrt(1. - s * s) + .1));
    vec3 l = normalize(vec3(light, 1.1));
    vec3 c = mix(vec3(.11, .20, .045), vec3(.30, .40, .13), ridge * .3 + .5 * noise(vec2(sx * .8, p.y * .12)));
    c = c * (.25 + 1.1 * max(dot(n, l), 0.)) ;
    c = mix(c, vec3(.42, .44, .22), smoothstep(.93, .97, up));
    c = pow(c, vec3(1. / 2.2));
    float cover = clamp((w - abs(sx)) * dots + .5, 0., 1.) * clamp((1. - up) * 58. * dots, 0., 1.);
    cover *= smoothstep(-.02, .02, up + .19 + .05 * cos(sx * .55));
    sum = vec4(c, 1) * cover + sum * (1. - cover);
  }
  color = sum;
}`;

export function handset(stage: HTMLElement, signal: AbortSignal, onKey: (key: string) => void) {
  const element = document.createElement('div');
  element.className = 'zucchini';
  element.innerHTML =
    '<canvas aria-hidden="true"></canvas><output class="display"></output><i class="tip"></i>';
  const canvas = element.querySelector('canvas')!;
  const display = element.querySelector<HTMLElement>('.display')!;
  const tip = element.querySelector<HTMLElement>('.tip')!;
  const pad = document.createElement('div');
  pad.className = 'pad';
  pad.role = 'group';
  pad.ariaLabel = 'Keypad';
  pad.tabIndex = -1;
  const buttons = [...KEYS].map((key, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = key;
    button.ariaLabel = key === '*' ? 'star' : key === '#' ? 'pound' : key;
    if (LETTERS[i]) button.dataset.letters = LETTERS[i];
    // Tones start when the finger lands. A click without one is a keyboard or a screen reader.
    button.addEventListener('pointerdown', event => event.button || onKey(key), { signal });
    button.addEventListener('click', event => event.detail || onKey(key), { signal });
    pad.append(button);
    return button;
  });
  element.append(pad);
  stage.append(element);

  let build = WHOLE;
  /** x, y, pressed, size for each slice. */
  const keys = new Float32Array(48).fill(-1);
  const light = [-0.45, 0.6];
  let dots = 1;
  let roll = 0.4;
  let voice = 0;
  let dusk = 0;
  let stale = true;

  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false });
  const program = gl && compile(gl);
  element.toggleAttribute('data-flat', !program);
  const spot = (name: string) => (program ? gl.getUniformLocation(program, name) : null);
  const at = {
    dots: spot('dots'),
    height: spot('height'),
    build: spot('build'),
    keys: spot('keys'),
    light: spot('light'),
    roll: spot('roll'),
    voice: spot('voice'),
    dusk: spot('dusk'),
  };
  signal.addEventListener('abort', () => gl?.getExtension('WEBGL_lose_context')?.loseContext());

  function lay(next: Build, unit: number) {
    build = next;
    dots = unit * Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(WIDTH * dots);
    canvas.height = Math.round(build.height * dots);
    element.style.cssText += `;--u:${unit}px;--h:${build.height};--ear:${build.ear};--key:${build.key}`;
    tip.style.top = `calc(${build.top - 38} * var(--u))`;
    display.style.top = `calc(${build === WHOLE ? 178 : 72} * var(--u))`;
    buttons.forEach((button, i) => {
      const [x, y] = keyAt(build, i);
      keys[i * 4] = x;
      keys[i * 4 + 1] = y;
      keys[i * 4 + 2] = Math.max(0, keys[i * 4 + 2]);
      button.style.left = `calc(${x} * var(--u))`;
      button.style.top = `calc(${y} * var(--u))`;
    });
    if (program) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.uniform1f(at.dots, dots);
      gl.uniform1f(at.height, build.height);
      gl.uniform4f(at.build, build.top, build.length, build.ear, build.key);
    }
    stale = true;
  }
  /** Also call it just before copying the canvas: it is only full until the browser shows it. */
  function draw(anyway = false) {
    if (!program || !(stale || anyway)) return;
    stale = false;
    gl.uniform4fv(at.keys, keys);
    gl.uniform2f(at.light, light[0], light[1]);
    gl.uniform1f(at.roll, roll);
    gl.uniform1f(at.voice, voice);
    gl.uniform1f(at.dusk, dusk);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    element,
    display,
    tip,
    canvas,
    pad,
    buttons,
    lay,
    draw,
    get build() {
      return build;
    },
    get dots() {
      return dots;
    },
    turn(to: number, x: number, y: number) {
      if (Math.abs(to - roll) + Math.abs(x - light[0]) + Math.abs(y - light[1]) < 0.002) return;
      roll = to;
      light[0] = x;
      light[1] = y;
      stale = true;
    },
    speak(level: number) {
      if (level === voice) return;
      voice = level;
      stale = true;
    },
    dusk(on: boolean) {
      dusk = on ? 1 : 0;
      stale = true;
    },
    press(i: number, amount: number) {
      keys[i * 4 + 2] = amount;
      stale = true;
    },
    /** 1 is seated in the skin, 0 leaves an empty socket. */
    seat(i: number, size: number) {
      if (keys[i * 4 + 3] === size) return;
      keys[i * 4 + 3] = size;
      buttons[i].style.scale = `${size}`;
      stale = true;
    },
  };
}
export type Handset = ReturnType<typeof handset>;

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      console.error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : undefined;
}
