import type { EraId } from '../../data/eras';
import type { Look } from '../look';

export const looks: Record<EraId, () => Promise<{ default: Look }>> = {
  '1998': () => import('./1998'),
  '2000': () => import('./2000'),
  '2001': () => import('./2001'),
  '2002': () => import('./2002'),
  '2003': () => import('./2003'),
  '2015': () => import('./2015'),
  '2018': () => import('./2018'),
  '2023': () => import('./2023'),
  '2026': () => import('./2026'),
};
