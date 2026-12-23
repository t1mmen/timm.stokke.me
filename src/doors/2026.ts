import type { Room } from '.';
import { play } from '../world/play';
import { throughTheDoor } from './2026/through';

/** The same place, 28 years later. */
export const enter = (room: Room) => play(room, throughTheDoor);
