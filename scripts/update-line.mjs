// Rebuilds src/data/line.json: how many days each month left a public trace.
// It stops at the last whole month. A month that has only begun would look like I quit.
// Run with `yarn line`.
import { writeFile } from 'node:fs/promises';

const USER = 't1mmen';
const FIRST_YEAR = 1997;
const FIRST_GITHUB_YEAR = 2010;

// Days with a dated post on the old sites, counted from the surviving captures.
// Gaps mean "nothing dated survived", not "nothing happened".
const BEFORE_GITHUB = {
  // inside3d.com news
  '1997-11': 5,
  '1997-12': 1,
  // Metropolis
  '1998-08': 1,
  '1998-09': 2,
  '1998-10': 3,
  '1998-11': 1,
  '1998-12': 1,
  '1999-01': 3,
  '1999-02': 1,
  '1999-04': 2,
  // timmstokke.com
  '2001-02': 17,
  '2001-03': 25,
  '2001-04': 12,
  '2001-05': 9,
  // blog.stokke.me
  '2006-07': 1,
  '2006-08': 3,
  '2006-09': 4,
  '2007-10': 1,
  '2008-07': 6,
  '2009-03': 3,
  '2009-04': 1,
};

async function githubDays(year) {
  const url = `https://github.com/users/${USER}/contributions?from=${year}-01-01&to=${year}-12-31`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${year}`);
  const html = await res.text();
  const cells = [...html.matchAll(/data-date="([\d-]+)" id="([^"]+)"/g)];
  if (cells.length < 365)
    throw new Error(`Expected a full calendar for ${year}, got ${cells.length} days`);
  const active = new Set(
    [...html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>\s*\d+ contribution/g)].map(m => m[1])
  );
  return cells.filter(([, , id]) => active.has(id)).map(([, date]) => date);
}

const today = new Date();
const thisYear = today.getUTCFullYear();
const years = Array.from(
  { length: thisYear - FIRST_GITHUB_YEAR + 1 },
  (_, i) => FIRST_GITHUB_YEAR + i
);
const counts = { ...BEFORE_GITHUB };
for (const date of (await Promise.all(years.map(githubDays))).flat()) {
  const month = date.slice(0, 7);
  counts[month] = (counts[month] ?? 0) + 1;
}

const months = (thisYear - FIRST_YEAR) * 12 + today.getUTCMonth();
const days = Array.from({ length: months }, (_, i) => {
  const month = new Date(Date.UTC(FIRST_YEAR, i)).toISOString().slice(0, 7);
  return counts[month] ?? 0;
});

const updated = today.toISOString().slice(0, 10);
const file = new URL('../src/data/line.json', import.meta.url);
await writeFile(file, JSON.stringify({ updated, firstYear: FIRST_YEAR, days }) + '\n');
console.log(`${days.length} months, ${days.reduce((a, b) => a + b, 0)} active days`);
