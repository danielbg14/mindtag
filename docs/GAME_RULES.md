# MindTag – Game Rules (MVP 1.0)

## Overview

| Parameter | Value |
|-----------|-------|
| Players | 2 (1v1) |
| Turn length | 60 seconds |
| Max turns | 20 total |
| Questions / answers | Free text — **one question per turn** |
| Win condition | First correct guess |
| Draw | Max turns reached without a correct guess |

## Final rules

1. Each player receives a secret word.
2. Players see the **opponent's** word (never their own before the end).
3. A randomly chosen player starts as the asker.
4. The asker sends **exactly one** free-text question, then waits.
5. The opponent answers with free text.
6. After the answer, **roles swap automatically**: the previous answerer becomes the new asker.
7. On ask phase, a player may also guess their own secret word (before or instead of asking).
8. Every turn has a **60-second** limit covering ask + answer + optional guesses.
9. A correct guess ends the game with a win.
10. Reaching the maximum number of turns ends the game in a draw.
11. Full conversation history is revealed only after the game ends.

## Turn model (Q&A exchange)

Flow repeats until win/draw:

```
Asker asks (1 question) → waits
Opponent answers
→ roles swap (former opponent is now asker)
```

Client UI phases (`TurnPhase`):

| Phase | Meaning |
|-------|---------|
| `ask` | Your turn to ask (or guess / skip) |
| `wait` | Waiting for the other player (no chat input) |
| `answer` | You must answer their question |

Also ends a turn if:

- the asker skips voluntarily (`game:end_turn`), or
- the 60-second timer expires.

Only the asker may ask or guess. Only the non-asker may answer while a question is pending.

## Guess validation (deterministic)

Normalize Unicode, trim whitespace, strip punctuation, compare case-insensitively.

Examples for secret word `Жираф`:

| Guess | Result |
|-------|--------|
| жираф | correct |
| Жираф | correct |
| ЖИРАФ! | correct |
| Жирафи | incorrect |

No AI / fuzzy semantic matching in MVP.

## Word sources

- Random
- Category
- Custom (with duplicate-word checks)

## Out of scope (1.0)

3+ players, friends system, AI word generation, voice/video, animated replay, advanced leaderboards.
