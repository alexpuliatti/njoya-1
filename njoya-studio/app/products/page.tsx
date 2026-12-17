import type { Metadata } from "next";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export const metadata: Metadata = { title: "Products" };

export default function ProductsPage() {
  return (
    <section className="grid min-h-[calc(100svh-212px)] place-content-center justify-items-center gap-6 px-6 py-16 text-center">
      <p className="eyebrow text-pretty">Coming soon</p>
      <h1 className="text-balance text-5xl font-medium md:text-7xl">
        Products
      </h1>
      <Link className="text-button" href="/work">
        Explore all work <ArrowUpRight aria-hidden="true" size={17} />
      </Link>
    </section>
  );
}
