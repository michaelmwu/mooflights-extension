# Verify ticket disclosures at checkout

Coverage in the backend admin dashboard describes the first eligible manual Google Flights comparison on a booking page. Each visible, parseable seller offer on the current market counts once within that snapshot. Hidden country-worker tabs are excluded. Repeated visits can contribute again. The English parser classifies each category independently. An unresolved mention may be conditional, conflicting or unsupported wording. No recognized signal can also mean an unsupported language or markup.

## Matched checkout sample

Preselect 50–100 offers across airlines and OTAs, multiple storefronts and fare families. Include parser misses and cheaper and more expensive offers. Record each sampled offer before opening its seller. Follow that exact link promptly, stopping before personal data or payment. Confirm itinerary, cabin, fare brand, passenger mix, point of sale, currency and price. Mark a changed quote as repriced and an ambiguous match, login wall or unavailable checkout as unverifiable.

Keep one local CSV row per sample and category. Use a sequential local sample number. For a matched claim, compare the amount (including zero), currency, unit (per passenger, direction, segment or booking), and conditions (including refund method, fare difference and deadlines). Mark each applicable dimension yes or no, and inapplicable dimensions na. An extra condition that changes the claim is a mismatch. A missing checkout disclosure is unverifiable. The dashboard's agency service charge is a separate product and is outside this audit.

Generate a blank local worksheet and summarize it with:

```sh
node scripts/report-fee-audit.mjs --template > /tmp/fee-audit.csv
node scripts/report-fee-audit.mjs /tmp/fee-audit.csv
```

Use airline or ota for sellerType, bag/change/cancel for category, amount/rule/none for prediction, and matched/repriced/unverifiable for status. For repriced or unverifiable samples and absent predictions, mark all dimensions na. Accuracy uses only verified claims and is undefined at zero. Report sampled, verified, repriced, unverifiable and unpredicted counts alongside it. Do not commit checkout links, page contents, booking references or passenger details.
