import test from 'node:test';
import assert from 'node:assert/strict';
import {
  doesDateTimeOverlapClass,
  doesSlotMinutesOverlapClass,
  timeToMinutes,
} from '../src/lib/classes/schedule.ts';

test('detecta solapamiento de slots en minutos y respeta bordes contiguos', () => {
  const cls = { startTime: '18:00', endTime: '19:30' };

  // Slot contiguo anterior (16:30 - 18:00) NO se solapa
  assert.equal(doesSlotMinutesOverlapClass(timeToMinutes('16:30'), timeToMinutes('18:00'), cls), false);

  // Slot contiguo posterior (19:30 - 21:00) NO se solapa
  assert.equal(doesSlotMinutesOverlapClass(timeToMinutes('19:30'), timeToMinutes('21:00'), cls), false);

  // Solapamiento parcial (17:00 - 18:30) SÍ se solapa
  assert.equal(doesSlotMinutesOverlapClass(timeToMinutes('17:00'), timeToMinutes('18:30'), cls), true);

  // Solapamiento exacto (18:00 - 19:30) SÍ se solapa
  assert.equal(doesSlotMinutesOverlapClass(timeToMinutes('18:00'), timeToMinutes('19:30'), cls), true);
});

test('detecta solapamiento con DateTime en horario Argentina (-03:00)', () => {
  // 2026-12-08 es Martes (dayOfWeek = 2)
  const cls = { dayOfWeek: 2, startTime: '18:00', endTime: '19:30' };

  const sameSlotStart = new Date('2026-12-08T18:00:00-03:00');
  const sameSlotEnd = new Date('2026-12-08T19:30:00-03:00');
  assert.equal(doesDateTimeOverlapClass(sameSlotStart, sameSlotEnd, cls), true);

  const partialStart = new Date('2026-12-08T19:00:00-03:00');
  const partialEnd = new Date('2026-12-08T20:30:00-03:00');
  assert.equal(doesDateTimeOverlapClass(partialStart, partialEnd, cls), true);

  // Contiguo 19:30 - 21:00 no se solapa
  const nextStart = new Date('2026-12-08T19:30:00-03:00');
  const nextEnd = new Date('2026-12-08T21:00:00-03:00');
  assert.equal(doesDateTimeOverlapClass(nextStart, nextEnd, cls), false);

  // Miércoles (dayOfWeek = 3) a la misma hora no se solapa
  const wedStart = new Date('2026-12-09T18:00:00-03:00');
  const wedEnd = new Date('2026-12-09T19:30:00-03:00');
  assert.equal(doesDateTimeOverlapClass(wedStart, wedEnd, cls), false);
});

test('soporta cruce de medianoche en clases nocturnas', () => {
  // Martes 23:00 a 00:30 (madrugada de Miércoles)
  const lateClass = { dayOfWeek: 2, startTime: '23:00', endTime: '00:30' };

  const wedMidnightStart = new Date('2026-12-09T00:00:00-03:00');
  const wedMidnightEnd = new Date('2026-12-09T01:00:00-03:00');
  assert.equal(doesDateTimeOverlapClass(wedMidnightStart, wedMidnightEnd, lateClass), true);

  const wedLaterStart = new Date('2026-12-09T00:30:00-03:00');
  const wedLaterEnd = new Date('2026-12-09T02:00:00-03:00');
  assert.equal(doesDateTimeOverlapClass(wedLaterStart, wedLaterEnd, lateClass), false);
});
