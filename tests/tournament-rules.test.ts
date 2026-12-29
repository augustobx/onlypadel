import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareStandings,
  createFirstRoundSlots,
  createSeededKnockoutSlots,
  detectGroupTie,
  distributeTeamsToZones,
  findTiedSet,
  formatSetColumns,
  mirrorScore,
  parseScore,
  resolveTiedSetScore,
  validateScore,
} from '../src/lib/tournaments/rules.ts';
import { validatePairCategory } from '../src/lib/tournaments/category-rules.ts';
import { getTournamentChampions } from '../src/lib/tournaments/champions.ts';
import { parseTournamentMeta, sanitizeTournamentMeta } from '../src/lib/tournaments/meta.ts';
import type { TournamentView } from '../src/lib/tournaments/types.ts';

test('interpreta marcadores espejados y determina al ganador', () => {
  const result = validateScore('6-4 / 7-5', '4-6 / 5-7');
  assert.equal(result.valid, true);
  assert.equal(result.winner, 1);
  assert.deepEqual(parseScore('6-4 / 7-5'), { sets: 2, games: 13, setDetails: [[6, 4], [7, 5]] });
});

test('mirrorScore y validateScore soportan sets separados por espacio, barra y tiebreaks', () => {
  assert.equal(mirrorScore('6-4 6-3'), '4-6 / 3-6');
  assert.equal(validateScore('6-4 6-3', mirrorScore('6-4 6-3')).valid, true);
  assert.equal(validateScore('6-4 6-3', mirrorScore('6-4 6-3')).winner, 1);

  assert.equal(mirrorScore('7-6 (7-5) 6-4'), '6-7 (5-7) / 4-6');
  assert.equal(validateScore('7-6 (7-5) 6-4', mirrorScore('7-6 (7-5) 6-4')).valid, true);

  assert.equal(mirrorScore('4-6 / 7-6 (5) / 10-8'), '6-4 / 6-7 (5) / 8-10');
  assert.equal(validateScore('4-6 / 7-6 (5) / 10-8', mirrorScore('4-6 / 7-6 (5) / 10-8')).winner, 1);
});

test('findTiedSet y resolveTiedSetScore resuelven sets empatados separados por espacio o barra', () => {
  const tied = findTiedSet('6-4 6-6');
  assert.deepEqual(tied, { setIndex: 1, ownGames: 6, rivalGames: 6, totalSets: 2 });

  const resolved = resolveTiedSetScore('6-4 6-6', 1, 7, 5, '7-6');
  assert.equal(resolved.scoreTeam1, '6-4 / 7-6 (7-5)');
  assert.equal(resolved.scoreTeam2, '4-6 / 6-7 (5-7)');
  assert.equal(resolved.winnerNum, 1);
  assert.equal(validateScore(resolved.scoreTeam1, resolved.scoreTeam2).valid, true);

  const resolvedLose = resolveTiedSetScore('6-6', 0, 5, 7, '7-6');
  assert.equal(resolvedLose.scoreTeam1, '6-7 (5-7)');
  assert.equal(resolvedLose.scoreTeam2, '7-6 (7-5)');
  assert.equal(resolvedLose.winnerNum, 2);
});

test('formatSetColumns formatea marcadores por columna para cuadros y TV', () => {
  assert.deepEqual(formatSetColumns('6-4 / 7-5', '4-6 / 5-7'), { team1: '6  7', team2: '4  5' });
  assert.deepEqual(formatSetColumns('7-6 (7-5) 4-6 10-8'), { team1: '7  4  10', team2: '6  6  8' });
  assert.deepEqual(formatSetColumns(null, null), { team1: '-', team2: '-' });
});

test('rechaza marcadores inconsistentes', () => {
  assert.equal(validateScore('6-4 / 7-5', '4-6 / 6-7').valid, false);
  assert.equal(validateScore('', '').valid, false);
  assert.equal(validateScore('6-6', '6-6').valid, false);
});

test('distribuye pases libres sin crear partidos completamente vacíos', () => {
  const teams = Array.from({ length: 5 }, (_, index) => ({ id: String(index + 1) }));
  const slots = createFirstRoundSlots(teams);
  assert.equal(slots.length, 4);
  assert.equal(slots.every(([team1, team2]) => Boolean(team1 || team2)), true);
  assert.equal(slots.filter(([team1, team2]) => Boolean(team1) !== Boolean(team2)).length, 3);
});

