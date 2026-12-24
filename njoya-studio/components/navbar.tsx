"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Instagram, Search } from "lucide-react";

import { useSearch } from "./search-provider";
import { StudioButton, StudioIconButton } from "./ui/studio-button";

import Image from "@/components/studio-image";
import { assetPath } from "@/lib/asset-path";

export function Navbar({ instagram }: { instagram: string }) {
  const pathname = usePathname();
  const search = useSearch();

  if (pathname.startsWith("/work/projects/")) return null;

  return (
    <header className="studio-header">
      <Link aria-label="Njoya Studios home" className="wordmark" href="/">
        <Image
          priority
          alt=""
          aria-hidden="true"
          className="wordmark-logo"
          height={1028}
          src={assetPath("/media/brand/logo-njoya-white.png")}
          width={3302}
        />
      </Link>
      <div className="header-actions">
        <StudioIconButton
          aria-haspopup="dialog"
          aria-keyshortcuts="Meta+k Control+k"
          className="header-search"
          label="Search work, people and credits"
          onClick={(event) => search?.openSearch(event.detail === 0)}
        >
          <Search size={20} strokeWidth={1.6} />
        </StudioIconButton>
        <StudioButton asChild className="studio-icon-button">
          <a
            aria-label="Njoya Studios on Instagram"
            href={instagram}
            rel="noreferrer"
            target="_blank"
          >
            <Instagram size={20} strokeWidth={1.5} />
          </a>
        </StudioButton>
      </div>
    </header>
  );
}
