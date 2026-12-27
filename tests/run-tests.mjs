// BotArena self-tests. Extracts the pure engine from game/index.html and
// verifies determinism, bidding rules, seat swapping, league scoring,
// version comparison, log validation, and the offline single-file claim.
// Run: node tests/run-tests.mjs   (exit code 0 = all pass)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, '..', 'game', 'index.html'), 'utf8');
const engineSrc = html.split('/*ENGINE_START*/')[1].split('/*ENGINE_END*/')[0];
const E = eval(engineSrc + ';BotArenaEngine');

let passed = 0, failed = 0;
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`PASS  ${name}${detail ? '  — ' + detail : ''}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? '  — ' + detail : ''}`); }
}
const leagueIds = E.BOTS.filter(b => b.league).map(b => b.id);

/* 1. Determinism: same seed + same bots => byte-identical log & hash */
{
  const a = E.runMatch('adaptive', 'margin', 'arena-001');
  const b = E.runMatch('adaptive', 'margin', 'arena-001');
  check('determinism: identical canonical log', E.canonical(a) === E.canonical(b));
  check('determinism: identical hash', a.hash === b.hash && a.shortHash === b.shortHash, `hash=${a.hash} short=${a.shortHash}`);
  const c = E.runMatch('random', 'sniper', 'seed-42');
  const d = E.runMatch('random', 'sniper', 'seed-42');
  check('determinism: seeded-random bot reproducible', c.hash === d.hash, `hash=${c.shortHash}`);
  const other = E.runMatch('adaptive', 'margin', 'arena-002');
  check('different seed => different order sequence', E.canonical(a.orders) !== E.canonical(other.orders));
}

/* 2. Order generation ranges */
{
  let ok = true, sizes = new Set(), caps = new Set();
  for (let s = 0; s < 200; s++) {
    const orders = E.generateOrders('range-' + s);
    if (orders.length !== 30) ok = false;
    for (const o of orders) {
      sizes.add(o.size); caps.add(o.cap);
      if (o.size < 1 || o.size > 5 || o.cap < 8 || o.cap > 28) ok = false;
    }
  }
  check('orders: 30 per match, size 1-5, cap 8-28 (200 seeds)', ok,
    `sizes seen=${[...sizes].sort().join(',')} cap range=${Math.min(...caps)}-${Math.max(...caps)}`);
}

/* 3. Rule legality across every pairing, recomputed independently */
{
  let entriesChecked = 0, violations = [];
  for (const aId of leagueIds) for (const bId of leagueIds) {
    if (aId === bId) continue;
    for (let k = 1; k <= 8; k++) {
      const log = E.runMatch(aId, bId, 'rules-' + k);
      let cum = { A: 0, B: 0 };
      for (const leg of log.legs) {
        const cap = { A: 24, B: 24 };
        for (const e of leg.entries) {
          entriesChecked++;
          if (e.cost !== 3 * e.size) violations.push('cost');
          for (const role of ['A', 'B']) {
            const bid = e.bidsByRole[role];
            const seat = e.seatRoles.indexOf(role);
            const valid = e.validBySeat[seat];
            if (valid && !(Number.isInteger(bid) && bid > e.cost && bid <= e.cap && cap[role] >= e.size))
              violations.push(`valid-bid ${aId}/${bId} leg${e.leg} #${e.index}`);
            if (!valid && bid !== null && Number.isInteger(bid) && bid > e.cost && bid <= e.cap && cap[role] >= e.size)
              violations.push(`wrongly-invalid ${aId}/${bId} leg${e.leg} #${e.index}`);
          }
          const validBids = [0, 1].filter(s => e.validBySeat[s]).map(s => ({ seat: s, bid: e.bidsBySeat[s] }));
          let expectSeat = -1;
          if (validBids.length) {
            validBids.sort((x, y) => x.bid - y.bid || x.seat - y.seat);
            expectSeat = validBids[0].seat;
          }
          if (e.winnerSeat !== expectSeat) violations.push(`winner ${aId}/${bId} leg${e.leg} #${e.index}`);
          if (e.winnerRole) {
            if (e.profit !== e.bidsByRole[e.winnerRole] - e.cost) violations.push('profit');
            cap[e.winnerRole] -= e.size;
            cum[e.winnerRole] += e.profit;
          } else if (e.profit !== 0) violations.push('profit-no-winner');
          if (cap.A < 0 || cap.B < 0) violations.push('negative-capacity');
          if (e.capacityAfterByRole.A !== cap.A || e.capacityAfterByRole.B !== cap.B) violations.push('capacity-track');
          if (e.cumulativeAfter.A !== cum.A || e.cumulativeAfter.B !== cum.B) violations.push('score-track');
        }
      }
      if (log.totals.A !== cum.A || log.totals.B !== cum.B) violations.push('totals');
      const expectResult = cum.A > cum.B ? 'A' : cum.B > cum.A ? 'B' : 'draw';
      if (log.result !== expectResult) violations.push('result');
    }
  }
  check(`rules: legality/winner/profit/capacity/score recomputed (${entriesChecked} orders, all pairings)`,
    violations.length === 0, violations.slice(0, 5).join('; '));
}

