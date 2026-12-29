export type ParsedScore = { sets: number; games: number; setDetails: [number, number][] };

type ScoreToken = {
  a: number;
  b: number;
  tb1?: string;
  tb2?: string;
  tbSingle?: string;
};

function extractScoreTokens(score: string): ScoreToken[] {
  if (!score || score === '-' || score === 'BYE') return [];
  const tokens: ScoreToken[] = [];
  const regex = /(\d+)\s*(?:[-–\/]|a|A)\s*(\d+)(?:\s*\(\s*(?:(\d+)\s*[-–]\s*(\d+)|(\d+))\s*\))?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(score)) !== null) {
    tokens.push({
      a: Number(match[1]),
      b: Number(match[2]),
      tb1: match[3],
      tb2: match[4],
      tbSingle: match[5],
    });
  }
  return tokens;
}

export function parseScore(score: string): ParsedScore {
  if (!score || score === '-' || score === 'BYE') return { sets: 0, games: 0, setDetails: [] };
  const setDetails: [number, number][] = [];
  let sets = 0;
  let games = 0;
  // Limpiar notas de tiebreak entre paréntesis (ej: "(7-5)", "(5)") para que no se cuenten como sets/games adicionales
  const cleanScore = score.replace(/\([^)]*\)/g, '');
  const regex = /(\d+)\s*(?:[-–\/]|a|A)\s*(\d+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleanScore)) !== null) {
    const ownGames = Number(match[1]);
    const rivalGames = Number(match[2]);
    setDetails.push([ownGames, rivalGames]);
    games += ownGames;
    if (ownGames > rivalGames) sets++;
  }
  return { sets, games, setDetails };
}

export function mirrorScore(score: string): string {
  if (!score || score === '-' || score === 'BYE') return '';
  const tokens = extractScoreTokens(score);
  if (tokens.length === 0) return '';

  return tokens
    .map(({ a, b, tb1, tb2, tbSingle }) => {
      if (tb1 !== undefined && tb2 !== undefined) {
        return `${b}-${a} (${tb2}-${tb1})`;
      }
      if (tbSingle !== undefined) {
        return `${b}-${a} (${tbSingle})`;
      }
      return `${b}-${a}`;
    })
    .join(' / ');
}

/**
 * Extrae los games por set de cada pareja para mostrar en cuadros y TV (ej. "6-4 / 7-5" -> { team1: "6  7", team2: "4  5" }).
 */
export function formatSetColumns(
  scoreTeam1: string | null | undefined,
  scoreTeam2?: string | null
): { team1: string; team2: string } {
  if (!scoreTeam1 || scoreTeam1 === '-' || scoreTeam1 === 'BYE') {
    return { team1: scoreTeam1 || '-', team2: scoreTeam2 || '-' };
  }
  const parsed = parseScore(scoreTeam1);
  if (parsed.setDetails.length === 0) {
    return { team1: scoreTeam1, team2: scoreTeam2 || '-' };
  }
  return {
    team1: parsed.setDetails.map(([a]) => String(a)).join('  '),
    team2: parsed.setDetails.map(([, b]) => String(b)).join('  '),
  };
}

export type TiedSetInfo = {
  setIndex: number;
  ownGames: number;
  rivalGames: number;
  totalSets: number;
};

export function findTiedSet(score: string): TiedSetInfo | null {
  const parsed = parseScore(score);
  for (let i = 0; i < parsed.setDetails.length; i++) {
    const [a, b] = parsed.setDetails[i];
    if (a === b && a > 0) {
      return {
        setIndex: i,
        ownGames: a,
        rivalGames: b,
        totalSets: parsed.setDetails.length,
      };
    }
  }
  return null;
}

