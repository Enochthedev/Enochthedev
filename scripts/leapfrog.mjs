// Draws two frogs playing leapfrog across the last year of contributions.
// GITHUB_TOKEN=... node scripts/leapfrog.mjs <login> <output folder>
import { mkdirSync, writeFileSync } from 'node:fs';

const [login, out = 'dist'] = process.argv.slice(2);
const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    query: `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{weekday contributionCount contributionLevel}}}}}}`,
    variables: { login },
  }),
});
const calendar = (await res.json()).data?.user?.contributionsCollection?.contributionCalendar;
if (!calendar) throw new Error('No calendar came back');

const CELL = 12, STEP = 15, LEFT = 18, TOP = 58;
const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
const themes = {
  light: { pads: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'], text: '#59636e', ring: '#2a4190' },
  dark: { pads: ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'], text: '#9198a1', ring: '#d5ddec' },
};
const width = LEFT * 2 + calendar.weeks.length * STEP, height = TOP + 7 * STEP + 34;
const n = (v) => +v.toFixed(2);
const middle = (week, day) => [LEFT + week * STEP + CELL / 2, TOP + day * STEP + CELL / 2];

// One landing a week, on its busiest day. Quiet weeks are jumped over.
const landings = calendar.weeks.flatMap(({ contributionDays: days }, week) => {
  const best = days.reduce((a, b) => (b.contributionCount > a.contributionCount ? b : a));
  return best.contributionCount ? [middle(week, best.weekday)] : [];
});
const start = [[LEFT - 4, TOP + 48], [LEFT + 10, TOP + 48]];
const HOP = 0.42, REST = 1.6;
const total = landings.length * HOP + REST;
const pct = (t) => n((t / total) * 100);

// The frogs take turns, so each leap goes over the other frog.
const frogs = [0, 1].map((me) => {
  let at = start[me];
  const move = [[0, at]], air = [];
  landings.forEach((to, i) => {
    if (i % 2 !== me) return;
    const t = i * HOP, high = 30 + Math.abs(to[0] - at[0]) * 0.25;
    move.push([t, at]);
    for (const k of [0.17, 0.33, 0.5, 0.67, 0.83]) move.push([t + HOP * k, [at[0] + (to[0] - at[0]) * k, at[1] + (to[1] - at[1]) * k - high * 4 * k * (1 - k)]]);
    move.push([t + HOP, to]);
    air.push([t, t + HOP]);
    at = to;
  });
  move.push([total, at]);
  return { move, air, end: at };
});
const css = frogs.map(({ move, air, end }, i) => `
@keyframes go${i}{${move.map(([t, [x, y]]) => `${pct(t)}%{transform:translate(${n(x)}px,${n(y)}px)}`).join('')}}
@keyframes air${i}{0%{opacity:0}${air.map(([a, b]) => `${pct(a)}%{opacity:1}${pct(b)}%{opacity:0}`).join('')}100%{opacity:0}}
@keyframes sit${i}{0%{opacity:1}${air.map(([a, b]) => `${pct(a)}%{opacity:0}${pct(b)}%{opacity:1}`).join('')}100%{opacity:1}}
.f${i}{transform:translate(${n(end[0])}px,${n(end[1])}px);animation:go${i} ${n(total)}s linear infinite}
.f${i} .air{opacity:0;animation:air${i} ${n(total)}s step-end infinite}
.f${i} .sit{animation:sit${i} ${n(total)}s step-end infinite}`).join('') + `
@keyframes ring{0%{transform:scale(.4);opacity:.9}${pct(0.7)}%{transform:scale(1.7);opacity:0}100%{transform:scale(1.7);opacity:0}}
.r{fill:none;stroke-width:1.5;opacity:0;transform-box:fill-box;transform-origin:center;animation:ring ${n(total)}s ease-out infinite}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

const frog = (i, body, dark) => `<g class="f${i}">
<g class="sit"><ellipse cx="-5" cy="1" rx="6" ry="5" fill="${dark}"/><path d="M-9 5q6 3 9 0M4 2l2 4h4" stroke="${dark}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M-9 3C-9-5 0-9 6-8q6 1 6 5 0 6-9 7Z" fill="${body}"/><circle cx="6" cy="-8.5" r="3.6" fill="${body}"/><circle cx="6.8" cy="-8.8" r="2.3" fill="#fff"/><circle cx="7.5" cy="-8.8" r="1.2" fill="#121830"/><path d="M6-2q3 1 5.4-1" stroke="${dark}" stroke-width="1.1" stroke-linecap="round" fill="none"/></g>
<g class="air"><path d="M-7 1l-6 1-4 5h-4M4 2l5 4h4" stroke="${dark}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M-10 2C-7-5 0-8 7-8q6 1 5 5-3 6-13 6Z" fill="${body}"/><circle cx="7" cy="-8.5" r="3.6" fill="${body}"/><circle cx="7.8" cy="-8.8" r="2.3" fill="#fff"/><circle cx="8.6" cy="-8.8" r="1.2" fill="#121830"/></g>
</g>`;

mkdirSync(out, { recursive: true });
for (const [name, theme] of Object.entries(themes)) {
  const pads = calendar.weeks.flatMap(({ contributionDays }, w) => contributionDays.map((d) =>
    `<rect x="${LEFT + w * STEP}" y="${TOP + d.weekday * STEP}" width="${CELL}" height="${CELL}" rx="3" fill="${theme.pads[LEVELS.indexOf(d.contributionLevel)]}"/>`)).join('');
  const rings = landings.map(([x, y], i) => `<circle class="r" cx="${x}" cy="${y}" r="9" stroke="${theme.ring}" style="animation-delay:${n((i + 1) * HOP)}s"/>`).join('');
  const label = `${calendar.totalContributions.toLocaleString('en')} contributions in the last year, one leap at a time`;
  writeFileSync(`${out}/leapfrog-${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Two frogs playing leapfrog over ${label}"><style>${css}</style>${pads}${rings}${frog(0, '#5bbf3a', '#38862a')}${frog(1, '#f2a93b', '#b9741a')}<text x="${LEFT}" y="${height - 10}" font-family="ui-sans-serif,-apple-system,Segoe UI,sans-serif" font-size="12" fill="${theme.text}">${label}</text></svg>\n`);
}
console.log(`${landings.length} leaps, ${n(total)}s a lap`);