/* 4. Seat swapping: same orders, seats exchanged in leg 2 */
{
  const log = E.runMatch('volume', 'balanced', 'swap-1');
  check('swap: leg1 seats A/B, leg2 seats B/A',
    log.legs[0].seatRoles.join() === 'A,B' && log.legs[1].seatRoles.join() === 'B,A');
  const seq = leg => leg.entries.map(e => e.size + '/' + e.cap).join(' ');
  check('swap: identical order sequence both legs', seq(log.legs[0]) === seq(log.legs[1]));
  check('swap: capacity resets to 24 in leg 2',
    log.legs[1].entries[0].capacityAfterByRole.A >= 24 - 5 &&
    log.legs[0].capacities.A <= 24 && log.legs[1].capacities.B <= 24);
}

/* 5. Tie-break: fixed seat 0 priority, priority follows the seat */
{
  const alwaysMin = id => ({ id, name: id, en: id, decide: s => (s.order.cap > s.cost && s.capacity >= s.order.size ? s.cost + 1 : null) });
  const log = E.runMatchWithBots(alwaysMin('x'), alwaysMin('y'), 'tie-1');
  // Note: as seat 0 keeps winning ties it spends capacity first, so later
  // orders may be won by seat 1 as the only valid bidder. The tie rule
  // itself is: whenever both bids are valid and equal, seat 0 wins.
  const tied = E.flatEntries(log).filter(e => e.validBySeat[0] && e.validBySeat[1] && e.bidsBySeat[0] === e.bidsBySeat[1]);
  check('tie: every tied order won by seat 0', tied.length > 0 &&
    tied.every(e => e.winnerSeat === 0 && e.reason === 'tie-seat-priority'),
    `${tied.length} tied orders`);
  check('tie: leg1 ties go to A, leg2 ties go to B (priority follows seat)',
    tied.filter(e => e.leg === 0).every(e => e.winnerRole === 'A') &&
    tied.filter(e => e.leg === 1).every(e => e.winnerRole === 'B'));
}

/* 6. Invalid bids are rejected with reasons */
{
  const mk = (id, decide) => ({ id, name: id, en: id, decide });
  const cases = [
    ['bid == cost', mk('bad1', s => s.cost), 'not-above-cost'],
    ['bid > cap', mk('bad2', s => s.order.cap + 1), 'above-cap'],
    ['non-integer bid', mk('bad3', s => s.cost + 1.5), 'not-integer'],
  ];
  for (const [label, bot, reason] of cases) {
    const log = E.runMatchWithBots(bot, mk('pass', () => null), 'invalid-1');
    const entries = E.flatEntries(log);
    check(`invalid: ${label} never wins, reason recorded`,
      entries.every(e => e.winnerRole === null) &&
      entries.some(e => e.checkBySeat[e.seatRoles.indexOf('A')] === reason));
  }
  // Bot that keeps bidding after capacity is exhausted
  const greedy = mk('greedy', s => (s.order.cap > s.cost ? s.cost + 1 : null));
  const log = E.runMatchWithBots(greedy, mk('pass2', () => null), 'invalid-2');
  const entries = E.flatEntries(log);
  check('invalid: bidding without capacity rejected',
    entries.some(e => e.checkBySeat[e.seatRoles.indexOf('A')] === 'insufficient-capacity') &&
    entries.every(e => e.capacityAfterByRole.A >= 0));
  const bothPass = E.runMatchWithBots(mk('p1', () => null), mk('p2', () => null), 'draw-1');
  check('both pass => 0:0 draw', bothPass.totals.A === 0 && bothPass.totals.B === 0 && bothPass.result === 'draw');
}

