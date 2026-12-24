import line from '../data/line.json';
import { eras } from '../data/eras';

const { days, firstYear, updated } = line;
const MOST = 31;
const WIDTH = 1000;
/** Where the counted months end, which is rarely at the end of a year. */
const end = firstYear + days.length / 12;

/** Room before the first era, for the years when there was no site yet. */
const LEAD = 0.06;

const yearOf = (date: Date | string) => {
  const d = new Date(date);
  const year = d.getUTCFullYear();
  const start = Date.UTC(year, 0);
  return year + (d.getTime() - start) / (Date.UTC(year + 1, 0) - start);
};

/**
 * Time runs at the pace of the websites: every era gets the same room on the
 * axis, and the years in between share what lies between them. These are the
 * fixed points, as [year, position].
 */
export const knots: [number, number][] = [
  [firstYear, 0],
  ...eras
    .slice(0, -1)
    .map(({ date }, i): [number, number] => [
      yearOf(date),
      LEAD + (i * (1 - LEAD)) / (eras.length - 1),
    ]),
  [end, 1],
];

const place = (year: number) => {
  if (year <= firstYear) return 0;
  const i = knots.findIndex(([y]) => year <= y);
  if (i < 0) return 1;
  const [y0, x0] = knots[i - 1];
  const [y1, x1] = knots[i];
  return x0 + ((year - y0) / (y1 - y0)) * (x1 - x0);
};

/** Where a date falls on the axis: 0 is January 1997, 1 is now. */
export const at = (date: Date | string) => place(yearOf(date));

/** Inline style that puts an element on the axis. */
export const on = (date: Date | string) => `--at:${at(date).toFixed(4)}`;

export const stops = eras.map((era, i) => ({ ...era, at: knots[i + 1][1] }));

const allYears = Array.from({ length: Math.ceil(end - firstYear) }, (_, i) => firstYear + i);

/** The years that have room for a label, on a wide screen. */
export const years = allYears
  .map(year => ({ year, at: place(year) }))
  .reduce<{ year: number; at: number }[]>((shown, next) => {
    if (!shown.length || next.at - shown.at(-1)!.at > 0.021) shown.push(next);
    return shown;
  }, []);

const sum = (months: number[]) => months.reduce((a, b) => a + b, 0);

export const yearTotals = allYears.map((year, i) => ({
  year,
  days: sum(days.slice(i * 12, i * 12 + 12)),
}));

/** The last twelve months, so it doesn't start over every January. */
export const daysInPastYear = sum(days.slice(-12));

const x = (year: number) => Number((place(year) * WIDTH).toFixed(1));
const points = days.map((n, i) => `${x(firstYear + (i + 0.5) / 12)} ${MOST - n}`).join('L');

export const plot = {
  viewBox: `0 0 ${WIDTH} ${MOST}`,
  trace: `M0 ${MOST}L${points}`,
  area: `M0 ${MOST}L${points}V${MOST}Z`,
  grid:
    yearTotals.map(({ year }) => `M${x(year)} 0V${MOST}`).join('') +
    [0, 1, 2, 3].map(i => `M0 ${(MOST * i) / 4}H${WIDTH}`).join(''),
  // One base-32 digit per month: 0–31 active days.
  digits: days.map(n => n.toString(32)).join(''),
  updated,
};
