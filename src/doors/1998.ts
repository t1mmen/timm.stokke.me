import type { Room } from '.';
import { play } from '../world/play';
import { throughTheLogo } from '../world/play/arrive';

/** jungle1, the way it looked when the .zip came down the modem. */
export const enter = (room: Room) => play(room, throughTheLogo);