/* 7. League scoring: 3/1/0, round robin, matrix symmetry, sort order */
{
  const res = E.runLeague(leagueIds, 'league', 20);
  const pairs = leagueIds.length * (leagueIds.length - 1) / 2;
  check('league: match count = pairs x seeds', res.matches === pairs * 20, `${res.matches} matches`);
  check('league: every bot played (n-1) x seeds', res.table.every(r => r.played === (leagueIds.length - 1) * 20));
  check('league: points = 3W + D', res.table.every(r => r.points === 3 * r.wins + r.draws));
  check('league: W+D+L = played', res.table.every(r => r.wins + r.draws + r.losses === r.played));
  let sym = true;
  for (const x of leagueIds) for (const y of leagueIds) {
    if (x === y) continue;
    const a = res.matrix[x][y], b = res.matrix[y][x];
    if (a.w !== b.l || a.d !== b.d || a.l !== b.w) sym = false;
  }
  check('league: head-to-head matrix symmetric', sym);
  let sorted = true;
  for (let i = 1; i < res.table.length; i++)
    if (res.table[i - 1].points < res.table[i].points) sorted = false;
  check('league: table sorted by points', sorted,
    res.table.map(r => `${r.id}:${r.points}`).join(' '));
  const again = E.runLeague(leagueIds, 'league', 20);
  check('league: reproducible', E.canonical(res.table) === E.canonical(again.table));
}

/* 8. Version comparison consistency */
{
  const res = E.compareVersions('adaptive-v1', 'adaptive', ['volume', 'margin', 'sniper'], 'versus', 10);
  check('versions: games = 3 opponents x 10 seeds per version', res.games === 30);
  check('versions: per-opponent scores sum to aggregate',
    res.perOpponent.reduce((s, r) => s + r.X.score, 0) === res.agg.X.score &&
    res.perOpponent.reduce((s, r) => s + r.Y.score, 0) === res.agg.Y.score);
  check('versions: changed orders really changed winner or version profit',
    res.changed.every(c => c.xWinner !== c.yWinner || c.xProfit !== c.yProfit),
    `${res.changed.length} changed of ${res.games * 60}`);
  check('versions: W+D+L = games for both', ['X', 'Y'].every(k =>
    res.agg[k].wins + res.agg[k].draws + res.agg[k].losses === res.games),
    `X avg=${res.agg.X.avgScore.toFixed(1)} Y avg=${res.agg.Y.avgScore.toFixed(1)}`);
}

/* 9. Log export/import validation + tamper detection */
{
  const log = E.runMatch('sniper', 'random', 'export-1');
  const roundTrip = JSON.parse(JSON.stringify(log));
  const v = E.validateLog(roundTrip);
  check('log: JSON round-trip validates, hash ok', v.ok && v.hashOk, `short=${log.shortHash}`);
  const tampered = JSON.parse(JSON.stringify(log));
  tampered.totals.A += 1;
  const vt = E.validateLog(tampered);
  check('log: tampered log fails hash check', vt.ok && !vt.hashOk);
  check('log: garbage rejected', !E.validateLog({ hello: 1 }).ok && !E.validateLog(null).ok);
}

/* 10. Explanations + required bots */
{
  check('bots: at least 4 league bots incl. volume/margin/adaptive/random',
    leagueIds.length >= 4 && ['volume', 'margin', 'adaptive', 'random'].every(id => leagueIds.includes(id)),
    leagueIds.join(','));
  const log = E.runMatch('adaptive', 'margin', 'arena-001');
  const texts = E.flatEntries(log).map(e => E.explainEntry(e, '自适应', '保利润'));
  check('explain: every order explained with bids and verdict',
    texts.every(t => t.length > 30 && t.includes('出价')));
}

/* 11. Offline single-file guarantees */
{
  check('offline: no http(s) URLs', !/https?:\/\//.test(html));
  check('offline: no external script/link/img resources', !/<script[^>]+src=|<link[^>]+href=|<img[^>]+src=/.test(html));
  check('offline: no fetch/XHR/WebSocket', !/fetch\(|XMLHttpRequest|WebSocket/.test(html));
  const engineCode = engineSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  check('determinism: engine uses no Math.random / Date.now',
    !/Math\.random|Date\.now|new Date/.test(engineCode));
  check('ui: five views present', ['arena', 'replay', 'leaderboard', 'versions', 'developer']
    .every(v => html.includes(`id="view-${v}"`)));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
