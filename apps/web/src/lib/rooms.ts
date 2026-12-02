import type { Prisma } from '@mindtag/database';
import { roomCodeSchema } from '@mindtag/shared';
import { ApiError } from './api';
import { prisma } from './prisma';

export const roomInclude = {
  game: { include: { players: { orderBy: { seat: 'asc' } } } },
} satisfies Prisma.GameRoomInclude;

export type RoomWithGame = Prisma.GameRoomGetPayload<{ include: typeof roomInclude }>;
export type RoomGame = NonNullable<RoomWithGame['game']>;

export async function loadRoom(code: string): Promise<RoomWithGame> {
  const parsed = roomCodeSchema.safeParse(code);
  const room = parsed.success
    ? await prisma.gameRoom.findUnique({ where: { code: parsed.data }, include: roomInclude })
    : null;
  if (!room) throw new ApiError('Стаята не е намерена', 404);
  return room;
}

export function requireGame(room: RoomWithGame): RoomGame {
  if (!room.game) throw new ApiError('Стаята не е намерена', 404);
  return room.game;
}

export function serializeRoom(room: RoomWithGame, viewerId?: string | null) {
  const game = room.game;
  return {
    id: room.id,
    code: room.code,
    status: room.status,
    hostId: room.hostId,
    wordMode: room.wordMode,
    categoryId: room.categoryId,
    game: game && {
      id: game.id,
      status: game.status,
      wordMode: game.wordMode,
      categoryId: game.categoryId,
      currentPlayerId: game.currentPlayerId,
      currentTurn: game.currentTurn,
      maxTurns: game.maxTurns,
      turnEndsAt: game.turnEndsAt,
      winnerId: game.winnerId,
      startedAt: game.startedAt,
      endedAt: game.endedAt,
    },
    players:
      game?.players.map((p) => ({
        id: p.id,
        userId: p.userId,
        seat: p.seat,
        nickname: p.nickname,
        isReady: p.isReady,
        isHost: p.isHost,
        hasCustomWord: p.customWordForOpponent !== null,
        customWordForOpponent: viewerId && p.userId === viewerId ? p.customWordForOpponent : null,
      })) ?? [],
  };
}

export async function resolveWordSettings(
  wordMode: 'RANDOM' | 'CATEGORY' | 'CUSTOM',
  categoryId: string | null | undefined,
): Promise<{ wordMode: typeof wordMode; categoryId: string | null }> {
  if (wordMode !== 'CATEGORY') return { wordMode, categoryId: null };
  if (!categoryId) throw new ApiError('Изберете категория', 400);
  const category = await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } });
  if (!category) throw new ApiError('Категорията не е намерена', 404);
  return { wordMode, categoryId: category.id };
}
