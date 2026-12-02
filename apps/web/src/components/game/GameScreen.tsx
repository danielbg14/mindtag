'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameMessagePayload, GuessResultPayload, TurnPhase, TurnStartedPayload } from '@mindtag/shared';
import { Badge } from '@/components/ui/Badge';
import { buttonClasses } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Logo';
import { useGameSocket, type SocketStatus } from '@/hooks/useGameSocket';
import { ApiRequestError, apiFetch } from '@/lib/client-api';
import type { GameMessageDto, GameViewDto } from '@/lib/dto';
import { formatRoomCode } from '@/lib/format';
import { resolveTurnPhase } from '@/lib/turn-phase';
import { GameBoard, type GuessFeedback } from './GameBoard';


const POLL_OFFLINE_MS = 3000;
const POLL_ONLINE_MS = 15000;
const NO_SERVER = 'Няма връзка с игровия сървър. Опитай отново след малко.';

function mergeMessages(prev: GameMessageDto[], incoming: GameMessageDto[]): GameMessageDto[] {
  const byId = new Map(prev.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function isCurrent(view: GameViewDto, playerId: string | null): boolean {
  if (!playerId) return false;
  return playerId === view.me.playerId || (view.me.userId !== null && playerId === view.me.userId);
}

export function GameScreen({ gameId }: { gameId: string }) {
  const router = useRouter();
  const [view, setView] = useState<GameViewDto | null>(null);
  const [messages, setMessages] = useState<GameMessageDto[]>([]);
  const [fatal, setFatal] = useState<{ message: string; status: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [guessFeedback, setGuessFeedback] = useState<GuessFeedback | null>(null);
  const [connection, setConnection] = useState<SocketStatus>('idle');
  const feedbackId = useRef(0);

  /* ---- REST snapshot ---- */
  const refresh = useCallback(async () => {
    try {
      const data = await apiFetch<GameViewDto>(`/api/games/${gameId}`);
      setView(data);
      setMessages((prev) => mergeMessages(prev, data.messages));
      setFatal(null);
    } catch (e) {
      if (e instanceof ApiRequestError && [401, 403, 404].includes(e.status)) {
        setFatal({ message: e.message, status: e.status });
      }
      // transient network errors: keep the last known state
    }
  }, [gameId]);

  /* ---- realtime (stub: degrades gracefully when the server is down) ---- */
  const socket = useGameSocket({
    gameId,
    handlers: {
      onStatusChange: setConnection,
      onMessage: (p: GameMessagePayload) => {
        // Ignore non-message payloads (e.g. accidental full state objects)
        const validTypes = new Set(['QUESTION', 'ANSWER', 'GUESS', 'SYSTEM']);
        if (!p || typeof p.content !== 'string' || !p.playerId || !validTypes.has(p.type)) {
          void refresh();
          return;
        }
        const msg: GameMessageDto = {
          id: p.id ?? `${p.type}-${p.createdAt ?? Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          type: p.type,
          content: p.content,
          playerId: p.playerId,
          turnId: p.turnId,
          createdAt: p.createdAt ?? new Date().toISOString(),
        };
        setMessages((prev) => mergeMessages(prev, [msg]));
      },

      onTurnStarted: (payload) => {
        setNotice(null);
        const p = payload as Partial<TurnStartedPayload>;
        setView((v) =>
          v && {
            ...v,
            game: {
              ...v.game,
              status: 'PLAYER_TURN',
              currentPlayerId: p.currentPlayerId ?? v.game.currentPlayerId,
              currentTurn: p.turnNumber ?? v.game.currentTurn,
              turnEndsAt: p.turnEndsAt ?? v.game.turnEndsAt,
            },
          },
        );
        void refresh();
      },
      onTurnEnding: () => setNotice('Остават броени секунди!'),
      onTurnExpired: () => {
        setNotice('Времето за хода изтече.');
        void refresh();
      },
      onGuessResult: (p: GuessResultPayload) => {
        feedbackId.current += 1;
        setGuessFeedback({ id: feedbackId.current, correct: p.correct, message: p.message });
      },
      onFinished: () => router.push(`/game/${gameId}/results`),
      onState: () => void refresh(),
    },
  });

  /* ---- polling fallback: fast while offline, slow safety net while connected ---- */
  const online = socket.connected;
  useEffect(() => {
    let stopped = false;
    const tick = () => {
      if (!stopped) void refresh();
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, online ? POLL_ONLINE_MS : POLL_OFFLINE_MS);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(id);
    };
  }, [refresh, online]);

  /* ---- finished → results ---- */
  const status = view?.game.status;
  useEffect(() => {
    if (status === 'FINISHED' || status === 'DRAW') router.replace(`/game/${gameId}/results`);
  }, [status, gameId, router]);

  /* ---- actions ---- */
  function send(fn: (text: string) => boolean, text: string): boolean {
    if (!text) return false;
    const sent = fn(text);
    setNotice(sent ? null : NO_SERVER);
    if (sent) {
      // Pull authoritative phase as soon as the server acknowledges via state events
      window.setTimeout(() => void refresh(), 120);
    }
    return sent;
  }
  function endTurn(): boolean {
    const sent = socket.endTurn();
    setNotice(sent ? null : NO_SERVER);
    if (sent) window.setTimeout(() => void refresh(), 120);
    return sent;
  }

  const phase: TurnPhase = view
    ? view.phase ??
      resolveTurnPhase({
        status: view.game.status,
        currentTurn: view.game.currentTurn,
        isAsker: isCurrent(view, view.game.currentPlayerId),
        messages,
      })
    : 'wait';


  /* ---- render ---- */
  if (fatal) {
    return (
      <div className="mx-auto flex min-h-svh max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
        <Logo />
        <h1 className="font-display text-3xl font-bold">Играта не е достъпна</h1>
        <p className="text-muted">{fatal.message}</p>
        <Link href={fatal.status === 401 ? '/login' : '/play'} className={buttonClasses('primary', 'md', 'mt-2')}>
          {fatal.status === 401 ? 'Вход' : 'Към игрите'}
        </Link>
      </div>
    );
  }

  const live = status === 'PLAYER_TURN' || status === 'IN_PROGRESS';

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b border-line bg-bg/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-3 px-4">
          <Logo size="sm" href="/play" />
          <div className="flex items-center gap-2">
            <span className="hidden text-xs font-semibold uppercase tracking-[0.2em] text-muted sm:inline">Стая</span>
            <Badge tone="teal">{view ? formatRoomCode(view.game.roomCode) : '------'}</Badge>
          </div>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col px-4 py-5 sm:py-7">
        {!view ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-muted" aria-live="polite">
            <span className="size-8 animate-spin rounded-full border-2 border-teal border-t-transparent" />
            <p>Зареждане на играта…</p>
          </div>
        ) : (
          <GameBoard
            view={view}
            messages={messages}
            phase={phase}
            live={live}
            connection={connection}
            guessFeedback={guessFeedback}
            notice={notice}
            onQuestion={(t) => send(socket.sendQuestion, t)}
            onAnswer={(t) => send(socket.sendAnswer, t)}
            onGuess={(t) => send(socket.sendGuess, t)}
            onEndTurn={endTurn}
          />

        )}
        {view && !live && status !== 'FINISHED' && status !== 'DRAW' && (
          <p className="mt-4 text-center text-sm text-muted">
            Играта още не е започнала.{' '}
            <Link href={`/room/${view.game.roomCode}`} className="font-semibold text-teal hover:underline">
              Към лобито
            </Link>
          </p>
        )}
      </main>
    </div>
  );
}