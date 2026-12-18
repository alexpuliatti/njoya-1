"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";

const SearchModal = dynamic(() => import("./studio-search"));
const SearchContext = createContext<{
  result: { href: string; query: string } | null;
  openSearch: (instant?: boolean, query?: string) => void;
} | null>(null);

export const useSearch = () => useContext(SearchContext);

export default function SearchProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ href: string; query: string } | null>(
    null,
  );
  const [initialQuery, setInitialQuery] = useState("");
  const instantRef = useRef(false);
  const openSearch = useCallback((instant = false, query = "") => {
    // A return to search consumes the shortcut so closing it restores the category link.
    setResult(null);
    document
      .querySelectorAll<HTMLVideoElement>(
        ":is(.viewer, .project-dialog) video[controls]",
      )
      .forEach((film) => film.pause());
    setInitialQuery(query);
    instantRef.current = instant;
    setOpen(true);
  }, []);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname.startsWith("/work/projects/")) setResult(null);
  }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!document.querySelector(".viewer-zoom[open]")) openSearch(true);
      }
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [openSearch]);

  return (
    <SearchContext.Provider value={{ openSearch, result }}>
      {children}
      {open && (
        <SearchModal
          initialQuery={initialQuery}
          instant={instantRef.current}
          onClose={() => setOpen(false)}
          onOpen={(href, query) => {
            setResult({ href, query });
            setOpen(false);
          }}
          onSubmit={(query) => {
            setOpen(false);
            router.push(`/search?q=${encodeURIComponent(query)}`);
          }}
        />
      )}
    </SearchContext.Provider>
  );
}
