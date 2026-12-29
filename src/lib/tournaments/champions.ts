import type { TournamentView, TournamentMatchView, TournamentTeamView } from './types';
import { compareStandings } from './rules.ts';

export type TournamentChampionInfo = {
  categoryId: string;
  categoryName: string;
  champion: TournamentTeamView;
  runnerUp?: TournamentTeamView | null;
  finalMatch: TournamentMatchView;
  scoreChampion: string | null;
  scoreRunnerUp: string | null;
  isTournamentFinished: boolean;
};

function isDummyTeam(team?: TournamentTeamView | null): boolean {
  if (!team) return false;
  return team.player1?.phone === 'DUMMY_PLAZA' || team.phone1 === 'DUMMY_PLAZA';
}

/**
 * Obtiene los campeones y subcampeones de las categorías que ya hayan concluido su final.
 */
export function getTournamentChampions(tournament: TournamentView | null | undefined): TournamentChampionInfo[] {
  if (!tournament || !tournament.categories) return [];

  const champions: TournamentChampionInfo[] = [];

  for (const cat of tournament.categories) {
    if (!cat.matches || !cat.matches.length) continue;

    // Partidos de llave eliminatoria (sin grupo)
    const bracketMatches = cat.matches.filter((m) => !m.groupId && m.status !== 'CANCELLED');

    if (bracketMatches.length > 0) {
      // La final es el único partido de la ronda más alta (y no un BYE)
      const maxRound = Math.max(...bracketMatches.map((m) => m.round));
      const topRoundMatches = bracketMatches.filter((m) => m.round === maxRound);
      const finalMatch =
        topRoundMatches.find((m) => m.roundName === 'Final') ||
        (topRoundMatches.length === 1 ? topRoundMatches[0] : undefined);

      if (
        finalMatch &&
        finalMatch.status === 'COMPLETED' &&
        finalMatch.winnerId &&
        finalMatch.scoreTeam1 !== 'BYE'
      ) {
        const isTeam1Winner = finalMatch.winnerId === finalMatch.team1Id;
        const champion = isTeam1Winner ? finalMatch.team1 : finalMatch.team2;
        const runnerUp = isTeam1Winner ? finalMatch.team2 : finalMatch.team1;

        if (champion && !isDummyTeam(champion)) {
          champions.push({
            categoryId: cat.id,
            categoryName: cat.name,
            champion,
            runnerUp: runnerUp && !isDummyTeam(runnerUp) ? runnerUp : null,
            finalMatch,
            scoreChampion: isTeam1Winner ? finalMatch.scoreTeam1 : finalMatch.scoreTeam2,
            scoreRunnerUp: isTeam1Winner ? finalMatch.scoreTeam2 : finalMatch.scoreTeam1,
            isTournamentFinished:
              tournament.status === 'COMPLETED' ||
              bracketMatches.every((m) => m.status === 'COMPLETED'),
          });
        }
      }
    } else if (cat.format === 'ROUND_ROBIN' && cat.groups?.length === 1) {
      // Torneo de zonas puro (todos contra todos en un único grupo)
      const realGroupMatches = cat.matches.filter(
        (m) => m.groupId && m.status !== 'CANCELLED' && !isDummyTeam(m.team1) && !isDummyTeam(m.team2)
      );
      const allCompleted =
        realGroupMatches.length > 0 && realGroupMatches.every((m) => m.status === 'COMPLETED');

      if (allCompleted) {
        const firstGroup = cat.groups[0];
        const sorted = [...(firstGroup.teams || [])]
          .filter((gt) => !isDummyTeam(gt.team))
          .sort(compareStandings);
        const topPlacement = sorted[0];
        const runnerPlacement = sorted[1];

        if (topPlacement?.team) {
          champions.push({
            categoryId: cat.id,
            categoryName: cat.name,
            champion: topPlacement.team,
            runnerUp: runnerPlacement?.team || null,
            finalMatch: realGroupMatches[realGroupMatches.length - 1],
            scoreChampion: `${topPlacement.points} pts`,
            scoreRunnerUp: `${runnerPlacement?.points || 0} pts`,
            isTournamentFinished: true,
          });
        }
      }
    }
  }

  return champions;
}