test('createSeededKnockoutSlots da BYEs a los 1ros de zona, los separa en mitades y evita cruces de misma zona', () => {
  // 3 zonas -> 6 clasificados -> cuadro de 8 (2 BYEs)
  const firsts3 = [
    { id: '1A', groupId: 'A' },
    { id: '1B', groupId: 'B' },
    { id: '1C', groupId: 'C' },
  ];
  const seconds3 = [
    { id: '2A', groupId: 'A' },
    { id: '2B', groupId: 'B' },
    { id: '2C', groupId: 'C' },
  ];
  const slots3 = createSeededKnockoutSlots(firsts3, seconds3);
  assert.equal(slots3.length, 4);

  // Los 2 BYEs deben ser 1A (slot 0, mitad superior) y 1B (slot 3, mitad inferior)
  assert.deepEqual(slots3[0], [{ id: '1A', groupId: 'A' }, null]);
  assert.deepEqual(slots3[3], [{ id: '1B', groupId: 'B' }, null]);

  // Ningún cruce de R1 debe enfrentar equipos de la misma zona
  for (const [t1, t2] of slots3) {
    if (t1 && t2) {
      assert.notEqual(t1.groupId, t2.groupId);
    }
  }

  // 2 zonas -> 4 clasificados -> 1A vs 2B y 1B vs 2A
  const slots2 = createSeededKnockoutSlots(
    [{ id: '1A', groupId: 'A' }, { id: '1B', groupId: 'B' }],
    [{ id: '2A', groupId: 'A' }, { id: '2B', groupId: 'B' }],
  );
  assert.equal(slots2.length, 2);
  for (const [t1, t2] of slots2) {
    assert.ok(t1 && t2);
    assert.notEqual(t1.groupId, t2.groupId);
  }

  // 4 zonas -> 8 clasificados -> sin BYEs y sin cruces de misma zona
  const slots4 = createSeededKnockoutSlots(
    ['A', 'B', 'C', 'D'].map((g) => ({ id: `1${g}`, groupId: g })),
    ['A', 'B', 'C', 'D'].map((g) => ({ id: `2${g}`, groupId: g })),
  );
  assert.equal(slots4.length, 4);
  for (const [t1, t2] of slots4) {
    assert.ok(t1 && t2);
    assert.notEqual(t1.groupId, t2.groupId);
  }
});

test('ordena por puntos, partidos, diferencia de sets y diferencia de games', () => {
  const base = { points: 6, matchesWon: 2, setsWon: 4, setsLost: 2, gamesWon: 30, gamesLost: 25 };
  const betterSets = { ...base, setsWon: 5 };
  assert.equal([base, betterSets].sort(compareStandings)[0], betterSets);

  const manualFirst = { ...base, rank: 1 };
  const manualSecond = { ...betterSets, rank: 2 };
  assert.equal([manualSecond, manualFirst].sort(compareStandings)[0], manualFirst);
});

test('detectGroupTie no marca empate falso en zonas sin partidos jugados y detecta empates reales', () => {
  const zeroStats = { points: 0, matchesPlayed: 0, matchesWon: 0, setsWon: 0, setsLost: 0, gamesWon: 0, gamesLost: 0 };
  assert.equal(detectGroupTie([zeroStats, zeroStats, zeroStats]).isTied, false);

  const triple = [
    { points: 3, matchesPlayed: 2, matchesWon: 1, setsWon: 2, setsLost: 2, gamesWon: 18, gamesLost: 18 },
    { points: 3, matchesPlayed: 2, matchesWon: 1, setsWon: 2, setsLost: 2, gamesWon: 18, gamesLost: 18 },
    { points: 3, matchesPlayed: 2, matchesWon: 1, setsWon: 2, setsLost: 2, gamesWon: 18, gamesLost: 18 },
  ];
  assert.equal(detectGroupTie(triple).type, 'TRIPLE_TIE');

  // Resuelto por Mesa de Control con rank manual
  const resolved = triple.map((item, idx) => ({ ...item, rank: idx + 1 }));
  assert.equal(detectGroupTie(resolved).isTied, false);

  const secondTie = [
    { points: 6, matchesPlayed: 2, matchesWon: 2, setsWon: 4, setsLost: 0, gamesWon: 24, gamesLost: 10 },
    { points: 3, matchesPlayed: 2, matchesWon: 1, setsWon: 2, setsLost: 2, gamesWon: 18, gamesLost: 18 },
    { points: 3, matchesPlayed: 2, matchesWon: 1, setsWon: 2, setsLost: 2, gamesWon: 17, gamesLost: 18 },
  ];
  assert.equal(detectGroupTie(secondTie).type, 'SECOND_PLACE_TIE');
});