export function resolveTiedSetScore(
  score: string,
  setIndex: number,
  tbPoints1: number,
  tbPoints2: number,
  gamesFormat: '7-6' | '8-7' = '7-6'
): { scoreTeam1: string; scoreTeam2: string; winnerNum: 1 | 2 } {
  const tokens = extractScoreTokens(score);
  const winnerNum = tbPoints1 > tbPoints2 ? 1 : 2;

  const winGames = gamesFormat === '8-7' ? 8 : 7;
  const loseGames = gamesFormat === '8-7' ? 7 : 6;

  const resolvedParts1: string[] = [];
  const resolvedParts2: string[] = [];

  tokens.forEach((token, idx) => {
    if (idx === setIndex) {
      if (winnerNum === 1) {
        resolvedParts1.push(`${winGames}-${loseGames} (${tbPoints1}-${tbPoints2})`);
        resolvedParts2.push(`${loseGames}-${winGames} (${tbPoints2}-${tbPoints1})`);
      } else {
        resolvedParts1.push(`${loseGames}-${winGames} (${tbPoints1}-${tbPoints2})`);
        resolvedParts2.push(`${winGames}-${loseGames} (${tbPoints2}-${tbPoints1})`);
      }
    } else if (token.tb1 !== undefined && token.tb2 !== undefined) {
      resolvedParts1.push(`${token.a}-${token.b} (${token.tb1}-${token.tb2})`);
      resolvedParts2.push(`${token.b}-${token.a} (${token.tb2}-${token.tb1})`);
    } else if (token.tbSingle !== undefined) {
      resolvedParts1.push(`${token.a}-${token.b} (${token.tbSingle})`);
      resolvedParts2.push(`${token.b}-${token.a} (${token.tbSingle})`);
    } else {
      resolvedParts1.push(`${token.a}-${token.b}`);
      resolvedParts2.push(`${token.b}-${token.a}`);
    }
  });

  return {
    scoreTeam1: resolvedParts1.join(' / '),
    scoreTeam2: resolvedParts2.join(' / '),
    winnerNum,
  };
}

export function validateScore(scoreTeam1: string, scoreTeam2: string) {
  const team1 = parseScore(scoreTeam1);
  const team2 = parseScore(scoreTeam2);
  const mirrored = team1.setDetails.length > 0 &&
    team1.setDetails.length === team2.setDetails.length &&
    team1.setDetails.every(([a, b], index) => team2.setDetails[index]?.[0] === b && team2.setDetails[index]?.[1] === a && a !== b);
  return { valid: mirrored, team1, team2, winner: team1.sets === team2.sets ? 0 : team1.sets > team2.sets ? 1 : 2 } as const;
}

export function createFirstRoundSlots<T extends { id: string }>(teams: T[]) {
  if (teams.length < 2) return [] as ([T | null, T | null])[];
  const bracketSize = 2 ** Math.ceil(Math.log2(teams.length));
  const slots: ([T | null, T | null])[] = Array.from({ length: bracketSize / 2 }, () => [null, null]);
  teams.forEach((team, index) => {
    const matchIndex = index % slots.length;
    const side = index < slots.length ? 0 : 1;
    slots[matchIndex][side] = team;
  });
  return slots;
}

/**
 * Orden de posiciones en la primera ronda para que los mejores sembrados
 * (1° de zona) queden en lados opuestos del cuadro y reciban BYE prioritariamente.
 */
function buildSeedSlotOrder(numMatches: number): number[] {
  if (numMatches <= 1) return [0];
  let order = [0, numMatches - 1];
  const used = new Set(order);
  let step = numMatches / 2;
  while (order.length < numMatches && step >= 1) {
    const next: number[] = [];
    for (let i = 0; i < numMatches; i += Math.max(1, Math.floor(step))) {
      if (!used.has(i)) {
        next.push(i);
        used.add(i);
      }
      const mirror = numMatches - 1 - i;
      if (!used.has(mirror)) {
        next.push(mirror);
        used.add(mirror);
      }
    }
    order = [...order, ...next];
    step /= 2;
  }
  for (let i = 0; i < numMatches; i++) {
    if (!used.has(i)) order.push(i);
  }
  return order;
}

export type SeededTeam = { id: string; groupId?: string };

/**
 * Genera cruces de primera ronda de llaves a partir de 1°s y 2°s de zona:
 * - Los 1°s de zona reciben los BYEs primero y quedan separados en mitades opuestas.
 * - Evita cruces entre parejas de la misma zona en la primera ronda.
 */
