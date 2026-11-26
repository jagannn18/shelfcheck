# Getting to real data

The hard part of ShelfCheck is not the app. It is having a signal worth opening the app for. This is the plan for getting one, written for a first launch in a single Indian neighbourhood.

## The cold start problem

With too few reports, nothing shows as likely in stock, shoppers conclude the app is empty, they stop opening it, and the reports dry up further. Every other risk in this project is smaller than that one.

The defence is density over coverage. One neighbourhood where the same few hundred people visit the same eight pharmacies will produce a usable signal far sooner than a whole city spread thin. Resist the urge to seed the second area until the first one works.

## Three sources, in order

Shoppers come first, because they need no one's permission. Someone who walks into a store and looks at the shelf can tap once on the way out. This is the only source that works on day one, and it is also the weakest, which is why the engine treats a single shopper report as unconfirmed.

Store staff come second. A pharmacy confirming a short daily list is worth two shoppers per report in the engine, and it turns a store's own shelves from guesswork into fact. The way in is almost certainly WhatsApp rather than an app: most small pharmacies already use it all day, and replying to a daily message costs them nothing to learn.

Store systems come third. Once a pharmacy trusts the arrangement, a nightly export from its billing software removes the guessing entirely. This is also the point where the business becomes defensible, and it is not worth chasing before the first two work.

## What to do before writing more code

Talk to fifteen to twenty people who made a wasted trip for a medicine in the past month. The question that matters is not whether they would use the app; almost everyone says yes. Ask what they actually did before leaving the house, whether they called ahead, and what they did when the first store did not have it.

Then visit ten pharmacies in one neighbourhood. Ask whether they would send a short stock list on WhatsApp every morning for three months, and more importantly what would make them stop. A pharmacist's time is the scarcest input in this whole plan.

Then run a two-week pilot with five of those stores and a group of local shoppers. The existing seed data and status rules are the thing to test, not a new build.

Measure three numbers. How many reports arrive per store per day, because below roughly two the app has nothing to say. How often a "likely in stock" status was still correct when someone called or arrived, because that is the entire promise. And how many shoppers say they avoided a wasted trip, because that is the only outcome worth charging for later.

Only after the pilot should you decide whether the long-term signal comes from shoppers, from stores, or from both.

## Things that will go wrong

Pharmacies will worry that being listed as out of stock sends customers elsewhere. The honest answer is that it does, sometimes, and that the same listing sends customers to them when they have something the next shop does not. Giving stores control of their own shelves is what makes that trade acceptable.

Reports will be wrong, mostly by accident. Someone looks in the wrong place, or asks for a brand rather than the salt and is told no. The two-person rule and the dispute state absorb most of this.

A few people will try to game it, usually a store inflating its own availability. The cooldown makes this tedious rather than impossible. The real fix is that a verified store does not need to cheat, because its own reports already count double.

## What success looks like after two weeks

Enough reports that a shopper opening the app on a weekday afternoon sees at least one confirmed status within a kilometre, and at least one store asking when they can update their own list. Short of that, the answer is a smaller area rather than a bigger push.