test('validatePairCategory valida Categoría Única, Suma y categorías Libres/personalizadas', () => {
  // Categoría Única 7ma
  assert.equal(validatePairCategory('CATEGORIA_UNICA', '7ma', null, '7ma', '7ma').valid, true);
  assert.equal(validatePairCategory('CATEGORIA_UNICA', '7ma', null, '6ta', '7ma').valid, false); // 6ta no baja a 7ma
  assert.equal(validatePairCategory('CATEGORIA_UNICA', '7ma', null, '8va', '7ma').valid, false); // 8va solo juega 8va
  assert.equal(validatePairCategory('CATEGORIA_UNICA', '6ta', null, '7ma', '6ta').valid, true); // 7ma puede subir 1 a 6ta
  assert.equal(validatePairCategory('CATEGORIA_UNICA', '5ta', null, '7ma', '5ta').valid, false); // 7ma no sube 2 a 5ta

  // Suma 15
  assert.equal(validatePairCategory('SUMA', null, 15, '8va', '7ma').valid, true); // 8+7=15
  assert.equal(validatePairCategory('SUMA', null, 15, '8va', '8va').valid, true); // 8+8=16
  assert.equal(validatePairCategory('SUMA', null, 15, '6ta', '7ma').valid, false); // 6+7=13 < 15

  // Libre y categorías personalizadas (Damas, Mixto, etc.)
  assert.equal(validatePairCategory('LIBRE', null, null, '1ra', '8va').valid, true);
  assert.equal(validatePairCategory('CATEGORIA_UNICA', 'Damas Libre', null, '5ta', '7ma').valid, true);
  assert.equal(validatePairCategory('CATEGORIA_UNICA', 'Mixto', null, null, null).valid, true);
});

test('getTournamentChampions determina campeones en Knockout y Round Robin respetando desempates e ignorando DUMMY_PLAZA', () => {
  const rrTournament = {
    id: 't1',
    name: 'Torneo RR',
    status: 'COMPLETED',
    format: 'ROUND_ROBIN',
    startDate: '2026-12-01',
    endDate: '2026-12-02',
    maxTeams: 4,
    entryFee: 10000,
    requireDeposit: false,
    depositAmount: 0,
    categories: [
      {
        id: 'c1',
        name: '7ma',
        format: 'ROUND_ROBIN',
        teams: [],
        matches: [
          {
            id: 'm1',
            categoryId: 'c1',
            groupId: 'g1',
            round: 1,
            matchOrder: 1,
            roundName: 'Fecha 1',
            team1Id: 'teamA',
            team2Id: 'teamB',
            winnerId: 'teamA',
            scoreTeam1: '6-2 / 6-2',
            scoreTeam2: '2-6 / 2-6',
            courtId: null,
            startTime: null,
            status: 'COMPLETED',
            team1: { id: 'teamA', name: 'Pareja A', isPaid: true, player1: { name: 'A', phone: '111' } },
            team2: { id: 'teamB', name: 'Pareja B', isPaid: true, player1: { name: 'B', phone: '222' } },
          },
        ],
        groups: [
          {
            id: 'g1',
            name: 'Zona Única',
            teams: [
              {
                id: 'pDummy',
                teamId: 'dummy',
                points: 99,
                matchesPlayed: 0,
                matchesWon: 0,
                matchesLost: 0,
                setsWon: 0,
                setsLost: 0,
                gamesWon: 0,
                gamesLost: 0,
                team: { id: 'dummy', name: 'Plaza libre', isPaid: false, player1: { name: 'Plaza', phone: 'DUMMY_PLAZA' } },
              },
              {
                id: 'pB',
                teamId: 'teamB',
                points: 3,
                matchesPlayed: 2,
                matchesWon: 1,
                matchesLost: 1,
                setsWon: 2,
                setsLost: 2,
                gamesWon: 16,
                gamesLost: 18,
                team: { id: 'teamB', name: 'Pareja B', isPaid: true, player1: { name: 'B', phone: '222' } },
              },
              {
                id: 'pA',
                teamId: 'teamA',
                points: 3,
                matchesPlayed: 2,
                matchesWon: 1,
                matchesLost: 1,
                setsWon: 3,
                setsLost: 2,
                gamesWon: 24,
                gamesLost: 16,
                team: { id: 'teamA', name: 'Pareja A', isPaid: true, player1: { name: 'A', phone: '111' } },
              },
            ],
          },
        ],
      },
    ],
  } as unknown as TournamentView;

  const champions = getTournamentChampions(rrTournament);
  assert.equal(champions.length, 1);
  assert.equal(champions[0].champion.id, 'teamA'); // Mejor diferencia de sets que teamB y filtró DUMMY_PLAZA
  assert.equal(champions[0].runnerUp?.id, 'teamB');
});

