# MindTag – Database (PostgreSQL + Prisma)

## Core models (gameplay)

### Game

```prisma
model Game {
  id              String    @id @default(uuid())
  roomId          String    @unique
  status          GameStatus
  currentPlayerId String?
  currentTurn     Int       @default(1)
  maxTurns        Int       @default(20)
  turnStartedAt   DateTime?
  turnEndsAt      DateTime?
  winnerId        String?
  startedAt       DateTime?
  endedAt         DateTime?

  turns           GameTurn[]
  words           GameWord[]
  players         GamePlayer[]
  messages        GameMessage[]
}
```

### GameTurn

```prisma
model GameTurn {
  id         String         @id @default(uuid())
  gameId     String
  playerId   String
  turnNumber Int
  startedAt  DateTime
  endedAt    DateTime?
  endReason  TurnEndReason?

  game       Game           @relation(fields: [gameId], references: [id])

  @@unique([gameId, turnNumber])
}
```

### GameMessage

```prisma
model GameMessage {
  id        String      @id @default(uuid())
  gameId    String
  turnId    String
  playerId  String
  type      MessageType
  content   String
  createdAt DateTime    @default(now())

  game      Game        @relation(fields: [gameId], references: [id])

  @@index([gameId, createdAt])
}
```

### GameWord

```prisma
model GameWord {
  id            String     @id @default(uuid())
  gameId        String
  playerId      String
  wordId        String?
  encryptedWord String
  source        WordSource

  game          Game       @relation(fields: [gameId], references: [id])

  @@unique([gameId, playerId])
}
```

## Enums (planned)

```prisma
enum GameStatus {
  WAITING
  READY
  IN_PROGRESS
  PLAYER_TURN
  FINISHED
  DRAW
  CANCELLED
}

enum MessageType {
  QUESTION
  ANSWER
  SYSTEM
  GUESS
}

enum TurnEndReason {
  END_TURN
  TIMER_EXPIRED
  CORRECT_GUESS
  GAME_ENDED
}

enum WordSource {
  RANDOM
  CATEGORY
  CUSTOM
}
```

## Supporting models

- `User` – registered accounts
- `GameRoom` – lobby / join codes
- `GamePlayer` – seat in a game/room
- `Word` / `Category` – word bank (seeded ~500 Bulgarian words across 6 categories via `packages/database/prisma/seed.ts`)
- `UserStatistics` – W/L/D and aggregates

Messages, turns, and outcomes are always persisted — Socket.IO memory is not the store of record.

Local DB bring-up: `pnpm db:setup` (`docker compose up -d --wait` → TCP wait → `prisma db push` → seed).
