/** Matches that show the Lead Reasons (CLUBS-112), for the specs of the page and of the State of the club. */
import { lasting, loss, OUR_CLUB_ID, win } from "./match-builders.ts";
import {
  bare,
  KABEEBLE,
  OPPONENT_ID,
  playing,
  THEIR_MIDFIELDER,
} from "./match-events.ts";
import { daysAgo } from "./record.ts";

/** EA's codes: a defender beaten, the ball lost in midfield, an interception, and the ball won in each third. */
const BEATEN = 112;
const LOST = 106;
const INTERCEPTION = 6;
const WON_DEFENSIVE = 108;
const WON_MIDDLE = 109;
const WON_ATTACKING = 110;

/**
 * One Match: how many of 10 one-on-ones we won (they win half), and how often
 * we won the ball back, a third of it each way that counts. Winning it in our
 * own third never counts, so there is always plenty of that.
 */
function built(body: ReturnType<typeof win>, beaten: number, wonBack: number) {
  const match = playing(lasting(bare(body), 90), OUR_CLUB_ID, KABEEBLE, {
    [BEATEN]: beaten,
    [LOST]: 10 - beaten,
    [INTERCEPTION]: wonBack / 3,
    [WON_MIDDLE]: wonBack / 3,
    [WON_ATTACKING]: wonBack / 3,
    [WON_DEFENSIVE]: 6,
  });
  return playing(match, OPPONENT_ID, THEIR_MIDFIELDER, {
    [BEATEN]: 5,
    [LOST]: 5,
  });
}

/** `each` good Matches, all but one won, then `each` bad ones, all but one lost; the last `end` days ago. */
export function goodThenBad(each: number, end = 1) {
  return Array.from({ length: 2 * each }, (_, i) => {
    const good = i < each;
    const exception = i % each === 0;
    const won = exception ? !good : good;
    const result = won ? win : loss;
    return built(
      result(daysAgo(end + 2 * each - 1 - i)),
      good ? 8 : 2,
      good ? 12 : 6,
    );
  });
}