test('partidos de una zona se programan de forma continua sin brechas de horas', () => {
  const duration = 40; // minutos
  const numZones = 6;
  const teamsPerZone = 3;
  const courtIds = ['cancha-1', 'cancha-2'];
  const startDateTime = new Date('2026-11-08T15:00:00Z');

  // Simular la generación compacta por zona implementada en createTournamentWithWizard
  const zonesData = Array.from({ length: numZones }, (_, z) => {
    const groupName = `Zona ${String.fromCharCode(65 + z)}`;
    const dummyTeams = Array.from({ length: teamsPerZone }, (_, p) => ({ id: `T-${z}-${p + 1}` }));
    const teamArray: ({ id: string } | null)[] = [...dummyTeams];
    if (teamArray.length % 2 !== 0) teamArray.push(null);
    const n = teamArray.length;
    const matches: { round: number; t1Id: string; t2Id: string }[] = [];

    for (let r = 0; r < n - 1; r++) {
      for (let i = 0; i < n / 2; i++) {
        const t1 = teamArray[i];
        const t2 = teamArray[n - 1 - i];
        if (t1 && t2) matches.push({ round: r + 1, t1Id: t1.id, t2Id: t2.id });
      }
      teamArray.splice(1, 0, teamArray.pop()!);
    }
    return { name: groupName, matches };
  });

  const courtAvailability = new Map<string, Date>();
  courtIds.forEach(c => courtAvailability.set(c, new Date(startDateTime)));

  const scheduledMatches: { zone: string; court: string; startTime: Date; endTime: Date }[] = [];

  for (const zone of zonesData) {
    let bestCourtId = courtIds[0];
    let earliestTime = courtAvailability.get(bestCourtId)!;
    for (const cId of courtIds) {
      const cTime = courtAvailability.get(cId)!;
      if (cTime.getTime() < earliestTime.getTime()) {
        earliestTime = cTime;
        bestCourtId = cId;
      }
    }

    let currentTime = new Date(earliestTime);
    for (const m of zone.matches) {
      const mStart = new Date(currentTime);
      const mEnd = new Date(mStart.getTime() + duration * 60_000);
      scheduledMatches.push({ zone: zone.name, court: bestCourtId, startTime: mStart, endTime: mEnd });
      currentTime = mEnd;
    }
    courtAvailability.set(bestCourtId, currentTime);
  }

  // Verificar que en cada zona los partidos sean consecutivos
  for (const zone of zonesData) {
    const zMatches = scheduledMatches.filter(m => m.zone === zone.name);
    assert.equal(zMatches.length, 3);
    // Cada partido consecutivo debe empezar exactamente cuando termina el anterior
    assert.equal(zMatches[1].startTime.getTime(), zMatches[0].endTime.getTime());
    assert.equal(zMatches[2].startTime.getTime(), zMatches[1].endTime.getTime());
    // La duración total de la zona debe ser exactamente 3 * 40m = 120m
    const totalZoneMinutes = (zMatches[2].endTime.getTime() - zMatches[0].startTime.getTime()) / 60_000;
    assert.equal(totalZoneMinutes, 120);
  }
});

test('distributeTeamsToZones soporta modos BALANCED, RANDOM y MANUAL', () => {
  const teams = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6'];

  // BALANCED (serpentina)
  const balanced = distributeTeamsToZones(teams, 2, 'BALANCED');
  assert.deepEqual(balanced, [
    ['T1', 'T4', 'T5'],
    ['T2', 'T3', 'T6'],
  ]);

  // RANDOM (usa shuffler y reparte parejo entre zonas)
  const random = distributeTeamsToZones(teams, 3, 'RANDOM', (arr) => [...arr].reverse());
  assert.deepEqual(random, [
    ['T6', 'T3'],
    ['T5', 'T2'],
    ['T4', 'T1'],
  ]);

  // MANUAL (zonas vacías para asignación manual del admin)
  const manual = distributeTeamsToZones(teams, 3, 'MANUAL');
  assert.deepEqual(manual, [[], [], []]);
});

test('sanitizeTournamentMeta y parseTournamentMeta preservan y validan registrationMode', () => {
  assert.equal(parseTournamentMeta(null).registrationMode, 'CHOOSE_ZONE_SCHEDULE');
  assert.equal(
    sanitizeTournamentMeta({ registrationMode: 'OPEN_REGISTRATION' }).registrationMode,
    'OPEN_REGISTRATION'
  );
  assert.equal(
    sanitizeTournamentMeta({ registrationMode: 'CHOOSE_ZONE_SCHEDULE' }).registrationMode,
    'CHOOSE_ZONE_SCHEDULE'
  );
  assert.equal(
    parseTournamentMeta(JSON.stringify({ registrationMode: 'INVALID_VALUE' })).registrationMode,
    'CHOOSE_ZONE_SCHEDULE'
  );
});
