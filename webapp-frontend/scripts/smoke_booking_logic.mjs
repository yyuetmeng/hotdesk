import assert from 'node:assert/strict';
import { afterConfirm, findSeatFor, retryDayOffset, bookBlock, bookingProblem, bookingRequests, canAddSeat, firstName, rowTeamHint, toRowSeat, confirmLabel, dayDates, resultSummary } from '../src/desk/bookingLogic.js';

// Booking panel (owner 2026-10-16, preview v3): Myself = one seat; Someone else = one or several seats,
// one colleague per seat; Day = first / second (next working day) / both; then Confirm.
const days = ['2026-10-16', '2026-10-19'];
const s1 = { id: 's1', label: 'A1' }, s2 = { id: 's2', label: 'A2' };
const tan = { id: 'u1', name: 'Tan Wei Ming' }, priya = { id: 'u2', name: 'Priya Nair' };

assert.deepEqual(dayDates('first', days), ['2026-10-16']);
assert.deepEqual(dayDates('second', days), ['2026-10-19']);
assert.deepEqual(dayDates('both', days), ['2026-10-16', '2026-10-19']);

assert.deepEqual(bookingRequests({ forWho: 'me', rows: [{ seat: s1 }], dayChoice: 'first', days, preset: 'am', planId: 'p' }),
  [{ plan_id: 'p', seat_id: 's1', date: '2026-10-16', preset: 'am' }]);
assert.deepEqual(bookingRequests({ forWho: 'me', rows: [{ seat: s1 }, { seat: s2 }], dayChoice: 'both', days, preset: 'full', planId: 'p' }).map((r) => [r.seat_id, r.date]),
  [['s1', '2026-10-16'], ['s1', '2026-10-19']]);                                  // myself: only the clicked seat
assert.deepEqual(bookingRequests({ forWho: 'other', rows: [{ seat: s1, person: tan }, { seat: s2, person: priya }], dayChoice: 'both', days, preset: 'pm', planId: 'p' })
  .map((r) => [r.seat_id, r.user_id, r.date]),
  [['s1', 'u1', '2026-10-16'], ['s2', 'u2', '2026-10-16'], ['s1', 'u1', '2026-10-19'], ['s2', 'u2', '2026-10-19']]);

assert.equal(bookingProblem({ forWho: 'me', rows: [{ seat: s1 }] }), '');
assert.equal(bookingProblem({ forWho: 'other', rows: [{ seat: s1, person: tan }, { seat: s2 }], allowance: { limit: 3, left: 3 } }), 'A2 needs a person.');
assert.equal(bookingProblem({ forWho: 'other', rows: [{ seat: s1, person: tan }, { seat: s2, person: tan }], allowance: { limit: 3, left: 3 } }),
  'Tan Wei Ming is picked for more than one seat.');
assert.equal(bookingProblem({ forWho: 'other', rows: [{ seat: s1, person: tan }, { seat: s2, person: priya }], allowance: { limit: 3, left: 1 } }),
  'You can book for 1 more colleague on this day.');
assert.equal(bookingProblem({ forWho: 'other', rows: [{ seat: s1, person: tan }], allowance: { limit: 0, left: 0 } }), 'You are not allowed to book for colleagues.');
assert.equal(bookingProblem({ forWho: 'other', rows: [{ seat: s1, person: tan }, { seat: s2, person: priya }], allowance: { limit: 3, left: 2 } }), '');
assert.equal(bookingProblem({ forWho: 'other', rows: [{ seat: s1, person: tan }], allowance: null }), '');   // allowance not loaded yet: server checks
// Admins have no limit (allowance limit/left null): never blocked by the allowance.
assert.equal(bookingProblem({ forWho: 'other', rows: [{ seat: s1, person: tan }, { seat: s2, person: priya }], allowance: { limit: null, used: 4, left: null } }), '');

// Several seats: any seat free for the slot (team seats too), never the same seat twice.
const free = { id: 's3', open_to_all: true, free: { am: true }, can_book: { am: true } };
assert.equal(canAddSeat(free, 'am', ['s1']), true);
assert.equal(canAddSeat(free, 'pm', ['s1']), false);
assert.equal(canAddSeat({ ...free, open_to_all: false }, 'am', []), true);            // team seats can join (free decides)
assert.equal(canAddSeat(free, 'am', ['s3']), false);

assert.equal(confirmLabel(1), 'Confirm booking');
assert.equal(confirmLabel(4), 'Confirm 4 bookings');

assert.equal(resultSummary([{ ok: true }]), 'Booked.');
assert.equal(resultSummary([{ ok: true }, { ok: true }]), 'All 2 bookings made.');
assert.equal(resultSummary([{ ok: true }, { ok: false }, { ok: true }]), '2 of 3 bookings made. These could not be booked:');
assert.equal(resultSummary([{ ok: false }]), 'Nothing was booked:');

