# A calmer look: each page leads with its story, and green means a win

By December 2026 the site had grown a page and a panel at a time, and the owner found it hard to look at. Measured on the Matches page at 1440px: 298 of 404 pieces of text were in capitals, 67 elements were green for five different reasons (wins, tabs, chosen filters, labels, headings), 218 had slanted edges, "League" appeared 26 times and our own name 28 times. The latest Match was on the page twice, and the first Session in the list started near the bottom of the screen. Everything shouted, so nothing stood out.

On 2026-12-21 the owner agreed a new direction from mockups made with real data (CLUBS-114, 115 and 116):

- **A page opens with its answer, not its name.** The Matches page opens on the last Session: "Won 2, drew 1, lost 3", every score in the order it was played, how it went and who played well. Earlier Sessions are a plain list under it. A profile opens on a short overview with the rest behind tabs.
- **On a result, green only ever means a win.** Draws and defeats are on a quiet panel with a coloured rule along the foot, and the word (Won, Drew, Lost) is always there. What is chosen (a tab, a filter) is white, never green.
- **Slants are for the lead scores only.** They were the broadcast look; used everywhere they were noise. Everything else is square.
- **Sentence case everywhere.** Capitals are for names that have them.
- **The display face is for the page title, records and scores.** Everything else is the text face, one size up from before.
- **Say what is unusual, not what is normal.** Only a playoff is named, never "League"; our own name is never beside our own score.

Dark, the two typefaces, the crest, the palette and the four tabs (ADR 0008) stay. Analysis keeps what it shows and its order (ADR 0012); only its styling changes.

Considered and rejected: a light theme and a new palette (the colours were never the problem, how many jobs each did was), and keeping the hero ScoreBar for the latest Match (a night is a Session, so one Match out of six was the wrong thing to lead with).

Consequences: the broadcast components (`ScoreBar`, `HeadToHeadBar`, `MilestoneCard`, `PlayerChip`, `FormGuide` and their badges) went with CLUBS-116, and a Match, Session, Opponent or Milestone is now the same few pieces everywhere: a score with the result in words, a plain row, a plain table. The skill ratings, key stats and top performers that sat under the latest Match are now one click away on its own page. `SessionHeader`, `Ticker` and `TopPerformersStrip` are gone. A new component starts from these rules, and adding a second meaning to green needs a new ADR.
