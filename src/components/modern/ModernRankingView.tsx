'use client';

import { useState } from 'react';
import { BarChart3, Crown, Medal, Trophy } from 'lucide-react';

export interface ModernRankingCategory {
  id: string;
  name: string;
  description?: string | null;
  showPoints: boolean;
  showPlayed: boolean;
  showWon: boolean;
  showLost: boolean;
  entries: {
    id: string;
    displayName: string;
    isCurrentUser: boolean;
    points: number;
    matchesPlayed: number;
    matchesWon: number;
    matchesLost: number;
  }[];
}

export default function ModernRankingView({
  categories,
  rankingsEnabled,
  primaryColor,
  primaryForeground,
}: {
  categories: ModernRankingCategory[];
  rankingsEnabled: boolean;
  primaryColor: string;
  primaryForeground: string;
}) {
  const [selectedId, setSelectedId] = useState(categories[0]?.id || '');
  const activeCat = categories.find((c) => c.id === selectedId) || categories[0] || null;

  if (!rankingsEnabled) {
    return (
      <div className="pro-glass-card rounded-3xl py-16 px-6 text-center space-y-2">
        <BarChart3 className="w-10 h-10 mx-auto text-muted-foreground/40" />
        <h2 className="font-display text-lg font-black">Ranking temporalmente oculto</h2>
        <p className="text-xs text-muted-foreground">Volvé a consultar más adelante.</p>
      </div>
    );
  }

  if (categories.length === 0 || !activeCat) {
    return (
      <div className="pro-glass-card rounded-3xl py-16 px-6 text-center space-y-2">
        <Trophy className="w-10 h-10 mx-auto text-muted-foreground/40" />
        <h2 className="font-display text-lg font-black">Todavía no hay rankings publicados</h2>
        <p className="text-xs text-muted-foreground">Las posiciones aparecerán acá apenas se publiquen.</p>
      </div>
    );
  }

  const top3 = activeCat.entries.slice(0, 3);
  const rest = activeCat.entries.slice(3);
  const myIndex = activeCat.entries.findIndex((e) => e.isCurrentUser);

  // Orden visual del podio: 2°, 1° (centro elevado), 3°
  const podiumOrder = [
    top3[1] ? { entry: top3[1], rank: 2, height: 'pt-6', badge: 'bg-slate-300 text-slate-900', ring: 'border-slate-300/60' } : null,
    top3[0] ? { entry: top3[0], rank: 1, height: 'pt-0', badge: 'bg-amber-400 text-amber-950', ring: 'border-amber-400/70' } : null,
    top3[2] ? { entry: top3[2], rank: 3, height: 'pt-8', badge: 'bg-orange-300 text-orange-950', ring: 'border-orange-300/60' } : null,
  ].filter(Boolean) as {
    entry: ModernRankingCategory['entries'][number];
    rank: number;
    height: string;
    badge: string;
    ring: string;
  }[];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-[var(--color-primary)]" /> Ranking Oficial
        </h1>
        <p className="text-xs font-medium text-muted-foreground">
          Podio y tabla actualizada por categoría
        </p>
      </div>

      {/* Chips de Categorías */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {categories.map((cat) => {
          const isSel = cat.id === activeCat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedId(cat.id)}
              className={`px-4 py-2 rounded-full text-xs font-black shrink-0 border transition-all active:scale-95 ${
                isSel ? 'border-transparent shadow-sm' : 'bg-card/80 border-border text-muted-foreground'
              }`}
              style={isSel ? { backgroundColor: primaryColor, color: primaryForeground } : undefined}
            >
              {cat.name}
            </button>
          );
        })}
      </div>

      {/* Mi Posición destacada */}
      {myIndex >= 0 && (
        <div
          className="rounded-2xl p-3.5 border flex items-center justify-between"
          style={{
            backgroundColor: `${primaryColor}18`,
            borderColor: `${primaryColor}45`,
          }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-xl font-num font-extrabold text-sm flex items-center justify-center"
              style={{ backgroundColor: primaryColor, color: primaryForeground }}
            >
              #{myIndex + 1}
            </span>
            <div>
              <p className="text-xs font-black">Tu posición en {activeCat.name}</p>
              <p className="text-[11px] font-semibold text-muted-foreground">
                {activeCat.entries[myIndex].displayName}
              </p>
            </div>
          </div>
          {activeCat.showPoints && (
            <span className="font-num text-lg font-extrabold text-[var(--color-primary)]">
              {activeCat.entries[myIndex].points} pts
            </span>
          )}
        </div>
      )}

      {/* PODIO VISUAL TOP 3 */}
      {top3.length > 0 && (
        <div className="grid grid-cols-3 gap-2 items-end pt-2">
          {podiumOrder.map(({ entry, rank, height, badge, ring }) => (
            <div key={entry.id} className={height}>
              <div
                className={`pro-glass-card rounded-3xl p-3 text-center border-2 ${ring} flex flex-col items-center gap-1.5 relative`}
              >
                {rank === 1 && (
                  <Crown className="w-5 h-5 text-amber-400 fill-amber-400 -mt-1" />
                )}
                <span className={`w-8 h-8 rounded-full font-num font-extrabold text-xs flex items-center justify-center ${badge}`}>
                  {rank}°
                </span>
                <p className="text-xs font-black leading-tight line-clamp-2 min-h-[2rem] flex items-center">
                  {entry.displayName}
                </p>
                {activeCat.showPoints && (
                  <span className="font-num text-sm font-extrabold text-[var(--color-primary)]">
                    {entry.points}
                    <span className="text-[9px] font-bold opacity-75 ml-0.5">pts</span>
                  </span>
                )}
                {(activeCat.showWon || activeCat.showLost) && (
                  <span className="text-[10px] font-bold text-muted-foreground">
                    {entry.matchesWon}G · {entry.matchesLost}P
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* LISTA RESTO DE POSICIONES (SIN TABLA ANCHA) */}
      {rest.length > 0 && (
        <div className="pro-glass-card rounded-3xl divide-y divide-border/70 overflow-hidden">
          {rest.map((entry, i) => {
            const rank = i + 4;
            return (
              <div
                key={entry.id}
                className={`px-4 py-3 flex items-center justify-between gap-3 ${
                  entry.isCurrentUser ? 'bg-[var(--color-primary)]/12' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-xl bg-muted font-num font-extrabold text-xs flex items-center justify-center shrink-0 text-muted-foreground">
                    {rank}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-black truncate">
                      {entry.displayName}
                      {entry.isCurrentUser && (
                        <span className="ml-1.5 text-[10px] font-black text-[var(--color-primary)]">· Vos</span>
                      )}
                    </p>
                    {(activeCat.showPlayed || activeCat.showWon) && (
                      <p className="text-[10px] font-semibold text-muted-foreground">
                        {activeCat.showPlayed ? `${entry.matchesPlayed} PJ` : ''}
                        {activeCat.showWon ? ` · ${entry.matchesWon} PG` : ''}
                        {activeCat.showLost ? ` · ${entry.matchesLost} PP` : ''}
                      </p>
                    )}
                  </div>
                </div>

                {activeCat.showPoints && (
                  <span className="font-num text-sm font-extrabold text-[var(--color-primary)] shrink-0">
                    {entry.points} <span className="text-[10px] opacity-70">pts</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
