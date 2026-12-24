import type { WorldMap } from '../../world/map';
import photo from '../../assets/eras/1998/talk-on-the-fruit.gif?url';
import { way } from './route';

const [WIDE, HIGH] = [320, 240];
function sheet(color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = HIGH;
  const ink = canvas.getContext('2d')!;
  ink.fillStyle = color;
  ink.fillRect(0, 0, WIDE, HIGH);
  return { canvas, ink };
}

/**
 * The map had two frames on the bunker's walls and a sheet of paper on the desk. What
 * goes in them: a photo of Timm on the phone, the map itself, and a to-do list.
 */
export async function hang(map: WorldMap) {
  const wall = sheet('#d9c9a4');
  wall.ink.imageSmoothingEnabled = false;
  const picture = await createImageBitmap(await (await fetch(photo)).blob());
  wall.ink.drawImage(picture, 8, 8, WIDE - 16, HIGH - 16);

  // North is to the left, so all of the desert fits.
  const plan = sheet('#e4d3a8');
  const { ink } = plan;
  const { ground, low, high } = map;
  const long = high[2] - low[2];
  const scale = (WIDE - 24) / long;
  const tall = (high[0] - low[0]) * scale;
  const place = (x: number, z: number): [number, number] => [
    12 + (z - low[2]) * scale,
    (HIGH + tall) / 2 + 12 - (x - low[0]) * scale,
  ];
  for (let j = 0; j < ground.height; j += 2)
    for (let i = 0; i < ground.width; i += 2) {
      const x = low[0] + i * ground.cell;
      const z = low[2] + j * ground.cell;
      const y = ground.at(x, z);
      const tone = Math.min(1, Math.max(0, (y + 248) / 520));
      // Rocks that reach the sky have no top to look up.
      const solid = y <= low[1] + 0.01 ? 0 : tone;
      ink.fillStyle = `rgb(${150 + solid * 40} ${108 + solid * 10} ${70 - solid * 20} / ${0.12 + solid * 0.9})`;
      ink.fillRect(...place(x, z), ground.cell * 2 * scale + 0.5, ground.cell * 2 * scale + 0.5);
    }
  ink.strokeStyle = '#b3202a';
  ink.lineWidth = 3;
  ink.setLineDash([8, 5]);
  ink.beginPath();
  for (const { x, z } of way) ink.lineTo(...place(x, z));
  ink.stroke();
  ink.setLineDash([]);
  const [bx, by] = place(230, -2300);
  ink.beginPath();
  for (const s of [-1, 1]) {
    ink.moveTo(bx - 9, by - 9 * s);
    ink.lineTo(bx + 9, by + 9 * s);
  }
  ink.stroke();
  ink.fillStyle = '#4a2c1c';
  ink.font = '700 22px Verdana, Geneva, sans-serif';
  ink.fillText('THE DESERT HIT', 14, 32);
  ink.font = '13px Verdana, Geneva, sans-serif';
  ink.fillText('3 hostages', 14, 50);
  ink.textAlign = 'right';
  ink.fillText('1 tank', WIDE - 14, 50);

  const note = sheet('#efe6cf');
  note.ink.fillStyle = '#22304f';
  note.ink.font = '700 34px Verdana, Geneva, sans-serif';
  note.ink.scale(WIDE / 240, HIGH / 320);
  ['trenches', 'bunker', 'gun', 'tank'].forEach((thing, i) => {
    note.ink.fillText(`✓ ${thing}`, 14, 60 + i * 62);
  });
  note.ink.fillText('☐ way out', 14, 60 + 4 * 62);
  return [wall.canvas, plan.canvas, note.canvas];
}
