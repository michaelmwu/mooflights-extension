export const TRAVEL_WITH_MOO_URL = "https://travelwithmoo.com/";
export const MOOFLIGHTS_SITE_URL = "https://mooflights.com/";
export const MOOFLIGHTS_INSTALL_URL =
  "https://chromewebstore.google.com/detail/mooflights/egnidmmimlldnapcakhoabcggfjnpioi";
export const MOOFLIGHTS_SOURCE_URL = "https://github.com/michaelmwu/mooflights-extension";

export type TravelWithMooProperty = {
  name: string;
  description: string;
  url: string;
};

export const TRAVEL_WITH_MOO_PROPERTIES: TravelWithMooProperty[] = [
  {
    name: "Michael in Asia",
    description: "Michael Wu’s personal writing about life and travel in Asia.",
    url: "https://michaelinasia.com/",
  },
  {
    name: "DEM Flyers",
    description: "Travel stories, trip reports, and points and miles tips from the DEM Flyers team.",
    url: "https://www.demflyers.com/",
  },
  {
    name: "DEM Flyers Favorites",
    description: "City guides that collect favorite places to eat, drink, and explore.",
    url: "https://favorites.demflyers.com/",
  },
  {
    name: "Asia Premium Fares",
    description: "Deals on premium-cabin flights from Asia.",
    url: "https://asiapremiumfares.com/",
  },
];
