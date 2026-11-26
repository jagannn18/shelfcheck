# Why the stock rules are what they are

This document explains the reasoning behind `src/lib/stock.ts`. The code is short and the tests are thorough, but neither records why the numbers were chosen, and those choices are the product.

## The thing being optimised

A shopper is deciding whether to walk to a pharmacy. There are two ways to be wrong, and they do not cost the same. Telling someone a medicine is in stock when it is not costs them a trip, and costs ShelfCheck their trust, probably permanently. Telling someone to call first when the medicine was actually sitting on the shelf costs them a phone call. So the rules are asymmetric on purpose: they lean towards admitting doubt.

This is also why there is no single "in stock" state. The strongest thing ShelfCheck will say is "likely in stock", and every status is paired with a sentence naming how many people said so and how long ago.

## Expiry before everything else

A report stops counting entirely after six hours. Stock in a small pharmacy turns over through the day, a morning delivery changes the answer, and a popular medicine can empty in an afternoon. Six hours is long enough that a lunchtime report still helps someone at four o'clock, and short enough that yesterday never leaks into today.

Reports past the window are not deleted from the view. They power the "no recent reports" state, which shows the last known answer and its age, because "someone said it was in stock eight hours ago" is more useful than silence. Past about two days even that stops being interesting, which is the lookback the database query uses.

## Weighting by who looked

A shopper sees the shelf. A staff member sees the shelf, the back room and the order book. A feed from the store's billing system sees what was actually sold. So the weights are 1, 2 and 3.

The practical effect is that one staff confirmation is as good as two independent shoppers, which is what makes the pharmacy-side flow worth building: it lets a store settle its own shelves with a single tap rather than waiting for strangers to agree.

Reports arriving through the public API are always recorded as shopper-weighted, regardless of what the request says. Anything more trusted has to come from a server-side path.

## Weighting by when

A report's weight is multiplied by 1 if it is under an hour old, 0.6 up to three hours, and 0.3 out to the six-hour expiry.

A smooth exponential decay would be more elegant and slightly more accurate. It was rejected because the rule has to be explainable in one sentence to a shopper who asks why a status changed, and "reports count for less as they age, in three steps" is a sentence. A curve is not.

The steps have a visible consequence worth knowing: two shopper reports from three hours ago total 1.2 and therefore read as "reported in stock", not "likely in stock". Two people agreed, but not recently enough to promise anything.

## The confirmation threshold

A side needs a total weight of 2 to be called "likely" rather than "reported". That is two fresh shoppers, or one staff member, or one shopper plus an older one if both are recent enough.

Two is the smallest number that means "independent agreement". One report is an observation; two is a pattern. Setting it to three would be safer per claim but would leave almost every shelf unconfirmed in a young network, and an app that never commits to anything is not worth opening.

## Disagreement

When fresh reports exist on both sides, ShelfCheck declares a dispute unless the majority is more than twice the minority. One against one is a dispute. Two against one is a dispute. Three against one is a verdict.

The two-against-one case is the interesting one, and it is deliberately conservative. The most common reason for a split is that the medicine ran out between the reports, and the newest report is the one that was right. Rather than guess, the app shows both counts and tells the shopper to call. Recency weighting already handles the clearer version of this: a fresh contradiction can outweigh older agreement on its own.

## The cooldown

One person may report the same brand at the same store once every two hours, enforced in the database against a salted hash of IP and user agent.

Without it, a single person could manufacture a "likely" verdict alone, which would quietly break the meaning of every confirmed status. Two hours is chosen to be longer than a shopping trip, so an honest person has no reason to hit it, while someone trying to game a store's status has to work at it.

This is a soft control and does not pretend otherwise. Shared connections collapse into one hash, and a determined person can change networks. It is sized to stop casual manipulation, not a motivated attacker; for that, the answer is store verification rather than cleverer hashing.

## What is still missing

Three gaps are known and none are solved by tuning constants.

Reports are not weighted by the reporter's history, because there is no account system yet. A person whose reports consistently match later store confirmations should count for more.

Stores whose reports consistently contradict their own feed are not flagged. That check becomes possible once feeds exist.

There is no seasonality. A pharmacy that is reliably out of a medicine every month-end is treated the same as one that is out at random.
