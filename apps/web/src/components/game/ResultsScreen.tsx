'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppHeader } from '@/components/nav/AppHeader';
import { buttonClasses } from '@/components/ui/Button';
import { ApiRequestError, apiFetch, errorMessage } from '@/lib/client-api';
import type { GameHistoryDto, GameViewDto } from '@/lib/dto';
import { Conversation } from './Conversation';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; status: number }
  | { kind: 'locked'; view: GameViewDto }
  | { kind: 'ready'; view: GameViewDto; history: GameHistoryDto };

function matches(ref: string | null, p: { playerId: string; userId: string | null }): boolean {
  return !!ref && (ref === p.playerId || ref === p.userId);
}

export function ResultsScreen({ gameId }: { gameId: string }) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const view = await apiFetch<GameViewDto>(`/api/games/${gameId}`);
        let next: State;
        try {
          const history = await apiFetch<GameHistoryDto>(`/api/games/${gameId}/history`);
          next = { kind: 'ready', view, history };
        } catch (e) {
          if (e instanceof ApiRequestError && e.status === 403) next = { kind: 'locked', view };
          else throw e;
        }
        if (!cancelled) setState(next);
      } catch (e) {
        if (!cancelled) {
          setState({
            kind: 'error',
            message: errorMessage(e),
            status: e instanceof ApiRequestError ? e.status : 0,
          });
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [gameId]);

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-8 sm:px-6 sm:py-12">
        {state.kind === 'loading' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 py-24 text-muted" aria-live="polite">
            <span className="size-8 animate-spin rounded-full border-2 border-teal border-t-transparent" />
            <p>Зареждане на резултата…</p>
          </div>
        )}

        {state.kind === 'error' && (
          <div className="flex flex-col items-center gap-4 py-20 text-center">
            <h1 className="font-display text-3xl font-bold">Резултатът не е достъпен</h1>
            <p className="text-muted">{state.message}</p>
            <Link href={state.status === 401 ? '/login' : '/play'} className={buttonClasses('primary')}>
              {state.status === 401 ? 'Вход' : 'Към игрите'}
            </Link>
          </div>
        )}

        {state.kind === 'locked' && (
          <div className="flex flex-col items-center gap-4 py-20 text-center">
            <p className="font-display text-6xl font-extrabold text-amber">…</p>
            <h1 className="font-display text-3xl font-bold">Играта още не е приключила</h1>
            <p className="max-w-sm text-muted">Историята на разговора се отключва след края на играта.</p>
            <Link href={`/game/${gameId}`} className={buttonClasses('primary')}>
              Обратно към играта
            </Link>
          </div>
        )}

        {state.kind === 'ready' && <Outcome view={state.view} history={state.history} />}
      </main>
    </>
  );
}

function Outcome({ view, history }: { view: GameViewDto; history: GameHistoryDto }) {
  const me = view.me;
  const draw = history.status === 'DRAW';
  const won = !draw && matches(history.winnerId, me);
  const winner = history.players.find((p) => matches(history.winnerId, p));

  const headline = draw ? 'Равенство' : won ? 'Победа!' : 'Загуба';
  const tone = draw ? 'text-amber' : won ? 'text-teal' : 'text-danger';
  const headlineGradient = won
    ? undefined
    : draw
      ? 'linear-gradient(100deg, #fde68a, var(--amber))'
      : 'linear-gradient(100deg, #fecdd3, var(--danger))';
  const sub = draw
    ? 'Ходовете свършиха, а никой не позна думата.'
    : won
      ? 'Позна думата първи. Браво!'
      : `${winner?.nickname ?? 'Опонентът'} позна думата първи.`;

  const isMine = (id: string) => id === me.playerId || (me.userId !== null && id === me.userId);
  const nameFor = (id: string) => history.players.find((p) => p.playerId === id || p.userId === id)?.nickname ?? 'Система';

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-muted">Край на играта</p>
        <h1
          className="brand-hero rise-in !leading-[0.95] text-[clamp(3.5rem,13vw,7rem)]"
          style={{ backgroundImage: headlineGradient }}
        >
          <span className="sr-only">{headline}</span>
          <span aria-hidden>{headline}</span>
        </h1>
        <p className={`text-xl ${tone}`}>{sub}</p>
      </header>

      <section aria-label="Думите" className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
        {history.words.map((w) => (
          <div key={w.playerId} className="bg-bg-2/90 px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
              {isMine(w.playerId) ? 'Твоята дума беше' : `Думата на ${w.nickname} беше`}
            </p>
            <p className="font-display text-3xl font-extrabold text-amber">{w.word ?? '—'}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3" aria-label="История на разговора">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-ink-soft">Отключена история</h2>
        <div className="scrollbar-slim max-h-[28rem] overflow-y-auto rounded-2xl border border-line bg-black/20 p-3">
          <Conversation
            messages={history.messages}
            isMine={isMine}
            nameFor={nameFor}
            follow={false}
            showTurns
            emptyHint="В тази игра няма съобщения."
          />
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link href="/play" className={buttonClasses('primary', 'lg')}>
          Нова игра
        </Link>
        <Link href="/profile" className={buttonClasses('secondary', 'lg')}>
          Профил
        </Link>
      </div>
    </div>
  );
}
