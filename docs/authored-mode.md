# Design: Authored mode (player-written problems)

Status: **designed, not built.** The data model and judge already support it. This doc describes what remains.

## The idea

Each player writes a problem for their opponent: a statement, tests and a reference solution. Each player then solves the problem the *other* player wrote. A problem only counts if its author's reference solution passes all of its tests.

## Match flow

```
queue ──► AUTHORING (e.g. 10 min) ──► VALIDATING ──► SOLVING (e.g. 15 min) ──► FINISHED
              │                           │
              │ author edits statement,   │ reference run in the sandbox against
              │ tests, reference; can     │ every test (validateProblem())
              │ "dry-run" validation      │
              ▼                           ▼
         timeout with no valid problem ──► that player forfeits (opponent wins)
         both invalid ──► ABORTED, no rating change
```

1. **Authoring phase.** Both players get an editor with three tabs:
   - Statement (markdown)
   - Tests (input/expected pairs, at least 1 sample and N hidden)
   - Reference solution

   **Validate** runs the reference against every test. It works like *Run samples* and can be repeated.

2. **Lock-in.** A player submits their problem. The server runs `validateProblem()` (already in `packages/judge/src/validate.ts`): the reference must pass every test within `headroom × timeLimit`.
   - If it fails, the problem goes back to the author with the reasons. While authoring time remains, the author can fix it.
   - Once both problems are `ACCEPTED`, or the authoring timer runs out, the solve phase starts.

3. **Solving phase.** This is the same match room as today. Each `MatchPlayer.problemId` points at the opponent's problem. Winner rules, tie window, timer and anti-cheat are unchanged.

## Data model: already in place

| Field | Use |
|---|---|
| `Match.mode = AUTHORED` | selects this flow |
| `MatchPlayer.problemId` | the problem *this* player solves, which is the opponent's |
| `Problem.source = PLAYER`, `authorId` | ownership |
| `Problem.status: DRAFT → VALIDATING → ACCEPTED \| REJECTED` | lock-in pipeline |
| `Problem.referenceSolution`, `validationLog` | the gate and its report to the author |
| `TestCase.isSample`, `isLarge` | which tests are shown to the solver, and which decide runtime tie-breaks |

Still to add:
- `Match.phase` (`AUTHORING | SOLVING`)
- `Match.authoringEndsAt`
- per-player `authoredProblemId` on `MatchPlayer` (the problem they wrote)

## Fairness and abuse

Player-written problems invite "impossible" or trick problems. Mitigations, roughly in order of importance:

- **Reference must pass, with headroom.** This is already enforced. Requiring under 60% of the time limit stops "barely passes" problems.
- **Minimum test set.** Require at least 1 sample and at least 5 hidden tests. At least one test should be *large* (input over a size threshold) so runtime tie-breaks mean something.
- **Statement ↔ samples consistency.** Samples are shown to the solver and must pass the reference. That already falls out of the validation run.
- **Limits are capped.** Authors pick time and memory limits within platform bounds, for example 1–5 s and 64–512 MB.
- **Scoring asymmetry.** If neither player solves the other's problem, it's a draw. Optionally, a problem *nobody* solves across several matches can be flagged for review, or reduce the author's rating gain later.
- **Moderation.** Statements are user content, so render markdown without raw HTML (`react-markdown` already does) and add a report button.
- **Reuse.** Accepted player problems can join the matchmaking pool for standard matches once they've been solved by enough players, which acts as a quality signal.

## Rating

Rating works as today: one Glicko-2 result per match. Authoring quality only counts through the solve race itself. A separate "author rating" is an option for later.

## Implementation sketch

1. Add the `phase` fields and an `authoring` state to `ActiveMatch` in `apps/realtime/src/matches.ts`.
2. Add socket events: `author:save` (draft), `author:validate` (dry run → `ValidationReport`) and `author:submit` (lock-in).
3. Reuse `validateProblem(executor, …)` for both the dry run and lock-in.
4. Add a client authoring view with three tabs and a validation report panel.
5. On the transition to SOLVING, set each `MatchPlayer.problemId` to the opponent's accepted problem and start the existing solve timer.
6. Tests: extend `scripts/e2e-edge.ts` with cases where one player submits an invalid problem, one times out, and both problems are valid.
