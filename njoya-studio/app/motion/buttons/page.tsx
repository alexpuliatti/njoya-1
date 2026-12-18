import type { Metadata } from "next";

import ButtonStudy from "./button-study";

export const metadata: Metadata = {
  title: "Character buttons",
  robots: { index: false, follow: false },
};

export default function ButtonStudyPage() {
  return <ButtonStudy />;
}