// After Confirm: your own new booking is not reported as "not free"; a refused booking still is.
assert.deepEqual(afterConfirm(null), { done: false, hideNotFree: false });
assert.deepEqual(afterConfirm([{ ok: true }]), { done: true, hideNotFree: true });
assert.deepEqual(afterConfirm([{ ok: true }, { ok: false }]), { done: false, hideNotFree: true });
assert.deepEqual(afterConfirm([{ ok: false }]), { done: false, hideNotFree: false });

// Team seats first: hints, per-row plans.
const f1 = { id: 'f1', label: 'F1', open_to_all: true, free: { am: true }, can_book: { am: false } };
const e1s = { seat_id: 'e1', seat_label: 'E1', plan_id: 'p1', plan_name: 'Level 1', zone: null };
assert.deepEqual(bookingRequests({ forWho: 'other', rows: [{ seat: { id: 'd2', plan_id: 'p2' }, person: tan }, { seat: s1, person: priya }],
  dayChoice: 'first', days, preset: 'am', planId: 'p' }).map((r) => r.plan_id), ['p2', 'p']);
assert.deepEqual(bookBlock({ seat: f1, preset: 'am', forWho: 'me', teamFirst: { am: e1s } }), { kind: 'team_hint', suggestion: e1s });
assert.deepEqual(bookBlock({ seat: { ...f1, open_to_all: false }, preset: 'am', forWho: 'me', teamFirst: { am: null } }), { kind: 'other_team' });
assert.equal(bookBlock({ seat: f1, preset: 'am', forWho: 'other', teamFirst: { am: e1s } }), null);
assert.deepEqual(bookBlock({ seat: { ...f1, free: { am: false } }, preset: 'am', forWho: 'other' }), { kind: 'not_free' });
assert.deepEqual(bookBlock({ seat: { ...f1, can_book: { am: false } }, preset: 'am', forWho: 'me', teamFirst: { am: null } }), { kind: 'not_free' });
assert.equal(bookBlock({ seat: { ...f1, can_book: { am: true } }, preset: 'am', forWho: 'me', teamFirst: { am: null } }), null);
assert.equal(canAddSeat({ ...f1, open_to_all: false }, 'am', []), true);
assert.equal(rowTeamHint({ seat: f1 }, { tier: 'team', seats: [e1s] }), e1s);
assert.equal(rowTeamHint({ seat: f1 }, { tier: 'open', seats: [] }), null);
assert.equal(rowTeamHint({ seat: { id: 'e1', open_to_all: true } }, { tier: 'team', seats: [e1s] }), null);
const e2s = { ...e1s, seat_id: 'e2', seat_label: 'E2' };
assert.equal(rowTeamHint({ seat: f1 }, { tier: 'team', seats: [e1s, e2s] }, ['e1']), e2s);   // another row holds E1
assert.equal(rowTeamHint({ seat: f1 }, { tier: 'team', seats: [e1s] }, ['e1']), null);
assert.equal(rowTeamHint({ seat: f1 }, { tier: 'team', seats: [e1s, e2s] }, ['f2']), e1s);
assert.deepEqual(toRowSeat(e1s), { id: 'e1', label: 'E1', plan_id: 'p1', open_to_all: false });
assert.equal(firstName('Jane Tan'), 'Jane');
// Find a seat for a colleague: only when it adds something (a team seat other than the row's, or the row's seat is not free).
const team = { tier: 'team', seats: [e1s] }, open = { tier: 'open', seats: [{ ...e1s, seat_id: 'f2', seat_label: 'F2' }] };
const freeF1 = { ...f1, free: { am: true } }, busyF1 = { ...f1, free: { am: false } };
assert.equal(findSeatFor({ row: { seat: freeF1 }, result: team, preset: 'am' }), e1s);
assert.equal(findSeatFor({ row: { seat: { id: 'e1', free: { am: true } } }, result: team, preset: 'am' }), null);   // already that seat
assert.equal(findSeatFor({ row: { seat: freeF1 }, result: open, preset: 'am' }), null);                             // free seat, open tier: nothing to add
assert.equal(findSeatFor({ row: { seat: busyF1 }, result: open, preset: 'am' }), open.seats[0]);                    // row's seat taken
assert.equal(findSeatFor({ row: { seat: toRowSeat(open.seats[0]) }, result: open, preset: 'am' }), null);           // a suggested seat counts as free
assert.equal(findSeatFor({ row: { seat: busyF1 }, result: { tier: 'none', seats: [] }, preset: 'am' }), null);
assert.equal(findSeatFor({ row: { seat: freeF1 }, result: team, preset: 'am', multi: true }), null);
assert.equal(findSeatFor({ row: { seat: freeF1 }, result: team, preset: 'am', hint: e1s }), null);
assert.equal(findSeatFor({ row: { seat: freeF1 }, result: undefined, preset: 'am' }), null);
// A failed Both-days row's suggestion retries only its own day.
assert.equal(retryDayOffset(false, days, '2026-10-19'), null);
assert.equal(retryDayOffset(true, days, '2026-10-19'), 1);
assert.equal(retryDayOffset(true, days, '2026-10-16'), 0);
console.log('booking logic smoke OK');
