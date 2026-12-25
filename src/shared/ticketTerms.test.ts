import { ticketDisclosures } from "./ticketTerms";

describe("offer-specific disclosures", () => {
  it("keeps currency, units and fare differences intact", () => {
    const lines = [
      "First checked bag: USD 40 per direction",
      "Change fee: EUR 75 per ticket plus fare difference",
      "Non-refundable",
    ];
    expect(ticketDisclosures(lines)).toEqual(lines);
  });
  it("suppresses contradictory or incomplete rules independently", () => {
    expect(
      ticketDisclosures([
        "First checked bag included",
        "Checked baggage varies by segment",
        "Change fee USD 50",
        "Refund as travel credit only",
      ]),
    ).toEqual(["Refund as travel credit only"]);
    expect(
      ticketDisclosures(["First checked bag: $40", "Changes may be allowed", "Free cancellation for 24 hours"]),
    ).toEqual([]);
  });
});
