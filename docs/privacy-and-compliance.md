# Privacy and compliance notes

These are engineering notes, not legal advice. Before ShelfCheck handles real users or real pharmacies, a lawyer who knows Indian pharmacy regulation and a practising pharmacist should review the flows described here.

## Searches are health information

Someone searching for an antiretroviral, an antipsychotic or an emergency contraceptive is revealing something about their health, or about a person they care for. That makes the search log one of the most sensitive things this app could ever hold, and the easiest to create by accident when adding analytics.

The current design keeps no record of who searched for what. The search endpoint reads from the catalogue and returns results; nothing is written. If product analytics become necessary, count searches per medicine in aggregate, with no identifier attached, and never join that count to a session, an IP or an account.

The one identifier the app does store is the reporter hash, and it is attached to stock reports rather than searches. Reporting that a shelf is empty says much less about a person than searching did.

## The reporter hash

Rate limiting needs to answer one question: has this person already reported this brand at this store in the last two hours? It does not need to know who they are.

So the app stores a SHA-256 of `REPORTER_SALT`, the client IP and the user agent, truncated to 32 hex characters, and never the IP itself. The salt is required; the code refuses to run without one rather than hashing predictably, because an unsalted hash of an IP is trivially reversible by brute force over the address space.

Rotating `REPORTER_SALT` invalidates every stored hash. That resets everyone's cooldown, which is harmless, and it caps how long any identifier stays linkable. Rotating on a schedule is a reasonable default.

The IP arrives from `x-forwarded-for`, which a client can spoof. That is acceptable precisely because the hash controls nothing but a soft cooldown. It must never be used for authorisation.

## India's Digital Personal Data Protection Act, 2023

The Act applies to personal data processed in India. Three consequences shape the current design.

Collect as little as possible, which is why there are no accounts, no stored searches and no raw IPs. Have a lawful basis and a clear notice for whatever remains, which for stock reports is the hash and the report itself. Be able to delete on request, which is simple while the only personal datum is a hash that expires in relevance with the report attached to it.

Adding accounts changes this materially. At that point you need a privacy notice, a consent flow, a retention policy and a deletion path, and the search history question comes back in a much sharper form.

## Prescription medicines

Schedules H, H1 and X of the Drugs and Cosmetics Rules cover medicines that may only be dispensed against a valid prescription, with Schedule H1 and X carrying additional record-keeping duties for the pharmacy.

ShelfCheck marks each generic with its schedule and shows a notice on prescription medicines, but the important control is what the app does not do: it does not sell, reserve, order, or put anything in a basket. It is a directory of what has been reported on shelves. That keeps it well clear of the rules governing online sale of medicines, which have been contested and revised more than once and should not be guessed at.

If a transaction of any kind is ever added, treat it as a new product with a new legal review, not a feature.

Two smaller rules follow from the same caution. The app never suggests a medicine, only reports availability of one the user named. And when it offers a different brand, it says that the composition matches and defers explicitly to the pharmacist, because equivalence on paper is not always equivalence in practice for a particular patient.

## Verifying pharmacies

The `Store` model carries a `licence` field and an `isVerified` flag. The flag should only ever be set by a human who has checked a state drug licence, never by a script and never by the store itself through a self-service form.

A verified store's staff reports carry double weight in the engine, so a careless verification process would quietly undermine every confirmed status in that neighbourhood.

## Listing a store without asking it

Showing a pharmacy's name, address and phone number is ordinary directory information. Attaching crowd claims about its stock is not quite the same thing, and a store that keeps appearing as "likely out of stock" has a reasonable grievance.

The defensible position is to make participation easy to decline, respond quickly when a store asks to be delisted or disputes a status, and give stores the ability to correct their own shelves, which is also the cheapest way to improve the data.
