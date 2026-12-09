export const TRAVEL_WITH_MOO_URL = "https://travelwithmoo.com/";

export type TravelWithMooProperty = {
  name: string;
  description: string;
  links: { label: string; url: string }[];
};

export const TRAVEL_WITH_MOO_PROPERTIES: TravelWithMooProperty[] = [
  {
    name: "MooFlights browser extension",
    description: "Browser tools for flight search, fare comparison, and mileage workflows.",
    links: [
      {
        label: "Install for Chrome",
        url: "https://chromewebstore.google.com/detail/mooflights/egnidmmimlldnapcakhoabcggfjnpioi",
      },
      { label: "Public source", url: "https://github.com/michaelmwu/mooflights-extension" },
    ],
  },
  {
    name: "MooFlights.com",
    description: "The web home for MooFlights.",
    links: [{ label: "Visit site", url: "https://mooflights.com/" }],
  },
  {
    name: "Michael in Asia",
    description: "Michael Wu’s personal writing on travel and life in Asia.",
    links: [{ label: "Visit site", url: "https://michaelinasia.com/" }],
  },
  {
    name: "DEM Flyers",
    description: "Travel stories and practical notes from the DEM Flyers contributors.",
    links: [{ label: "Visit site", url: "https://www.demflyers.com/" }],
  },
  {
    name: "DEM Flyers Favorites",
    description: "Contributor-authored city guides to places they would visit again.",
    links: [{ label: "Visit site", url: "https://favorite-places.pages.dev/" }],
  },
  {
    name: "Asia Premium Fares",
    description: "Premium-cabin fare finds for travelers in Asia.",
    links: [{ label: "Visit site", url: "https://asiapremiumfares.com/" }],
  },
];
