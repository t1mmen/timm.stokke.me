import type { Player } from './player';

const KEYS: Record<string, string> = {
  KeyW: 'ahead',
  ArrowUp: 'ahead',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  KeyD: 'right',
  ArrowLeft: 'turnLeft',
  ArrowRight: 'turnRight',
  Space: 'jump',
};
const STICK = 56;
/** The ring under a thumb, for the stylesheet of whoever uses this. */
export const thumbstick = /* css */ `
.stick {
  position: fixed;
  top: -56px;
  left: -56px;
  width: 112px;
  height: 112px;
  border: 2px solid #fff8;
  border-radius: 50%;
  pointer-events: none;
}
.stick::after {
  content: '';
  position: absolute;
  inset: 34px;
  border-radius: 50%;
  background: #fffb;
  translate: calc(var(--side) * 48px) calc(var(--ahead) * -48px);
}
`;

/**
 * Keys walk. A mouse drags the view, or steers it after a click. A thumb on the left
 * half of a touch screen walks and one on the right looks around.
 */
export function control(
  player: Player,
  canvas: HTMLElement,
  signal: AbortSignal,
  moved: () => void
) {
  const held = new Set<string>();
  const stick = { id: -1, x: 0, y: 0, side: 0, ahead: 0 };
  const look = { id: -1, x: 0, y: 0, from: 0, still: true };
  const ring = document.createElement('i');
  ring.className = 'stick';
  ring.hidden = true;
  canvas.after(ring);

  const on = <K extends keyof WindowEventMap>(
    name: K,
    listen: (event: WindowEventMap[K]) => void
  ) => addEventListener(name, listen, { signal });

  on('keydown', event => {
    const action = KEYS[event.code];
    // The marker has its own use for the arrows, and a button for the space bar.
    const busy =
      event.target instanceof Element && event.target.closest('.marker, a, button, summary');
    if (!action || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (busy && !event.code.startsWith('Key')) return;
    event.preventDefault();
    held.add(action);
    moved();
  });
  on('keyup', event => held.delete(KEYS[event.code]));
  on('blur', () => held.clear());

  canvas.addEventListener(
    'pointerdown',
    event => {
      canvas.focus({ preventScroll: true });
      if (event.button) return;
      const { pointerId: id, clientX: x, clientY: y } = event;
      // A captured mouse belongs to the canvas already, and asking again throws.
      if (!document.pointerLockElement) canvas.setPointerCapture(id);
      if (event.pointerType === 'touch' && x < innerWidth / 2 && stick.id < 0) {
        Object.assign(stick, { id, x, y });
        ring.hidden = false;
        ring.style.translate = `${x}px ${y}px`;
        ring.style.setProperty('--side', '0');
        ring.style.setProperty('--ahead', '0');
      } else if (look.id < 0) Object.assign(look, { id, x, y, from: event.timeStamp, still: true });
    },
    { signal }
  );
  on('pointermove', event => {
    if (document.pointerLockElement === canvas) {
      player.turn(event.movementX * 0.0025, -event.movementY * 0.0025);
      return;
    }
    const { pointerId: id, clientX: x, clientY: y } = event;
    if (id === stick.id) {
      const far = Math.max(STICK, Math.hypot(x - stick.x, y - stick.y));
      stick.side = (x - stick.x) / far;
      stick.ahead = (stick.y - y) / far;
      ring.style.setProperty('--side', String(stick.side));
      ring.style.setProperty('--ahead', String(stick.ahead));
      moved();
    } else if (id === look.id) {
      const [dx, dy] = [x - look.x, y - look.y];
      if (look.still && Math.hypot(dx, dy) < 4) return;
      // A finger turns the head. A mouse button takes hold of the picture.
      const pull = event.pointerType === 'touch' ? 0.0055 : -0.004;
      player.turn(dx * pull, -dy * pull);
      Object.assign(look, { x, y, still: false });
      moved();
    }
  });
  const release = (event: PointerEvent) => {
    if (event.pointerId === stick.id) {
      Object.assign(stick, { id: -1, side: 0, ahead: 0 });
      ring.hidden = true;
    }
    if (event.pointerId !== look.id) return;
    const click = look.still && event.type === 'pointerup' && event.timeStamp - look.from < 300;
    look.id = -1;
    if (!click) return;
    if (event.pointerType === 'touch') held.add('hop');
    else if (document.pointerLockElement) document.exitPointerLock();
    else Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
  };
  on('pointerup', release);
  on('pointercancel', release);
  signal.addEventListener('abort', () => {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    ring.remove();
  });

  let spin = 0;
  const pair = (more: string, less: string) => Number(held.has(more)) - Number(held.has(less));
  /** Once a frame, before the player steps. */
  return (lapse: number) => {
    const { wish } = player;
    wish.ahead = pair('ahead', 'back') + stick.ahead;
    wish.side = pair('right', 'left') + stick.side;
    wish.jump = held.has('jump') || held.has('hop');
    if (player.grounded) held.delete('hop');
    // Turning by key starts and stops softly, or it feels like a tank.
    spin += (pair('turnRight', 'turnLeft') * 2.3 - spin) * Math.min(1, lapse * 14);
    if (Math.abs(spin) > 0.001) player.turn(spin * lapse, 0);
  };
}
