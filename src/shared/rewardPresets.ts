import { ANA_PREMIUM_FEE, DEFAULT_REWARDS, type RewardRule } from "./cardRewards";

type Preset = {
  name: string;
  program: string;
  shortUnit: string;
  rate: number;
  feePercent?: number;
  foreignRate?: number;
  directOnly?: boolean;
  terms: string;
  url: string;
};
const us: Preset[] = [
  {
    name: "Amex Platinum",
    program: "Membership Rewards",
    shortUnit: "MR",
    rate: 5,
    directOnly: true,
    terms: "Book directly with airlines, up to $500,000 in eligible airfare per calendar year.",
    url: "https://www.americanexpress.com/us/credit-cards/card/platinum/",
  },
  {
    name: "Chase Sapphire Reserve",
    program: "Ultimate Rewards",
    shortUnit: "UR",
    rate: 4,
    directOnly: true,
    terms: "Flights booked directly. Purchases covered by the annual travel credit are excluded.",
    url: "https://creditcards.chase.com/rewards-credit-cards/sapphire/reserve",
  },
  {
    name: "Chase Ink Business Preferred",
    program: "Ultimate Rewards",
    shortUnit: "UR",
    rate: 3,
    directOnly: false,
    terms: "Eligible travel, within $150,000 of combined bonus spending per account anniversary year.",
    url: "https://creditcards.chase.com/business-credit-cards/ink/business-preferred",
  },
  {
    name: "Citi Strata Premier",
    program: "ThankYou",
    shortUnit: "TYP",
    rate: 3,
    directOnly: false,
    terms: "Air travel only. An agency charge may not qualify. Check who processes the payment.",
    url: "https://www.citi.com/credit-cards/citi-strata-premier-credit-card",
  },
];

type Market = {
  name: string;
  cents: number;
  spend: number;
  unit: RewardRule["unit"];
  cards: Preset[];
  bonus?: { airline: string; rate: number };
};

export const markets: Record<string, Market> = {
  USD: { name: "United States", cents: 1.5, spend: 1, unit: "points", cards: us },
  JPY: {
    name: "Japan",
    cents: 200,
    spend: 100,
    unit: "miles",
    bonus: { airline: "ANA", rate: 4.5 },
    cards: [
      {
        name: "ANA Amex Premium",
        feePercent: ANA_PREMIUM_FEE,
        program: "ANA Mileage Club",
        shortUnit: "ANA miles",
        rate: 1,
        terms: "Assumes transfer to miles. Eligible ANA ticket purchases earn 4.5 miles per ¥100.",
        url: "https://www.americanexpress.com/ja-jp/benefits/ana-cards/",
      },
    ],
  },
  AUD: {
    name: "Australia",
    cents: 1.5,
    spend: 1,
    unit: "points",
    bonus: { airline: "Qantas", rate: 2.25 },
    cards: [
      {
        name: "Amex Qantas Ultimate",
        program: "Qantas",
        shortUnit: "Qantas pts",
        rate: 1.25,
        terms: "Eligible Qantas purchases earn an extra point. Adjust the base after 100,000 points per calendar year.",
        url: "https://www.americanexpress.com/en-au/credit-cards/qantas-ultimate-card/",
      },
    ],
  },
  SGD: {
    name: "Singapore",
    cents: 1.5,
    spend: 1,
    unit: "miles",
    cards: [
      {
        name: "DBS Altitude",
        program: "DBS Points",
        shortUnit: "miles",
        rate: 1.3,
        foreignRate: 2.2,
        terms: "Up to 1.3 miles locally or 2.2 on eligible overseas foreign currency spend. Rounding may vary.",
        url: "https://www.dbs.com.sg/altitude",
      },
    ],
  },
  HKD: {
    name: "Hong Kong",
    cents: 10,
    spend: 6,
    unit: "miles",
    cards: [
      {
        name: "SC Cathay Mastercard",
        program: "Asia Miles",
        shortUnit: "Asia Miles",
        rate: 1,
        terms: "Standard HKD spend only. Check your tier for overseas and special categories.",
        url: "https://www.sc.com/hk/credit-cards/cathay/",
      },
    ],
  },
  CAD: {
    name: "Canada",
    cents: 1.5,
    spend: 1,
    unit: "points",
    bonus: { airline: "Air Canada", rate: 3 },
    cards: [
      {
        name: "Amex Aeroplan Reserve",
        program: "Aeroplan",
        shortUnit: "Aeroplan pts",
        rate: 1.25,
        terms: "3 points per dollar on eligible Air Canada purchases.",
        url: "https://www.americanexpress.com/en-ca/membership-benefits/aeroplan-reserve-card/",
      },
    ],
  },
  GBP: {
    name: "United Kingdom",
    cents: 1,
    spend: 1,
    unit: "miles",
    cards: [
      {
        name: "BA Amex Premium Plus",
        program: "Avios",
        shortUnit: "Avios",
        rate: 1.25,
        terms: "Eligible purchases from 7 October 2026.",
        url: "https://www.americanexpress.com/en-gb/credit-cards/ba-premium-plus-credit-card/",
      },
    ],
  },
};

export function presetRule(currency: string, card: Preset, rate = card.rate): RewardRule {
  const { unit, cents, spend } = markets[currency];
  return {
    unit,
    cents,
    spend,
    currency,
    valueCurrency: currency,
    label: card.name,
    rate,
    foreignRate: card.foreignRate,
    feePercent: card.feePercent,
  };
}

export function examples(currency: string) {
  if (currency === "USD") return { ...DEFAULT_REWARDS, enabled: true };
  const { cards, bonus } = markets[currency];
  const direct = presetRule(currency, cards[0]);
  return {
    enabled: true,
    direct,
    agency: { ...direct },
    overrides: bonus
      ? [{ id: crypto.randomUUID(), airline: bonus.airline, rule: { ...direct, rate: bonus.rate } }]
      : [],
  };
}
