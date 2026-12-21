# Coaching walkthrough

## A 90-second portfolio demo

1. **Start at 85:01.** Madrid are level at 2–2 with ten players. Ask where the cover should be if the next attack breaks down. Keep the result hidden by staying in Coach desk.
2. **Read both sides of the last ten minutes.** Madrid lead 3–2 in shots and 3–2 in entries. Shot quality totals are close at 0.28 versus 0.24 xG, while Barcelona hold a 4–2 edge in pass alerts. Do not assume Madrid have complete control because they just scored.
3. **Inspect the Marcelo pass to James.** It scores roughly 69.4% for a shot within ten seconds if completed, but only 33.9% for pass completion—giving 23.5% expected shot threat. Move the target away from the centre to see how `P(complete)` and `P(shot | complete)` trade off. Neither model sees defenders or offside, and the actual chance has its own xG.
4. **Make a call.** Keep the far full-back behind the ball and leave a midfielder inside the first defender. The trade-off is less presence on the far side. Log the instruction and a reason. Use the notebook to reveal the next five minutes only after committing.
5. **Discuss the outcome.** Through 90:01 Madrid record three shots and four entries. Barcelona take no shots. The winning move falls outside this window. Jump to 90′ and continue the replay, then inspect the decisive sequence in Tactics. A favourable five-minute sample can miss a later breakdown.
6. **Switch to live tagging.** Log two central entries for the opposition. Choose *Screen the middle*, log the instruction and tag subsequent actions. The check compares the last five minutes with the next five minutes as they accrue.

## Touchline reference

| Evidence | Instruction to consider | Cost | What to watch next |
| --- | --- | --- | --- |
| One fewer player | Slow the ball with one defender and screen inside with the next | More time for the opponent to recycle | Central entries conceded |
| Two or more press escapes | Stagger the first two defenders and delay the jump until a backwards touch | More time for their centre-backs | Repeat bypasses |
| At least two entries in one dominant lane | Send wide support or screen the middle depending on the lane | Space on the opposite side | Repeat entries and cutbacks |
| Several dangerous completions or shots | Check the inside runner before doubling up wide | An uncontested cross | Next shot locations |
| Repeated entries with no shot | Delay the second runner for the cutback | Less midfield protection | Shots from the next entries |
| Leading late | Leave an outlet on the far side | Fewer numbers around the second ball | Immediate counters after clearances |

These are starting points for discussion, not causal prescriptions. Across 20,396 ten-minute rolling windows in the 120-match cohort ([the audit](../data/audit.json)), baseline next-5-minute averages are `0.69` shots and `0.83` box entries per side; down-a-player windows (`2.5%` frequency) average `0.96` opponent shots and `1.45` entries, dominant-lane windows (`25.6%`) average `0.84` opponent shots, while the high-danger/shot rule fires frequently (`65.8%`, `0.76` opponent shots). Review video and confirm player assignments before applying an instruction.

## Event operator guide

- **Clock** — Start at kick-off or set elapsed time. Pause during the interval. Leaving the live workspace pauses the clock. A reload restores the last saved elapsed time if browser storage is available. Check the clock after returning. Use one tab per match.
- **Entry** — Log one action crossing into the penalty area from outside. Record the side from the attacking team’s perspective. Their left maps to your right. The central lane spans y = 32 to 48.
- **Shot and goal** — Tag either a shot or a goal for each attempt. A goal already counts as a shot. A box entry requires a separate tag.
- **Beat press** — Tag the team that plays through the first line while retaining possession. Keep the same definition for both teams.
- **Completed pass** — Choose the team. Mark its start and end with that team attacking right. The model scores selected passes. Log entries separately even if you have marked the pass.
- **Red card** — Tag a dismissal for the affected team. The personnel count begins at eleven each. A normal substitution does not change it.
- **Log instruction** — Saves the currently selected brief to the event timeline. The latest call drives the five-minute comparison. Prior calls remain in the CSV. Review intervals start at the call and stop at five minutes. For events at the exact same second, recorded order resolves the boundary.
- **Export** — Save the event CSV before clearing the match. Undo removes the most recent tag, including an instruction. Saved replay decisions have their own CSV in *Previous calls*.

Sparse logging, an early start, game state, substitutions, stoppages and opponent changes can all affect the comparison. Check elapsed durations and coverage first. The table describes what happened around a decision. It cannot identify the cause.

## Portfolio description

Built an offline football analysis dashboard with a chronological evaluation of 117,117 attempted passes (91,082 completed) across 120 La Liga matches. Implemented two-stage browser inference (`P(complete)` and `P(shot | complete)`), manual in-game event tagging, timestamped coaching decisions, and a computer vision workflow for reviewing anonymous person detections.

A useful interview question is why `distance_to_goal` alone is so competitive for `P(shot | complete)`, why adding `goal_angle` still improves Average Precision, and why `HistGradientBoostingClassifier` matches linear logistic regression on `P(shot | complete)` (`0.843` AUC) while outperforming it on `P(complete)` (`0.887` vs `0.857` AUC). The next experiment would add StatsBomb 360/freeze-frame defender density to break the contextual ceiling on shot creation.
