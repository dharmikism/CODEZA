# Ideas for Codeza

## What to build next

**1. Give every day a different problem for at least a month.** The 21 current problems cover three weeks. Add 14 more across all five difficulty bands, starting with beginner-friendly problems on strings, sorting and sets. Include a topic, one optional hint, a short explanation and an independently tested reference solution. Keep several additional problems exclusive to rated matches. Track how often both players get an unfamiliar problem.

**2. Let players finish a problem after a loss.** Put a private “Try again” action on the match summary. Restore the player's draft, turn on hints and run the same tests without changing the result or awarding daily credit. Count how often a player solves the problem on a later attempt.

**3. Help friends find a match when the queue is quiet.** After 30 seconds, offer to copy a challenge link or switch to solo practice. Show that leaving for practice cancels the search. Measure how many players start a match or a practice run within two minutes of joining the queue.

**4. Turn rank banners into shareable milestones.** After a promotion, offer a card with the new landscape, tier and username. Preview the exact card before sharing. Keep email, solution code and moderation details out of the card. Measure how often a shared profile leads to a challenge.

## What to try after that

| Idea | First version | How to evaluate it |
|---|---|---|
| Weekly practice board | Rank solo players by distinct London days solved this week. Give ties the same place and let friends filter by handle. Keep rated scores separate. | Track how many first-time solvers return on a second day. |
| Weekly clubs | Let a small group join with an invite code and compare days solved that week. Let players leave and make clubs private by default. | Check how many clubs have at least two active members in the second week. |
| Post-match comparison | Once a match finishes, show both players’ accepted solutions side by side with the first passing submission time and runtime on large tests. | Check how many players review a solution before playing again. |
| Scheduled tournaments | Start with a single weekly event. Use a fixed problem set, a common start time, and standings separate from the permanent ladder. | Track completion and judge wait times at the start of the event. |
| More languages | Pilot one additional language in solo practice. Benchmark every problem before opening mixed-language rated matches. | Compare reference runtimes, false timeouts and queue delays across languages. |

## Before inviting a larger audience

Add and test a password reset flow, move regular backup copies off the game server, and practise restoring them. Put the judge on a separate worker host as usage grows. Track queue wait times and failed judgements. Evaluate these ideas with aggregate counts and avoid recording players’ practice code.
