import type { Kit, Layer } from '../../look';

/** Where, how high above the ground, and what is still missing there. */
const list: [number, number, number, string][] = [
  [640, 500, 62, 'all this'],
  [620, -20, 40, 'river'],
  [560, -420, 40, 'river'],
  [330, -760, 40, 'waterfall?'],
  [1430, 830, 40, 'river'],
  [715, -540, 190, 'real tree'],
  [235, -212, 190, 'another real tree'],
  [440, 110, 40, 'grass'],
  [-515, 230, 235, 'hut'],
  [-300, 400, 60, 'door'],
  [1000, 420, 110, 'texture this rock'],
  [900, -600, 60, 'less bright'],
  [1250, -480, 300, 'sky'],
  [-300, -500, 60, 'something on this hill'],
  [-560, 900, 60, 'something on this one too'],
  [500, 900, 70, 'shadows'],
  [1520, 1000, 60, 'blog'],
  [2076, 690, 60, 'better view'],
  [2000, -300, 60, 'remove all @todos'],
  [100, 640, 50, 'jungle'],
];

const [WIDE, HIGH, ROWS] = [1024, 104, list.length];

/** Notes on sticks, facing whoever reads them, in the type of that year's page. */
export function notes(kit: Kit): Layer[] {
  const sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = [WIDE, HIGH * ROWS];
  const pen = sheet.getContext('2d')!;
  pen.textBaseline = 'middle';
  const spots = list.flatMap(([x, z, up, text], i) => {
    pen.font = '52px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    const note = `@todo ${text}`;
    const wide = Math.ceil(pen.measureText(note).width) + 56;
    pen.fillStyle = '#fff';
    pen.beginPath();
    pen.roundRect(3, i * HIGH + 5, wide - 6, HIGH - 10, 16);
    pen.fill();
    pen.lineWidth = 3;
    pen.strokeStyle = '#333';
    pen.stroke();
    pen.fillStyle = '#333';
    pen.fillText(note, 28, (i + 0.52) * HIGH);
    return [x, kit.map.ground.at(x, z), z, up, i, wide / WIDE];
  });
  const at = new Float32Array(spots.flatMap((n, i) => (i % 6 < 4 ? n : [])));
  const row = new Float32Array(spots.flatMap((n, i) => (i % 6 < 4 ? [] : n)));
  const vertex = (stick: boolean) => /* glsl */ `
in vec2 aCorner, aRow;
in vec4 aNote;
out vec2 vUv;
void main() {
  vec3 to = uEye - aNote.xyz;
  vec3 side = normalize(vec3(to.z, 0, -to.x));
  float far = length(to), size = max(15.0, far * 0.025);
  float wide = aRow.y * ${(WIDE / HIGH).toFixed(3)} * size;
  vec3 at = aNote.xyz;
  ${
    stick
      ? 'at += side * aCorner.x * max(0.5, far * 0.0012) + vec3(0, aCorner.y * aNote.w, 0);'
      : 'at += side * aCorner.x * wide * 0.5 + vec3(0, aNote.w + aCorner.y * size, 0);'
  }
  vUv = vec2((aCorner.x * 0.5 + 0.5) * aRow.y, (aRow.x + 1.0 - aCorner.y) / ${ROWS}.0);
  gl_Position = uViewProjection * vec4(at, 1.0);
}`;
  const shape = {
    attributes: {
      aCorner: { data: new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]), size: 2 as const },
      aRow: { data: row, size: 2 as const, each: 1 },
      aNote: { data: at, size: 4 as const, each: 1 },
    },
    mode: 'strip' as const,
    both: true,
  };
  return [
    {
      ...shape,
      vertex: vertex(true),
      fragment: 'void main() { oColor = vec4(vec3(0.2), 1.0); }',
    },
    {
      ...shape,
      kind: 'glass',
      blend: 'mix',
      vertex: vertex(false),
      textures: { uNotes: kit.texture({ from: sheet, mips: true, clamp: true }) },
      fragment: /* glsl */ `
uniform sampler2D uNotes;
in vec2 vUv;
void main() {
  vec4 note = texture(uNotes, vUv, -0.6);
  oColor = vec4(note.rgb / max(note.a, 0.01), note.a);
}`,
    },
  ];
}
