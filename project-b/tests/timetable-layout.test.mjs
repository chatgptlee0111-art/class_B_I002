import test from 'node:test';
import assert from 'node:assert/strict';
import {timetableLayout} from '../js/timetable-layout.mjs';

test('places lessons against the shared hour axis', () => {
  const layout = timetableLayout([
    {id: 'a', weekday: 1, startTime: '09:00', endTime: '09:50'},
    {id: 'b', weekday: 2, startTime: '13:00', endTime: '14:50'},
  ]);
  assert.equal(layout.firstHour, 9);
  assert.equal(layout.lastHour, 17);
  assert.equal(layout.days, 5);
  assert.equal(layout.sessions[0].top, 0);
  assert.equal(layout.sessions[1].top, 400);
  assert.ok(Math.abs(layout.sessions[0].height - 83.33) < 0.01);
});

test('shows weekend columns when weekend classes exist', () => {
  const layout = timetableLayout([{id: 's', weekday: 6, startTime: '08:30', endTime: '10:00'}]);
  assert.equal(layout.days, 7);
  assert.equal(layout.firstHour, 8);
  assert.equal(layout.sessions[0].top, 50);
});

test('puts overlapping lessons in separate lanes', () => {
  const layout = timetableLayout([
    {id: 'a', weekday: 3, startTime: '10:00', endTime: '12:00'},
    {id: 'b', weekday: 3, startTime: '11:00', endTime: '13:00'},
    {id: 'c', weekday: 3, startTime: '13:00', endTime: '14:00'},
  ]);
  assert.deepEqual(layout.sessions.map(session => [session.id, session.lane, session.lanes, session.overlap]), [
    ['a', 0, 2, true],
    ['b', 1, 2, true],
    ['c', 0, 1, false],
  ]);
});
