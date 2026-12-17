import type { Metadata } from "next";

import Deck from "./deck";

import { getDeck } from "@/lib/content/repository";

export const metadata: Metadata = {
  title: "52+2 Playing Cards",
  description: "Explore five cards from 52+2 by Ibby Njoya and Julian Song.",
};

export default async function ProductsPage() {
  return <Deck deck={await getDeck()} />;
}