export function createSeededKnockoutSlots<T extends SeededTeam>(firsts: T[], seconds: T[]): ([T | null, T | null])[] {
  const totalTeams = firsts.length + seconds.length;
  if (totalTeams < 2) return [];

  const bracketSize = 2 ** Math.ceil(Math.log2(totalTeams));
  const numMatches = bracketSize / 2;
  const numByes = bracketSize - totalTeams;

  const slots: ([T | null, T | null])[] = Array.from({ length: numMatches }, () => [null, null]);
  const slotOrder = buildSeedSlotOrder(numMatches);

  const orderedSeeds: T[] = [...firsts, ...seconds];
  const byeTeams = orderedSeeds.slice(0, numByes);
  const playingFirsts = firsts.slice(Math.min(numByes, firsts.length));
  const playingSeconds = seconds.slice(Math.max(0, numByes - firsts.length));

  // 1. Asignar BYEs a los mejores sembrados en posiciones distribuidas (top/bottom del cuadro)
  const byeSlotIndices = new Set<number>();
  byeTeams.forEach((team, idx) => {
    const slotIdx = slotOrder[idx];
    slots[slotIdx] = [team, null];
    byeSlotIndices.add(slotIdx);
  });

  // 2. Construir parejas de partidos reales evitando revanchas de la misma zona
  const openSlotIndices = slotOrder.filter((idx) => !byeSlotIndices.has(idx));
  const poolFirsts = [...playingFirsts];
  const poolSeconds = [...playingSeconds];
  const pairs: [T, T][] = [];

  // Primero emparejar 1°s restantes con 2°s de distinta zona (preferencia inversa)
  while (poolFirsts.length > 0 && poolSeconds.length > 0) {
    const t1 = poolFirsts.shift()!;
    let oppIdx = -1;
    for (let i = poolSeconds.length - 1; i >= 0; i--) {
      if (!t1.groupId || poolSeconds[i].groupId !== t1.groupId) {
        oppIdx = i;
        break;
      }
    }
    if (oppIdx === -1) oppIdx = 0;
    const [t2] = poolSeconds.splice(oppIdx, 1);
    pairs.push([t1, t2]);
  }

  // Emparejar sobrantes (ej. 2° vs 2° en torneos de 3 zonas) evitando misma zona
  const leftovers = [...poolFirsts, ...poolSeconds];
  while (leftovers.length >= 2) {
    const t1 = leftovers.shift()!;
    let oppIdx = leftovers.findIndex((c) => !t1.groupId || c.groupId !== t1.groupId);
    if (oppIdx === -1) oppIdx = 0;
    const [t2] = leftovers.splice(oppIdx, 1);
    pairs.push([t1, t2]);
  }

  // 3. Ubicar las parejas en los slots abiertos
  pairs.forEach((pair, idx) => {
    const slotIdx = openSlotIndices[idx];
    if (slotIdx !== undefined) {
      slots[slotIdx] = [pair[0], pair[1]];
    }
  });

  return slots;
}

export type RankingStats = {
  rank?: number | null;
  points: number;
  matchesPlayed?: number;
  matchesWon: number;
  setsWon: number;
  setsLost: number;
  gamesWon: number;
  gamesLost: number;
};

export function compareStandings(a: RankingStats, b: RankingStats) {
  // Si el admin definió un orden explícito (1°, 2°, 3°...), tiene prioridad absoluta
  if (a.rank != null && b.rank != null) {
    return a.rank - b.rank;
  }
  if (a.rank != null && b.rank == null) return -1;
  if (a.rank == null && b.rank != null) return 1;

  return b.points - a.points ||
    b.matchesWon - a.matchesWon ||
    (b.setsWon - b.setsLost) - (a.setsWon - a.setsLost) ||
    (b.gamesWon - b.gamesLost) - (a.gamesWon - a.gamesLost) ||
    b.gamesWon - a.gamesWon;
}

export type GroupTieInfo = {
  isTied: boolean;
  type: 'NONE' | 'TRIPLE_TIE' | 'FIRST_PLACE_TIE' | 'SECOND_PLACE_TIE' | 'FULL_TIE';
  message: string;
};

