'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  SOCKET_EVENTS,
  type GameMessagePayload,
  type GuessResultPayload,
  type TurnStartedPayload,
} from '@mindtag/shared';

export type SocketStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error';

export interface GameSocketHandlers {
  onMessage?: (payload: GameMessagePayload) => void;
  onTurnStarted?: (payload: TurnStartedPayload | Record<string, unknown>) => void;
  onTurnEnding?: (payload: unknown) => void;
  onTurnExpired?: (payload: unknown) => void;
  onGuessResult?: (payload: GuessResultPayload) => void;
  onFinished?: (payload: unknown) => void;
  onHistoryUnlocked?: (payload: unknown) => void;
  onState?: (payload: unknown) => void;
  onStatusChange?: (status: SocketStatus) => void;
}

export interface UseGameSocketOptions {
  gameId: string;
  url?: string;
  autoConnect?: boolean;
  handlers?: GameSocketHandlers;
}

function newEventId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function fetchSocketToken(): Promise<string | null> {
  try {
    const res = await fetch('/api/auth/socket-token', { credentials: 'include' });
    if (!res.ok) return null;
    const data = (await res.json()) as { token?: string };
    return data.token ?? null;
  } catch {
    return null;
  }
}

export function useGameSocket({ gameId, url, autoConnect = true, handlers }: UseGameSocketOptions) {
  const serverUrl = url ?? process.env.NEXT_PUBLIC_GAME_SERVER_URL ?? 'http://localhost:4001';
  const [status, setStatus] = useState<SocketStatus>('idle');
  const socketRef = useRef<Socket | null>(null);
  const handlersRef = useRef<GameSocketHandlers | undefined>(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  });

  const updateStatus = useCallback((next: SocketStatus) => {
    setStatus(next);
    handlersRef.current?.onStatusChange?.(next);
  }, []);

  const disconnect = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.removeAllListeners();
    socket.disconnect();
    socketRef.current = null;
    setStatus('disconnected');
  }, []);

  const connect = useCallback(() => {
    if (socketRef.current || !serverUrl || !gameId) return;
    updateStatus('connecting');

    void (async () => {
      try {
        const token = await fetchSocketToken();
        if (!token) {
          updateStatus('error');
          return;
        }

        const socket = io(serverUrl, {
          withCredentials: true,
          autoConnect: false,
          auth: { token, gameId },
          reconnectionDelay: 1000,
          reconnectionDelayMax: 15_000,
          timeout: 8000,
        });
        socketRef.current = socket;

        socket.on('connect', () => {
          updateStatus('connected');
          socket.emit('game:join', { gameId });
          socket.emit(SOCKET_EVENTS.CLIENT.REQUEST_STATE, { gameId });
        });
        socket.on('disconnect', () => updateStatus('disconnected'));
        socket.on('connect_error', () => updateStatus('error'));

        const S = SOCKET_EVENTS.SERVER;
        socket.on(S.MESSAGE, (p: GameMessagePayload) => handlersRef.current?.onMessage?.(p));
        socket.on(S.TURN_STARTED, (p: TurnStartedPayload) =>
          handlersRef.current?.onTurnStarted?.(p),
        );
        socket.on(S.TURN_ENDING, (p: unknown) => handlersRef.current?.onTurnEnding?.(p));
        socket.on(S.TURN_EXPIRED, (p: unknown) => handlersRef.current?.onTurnExpired?.(p));
        socket.on(S.GUESS_RESULT, (p: GuessResultPayload) =>
          handlersRef.current?.onGuessResult?.(p),
        );
        socket.on(S.FINISHED, (p: unknown) => handlersRef.current?.onFinished?.(p));
        socket.on(S.HISTORY_UNLOCKED, (p: unknown) =>
          handlersRef.current?.onHistoryUnlocked?.(p),
        );
        socket.on(S.STATE, (p: unknown) => handlersRef.current?.onState?.(p));

        socket.connect();
      } catch {
        socketRef.current = null;
        updateStatus('error');
      }
    })();
  }, [serverUrl, gameId, updateStatus]);

  useEffect(() => {
    if (autoConnect) connect();
    return () => {
      const socket = socketRef.current;
      if (socket) {
        socket.removeAllListeners();
        socket.disconnect();
        socketRef.current = null;
      }
    };
  }, [autoConnect, connect]);

  const emit = useCallback(
    (event: string, payload: Record<string, unknown> = {}): boolean => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) return false;
      socket.emit(event, { gameId, ...payload });
      return true;
    },
    [gameId],
  );

  const emitAck = useCallback(
    (event: string, payload: Record<string, unknown> = {}) =>
      new Promise<{ ok: boolean; error?: string }>((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          resolve({ ok: false, error: 'Няма връзка с игровия сървър' });
          return;
        }
        socket.timeout(8000).emit(event, { gameId, ...payload }, (err: Error | null, res: { ok?: boolean; error?: string }) => {
          if (err) resolve({ ok: false, error: 'Времето за отговор изтече' });
          else resolve({ ok: Boolean(res?.ok), error: res?.error });
        });
      }),
    [gameId],
  );

  const sendQuestion = useCallback(
    (content: string) =>
      emit(SOCKET_EVENTS.CLIENT.QUESTION, { content, clientEventId: newEventId() }),
    [emit],
  );
  const sendAnswer = useCallback(
    (content: string) =>
      emit(SOCKET_EVENTS.CLIENT.ANSWER, { content, clientEventId: newEventId() }),
    [emit],
  );
  const sendGuess = useCallback(
    (content: string) =>
      emit(SOCKET_EVENTS.CLIENT.GUESS, { content, clientEventId: newEventId() }),
    [emit],
  );
  const endTurn = useCallback(() => emit(SOCKET_EVENTS.CLIENT.END_TURN, {}), [emit]);
  const requestState = useCallback(() => emit(SOCKET_EVENTS.CLIENT.REQUEST_STATE, {}), [emit]);
  const startGame = useCallback(() => emitAck('game:start', {}), [emitAck]);

  return {
    status,
    connected: status === 'connected',
    connect,
    disconnect,
    sendQuestion,
    sendAnswer,
    sendGuess,
    endTurn,
    requestState,
    startGame,
  };
}
