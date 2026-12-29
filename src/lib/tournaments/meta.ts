export interface TournamentMeta {
  coverImage: string;
  subtitle: string;
  description: string;
  prizeFirst: string;
  prizeSecond: string;
  prizeExtra: string;
  location: string;
  matchFormat: string;
  rules: string;
  registrationDeadline: string;
  contactPhone: string;
  sponsors: string;
}

export const EMPTY_TOURNAMENT_META: TournamentMeta = {
  coverImage: '',
  subtitle: '',
  description: '',
  prizeFirst: '',
  prizeSecond: '',
  prizeExtra: '',
  location: '',
  matchFormat: '',
  rules: '',
  registrationDeadline: '',
  contactPhone: '',
  sponsors: '',
};

export function tournamentMetaKey(tournamentId: string): string {
  return `tournament_meta:${tournamentId}`;
}

export function sanitizeTournamentMeta(input?: Partial<TournamentMeta> | null): TournamentMeta {
  const safeStr = (val: unknown, maxLen: number) =>
    typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

  const rawCover = safeStr(input?.coverImage, 1000);
  const coverImage = /^(https?:\/\/|\/|data:image\/)/i.test(rawCover) ? rawCover : '';

  return {
    coverImage,
    subtitle: safeStr(input?.subtitle, 160),
    description: safeStr(input?.description, 2000),
    prizeFirst: safeStr(input?.prizeFirst, 240),
    prizeSecond: safeStr(input?.prizeSecond, 240),
    prizeExtra: safeStr(input?.prizeExtra, 240),
    location: safeStr(input?.location, 200),
    matchFormat: safeStr(input?.matchFormat, 400),
    rules: safeStr(input?.rules, 3000),
    registrationDeadline: safeStr(input?.registrationDeadline, 80),
    contactPhone: safeStr(input?.contactPhone, 40),
    sponsors: safeStr(input?.sponsors, 400),
  };
}

export function parseTournamentMeta(raw?: string | null): TournamentMeta {
  if (!raw) return { ...EMPTY_TOURNAMENT_META };
  try {
    const parsed = JSON.parse(raw);
    return sanitizeTournamentMeta(parsed);
  } catch {
    return { ...EMPTY_TOURNAMENT_META };
  }
}
