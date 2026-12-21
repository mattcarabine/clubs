# Judge every Appearance by the Job it was in, not each Squad Member by one position

The site compared Squad Members by giving each one a Main Position and counting only their Appearances in it (CLUBS-82), first where they had played most, then where most of their latest 10 Appearances were (CLUBS-104). That holds while people keep their places. By December 2026 the squad changed places from Match to Match, and over 182 Matches it had stopped working: since 21 November the Main Position had flipped 8 times for one Squad Member and 10 for another, and about half their Matches were hidden whichever way it pointed. "Midfielder" was also two different games. In opposing teams, a defensive midfielder has 0.36 goals and assists and 2.6 interceptions per 90; an attacking one has 1.04 and 1.1.

Decisions (CLUBS-107):

- **The unit is the Appearance, and its Job.** An Appearance is up front, in attacking midfield, in defensive midfield, in defence or in goal. Everything that judges how someone played compares them with others doing that Job: a table per Job on Squad, Jobs side by side on a profile, Compare over a Job both have done, and a Yardstick of the opposing humans in the same Job. Nobody has a main position, and no Match is hidden because of where it was played.
- **The Job is EA's Position Group, with midfield split by Build Type.** Build Type is EA's `archetypeid`, on every player in every Match, which EA does not name. The owner drew the line from knowing the game: 8 and below defend, 9 and above attack. It agrees with what opponents using each type do, but EA could renumber the types in a new FC release. The rule is `jobOf` in `app/stats/jobs.ts` and nowhere else.
- **We store the Build Type, not the Job** (`appearances.build_type`), so moving the line is a code change with no migration. Old Matches are backfilled from their Raw Payloads (ADR 0003).
- **One overall line adds the Jobs up**: Appearances, goals, assists and man of the match, with no rates or ratings, which mean different things in different Jobs.
- **Write-ups follow the same rule.** The coach, the Session recap, the State of the club and the player summaries get each Squad Member's numbers per Job, and are told never to set one Job against another. Those already written stay as they are, bar the player summaries.
- **Prizes are left alone.** A Session's top performer and the Season Review's Awards still rank everyone together by EA's match ratings, goals and the like: they name who had the best night or Season, not who is better at a Job.
- **Form crosses Jobs.** Hot and Cold compare each of the last 5 ratings with the Squad Member's usual in that same Job, so a move is never read as a dip.
- **A midfielder with no Build Type has no Job.** They count in the overall line and nowhere else, rather than being guessed at.

Considered and rejected: keeping a Main Position with a shorter or longer window (it still hides half the Matches of anyone who moves); one pooled figure adjusted for position (a score of our own, which the owner does not want for a Squad Member); and leaving midfield whole (it judges a holding player on goals).

Consequences: figures rest on fewer Matches each, so a Job done under 10 times is marked "Small sample". Player summaries are written per Job, so every one is rewritten once. How results change with who plays where is a separate question, about line-ups rather than Squad Members.