/**
 * Detecta si una zona tiene empates de puntos relevantes para la clasificación a playoffs
 */
export function detectGroupTie(placements: RankingStats[]): GroupTieInfo {
  if (!placements || placements.length < 2) {
    return { isTied: false, type: 'NONE', message: '' };
  }

  // Si todavía no se jugó ningún partido en la zona, no hay empate real
  const hasAnyActivity = placements.some(
    (p) =>
      (p.matchesPlayed ?? 0) > 0 ||
      p.points > 0 ||
      p.matchesWon > 0 ||
      p.setsWon > 0 ||
      p.setsLost > 0 ||
      p.gamesWon > 0 ||
      p.gamesLost > 0
  );
  if (!hasAnyActivity) {
    return { isTied: false, type: 'NONE', message: '' };
  }

  // Si ya tiene rank manual asignado por el admin a las parejas, el empate fue resuelto
  const hasManualRanks = placements.filter(p => p.rank != null).length >= 2;
  if (hasManualRanks) {
    return { isTied: false, type: 'NONE', message: 'Desempate resuelto por Mesa de Control' };
  }

  // Ordenar por criterios automáticos estándar
  const sorted = [...placements].sort(compareStandings);
  const p1 = sorted[0]?.points ?? 0;
  const p2 = sorted[1]?.points ?? 0;
  const p3 = sorted[2]?.points ?? -1;

  // Caso 1: Triple empate (o más) en puntos
  if (sorted.length >= 3 && p1 === p2 && p2 === p3) {
    return {
      isTied: true,
      type: 'TRIPLE_TIE',
      message: `Triple empate: 3 parejas igualadas con ${p1} puntos. La Mesa de Control debe definir los clasificados.`
    };
  }

  // Caso 2: Empate en el 2° puesto (define quién pasa a playoffs junto al 1°)
  if (sorted.length >= 3 && p2 === p3 && p1 > p2) {
    return {
      isTied: true,
      type: 'SECOND_PLACE_TIE',
      message: `Empate en el 2° puesto: 2 parejas igualadas con ${p2} puntos compiten por clasificar.`
    };
  }

  // Caso 3: Empate en el 1° puesto (ambas parejas tienen mismos puntos en la cima)
  if (p1 === p2) {
    return {
      isTied: true,
      type: 'FIRST_PLACE_TIE',
      message: `Empate en el 1° puesto: 2 parejas igualadas con ${p1} puntos compiten por el liderato de zona.`
    };
  }

  return { isTied: false, type: 'NONE', message: '' };
}

export type ZoneDistributionMode = 'RANDOM' | 'BALANCED' | 'MANUAL';

/**
 * Distribuye parejas inscriptas en N zonas según el modo elegido por el administrador:
 * - RANDOM: mezcla aleatoriamente las parejas y las reparte parejo entre zonas.
 * - BALANCED: distribuye en orden serpentina según orden de inscripción.
 * - MANUAL: devuelve zonas vacías para que el administrador asigne cada pareja a mano.
 */
export function distributeTeamsToZones<T>(
  teams: T[],
  numZones: number,
  mode: ZoneDistributionMode = 'BALANCED',
  shuffler?: (items: T[]) => T[]
): T[][] {
  if (!Number.isInteger(numZones) || numZones <= 0) return [];
  const zones: T[][] = Array.from({ length: numZones }, () => []);
  if (mode === 'MANUAL' || teams.length === 0) return zones;

  if (mode === 'RANDOM') {
    const ordered = shuffler ? shuffler([...teams]) : [...teams];
    ordered.forEach((team, index) => {
      zones[index % numZones].push(team);
    });
    return zones;
  }

  // BALANCED (serpentina por orden de inscripción)
  teams.forEach((team, index) => {
    const cycle = Math.floor(index / numZones);
    const offset = index % numZones;
    const zoneIndex = cycle % 2 === 0 ? offset : numZones - 1 - offset;
    zones[zoneIndex].push(team);
  });
  return zones;
}
