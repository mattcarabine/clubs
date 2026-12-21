# Analysis shows only what our Matches support, most useful first

By December 2026 Analysis was 22 phone screens long, a run of sections each added because it might be interesting. The owner felt the interesting parts were buried. We tested every section against the 182 recorded Matches (95 Wins, 11 draws, 76 losses): could the pattern it showed have come from luck?

- **Holds up:** how many humans the Opponent has (we win 86% against 2 and 36% against 6; p = 0.0005) and how strong it is (27% against stronger clubs, 53% similar, 70% weaker; p = 0.002).
- **Shows nothing:** time of night (p = 1.0), weekday or weekend (p = 0.85), place in the Session (p = 1.0), the Match after a Win or a defeat (p = 0.76), and runs of form, which are no streakier than coin flips would be (p = 0.20).
- **Too thin to say:** with and without a Squad Member, how many of us play, and who plays which Job.
- **True by definition:** "Top findings" led on goals and ratings, which are the result itself, and Wins against expected Wins over every Match is a curve set against the Matches it was fitted to.

Decisions (CLUBS-110):

- **The order is fixed by use.** EA's Skill Rating and Division, now and over time ("Ups and downs"); the State of the club; the filters with our record under them; who we're up against; why we win and lose; Squad Members; Line-ups; choices on the ball. What ignores the filters sits above them.
- **What shows nothing is gone**, not moved lower: when we play, after a result, top findings, the results charts, Wins against expected, the second and third views of the same Opponent split, with and without, and Squad Members playing. "Compare to" drops its time and day charts for the same reason.
- **One view for each question.** One chart for humans and one for strength. The full table of stats folds away under "Why we win, why we lose".
- **Nobody is judged on a small sample.** Under 10 Appearances in a Job there is no row in the Squad Members table, which says who was left out, and nobody is named as showing a stat most without 10 Appearances in that Job on each side, Wins and Dropped Points.
- **The write-ups' input is unchanged.** `outcomeSplit` still works out its findings and `afterResult` for the State of the club, though the page shows neither. (ADR 0013 changes this: the State of the club now gets the reasons Analysis shows.)

Considered and rejected: keeping the weak sections lower down or folded away (they still say something the data doesn't), and a "who plays where" section for line-ups (nothing in it can be told from luck yet).

Consequences: a section comes back, or a new one is added, only after a test on the recorded Matches shows it isn't luck. As Matches build up, the thin ones are worth testing again.
