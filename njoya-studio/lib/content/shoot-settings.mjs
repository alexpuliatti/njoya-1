import { z } from "zod";

export const shootSettingSchema = z.enum([
  "studio",
  "colour-set-builds",
  "location",
]);

export const shootSettingLabels = {
  studio: "Studio",
  "colour-set-builds": "Colour & Set Builds",
  location: "Location",
};

export const shootCategories = ["commercials", "editorials"];
