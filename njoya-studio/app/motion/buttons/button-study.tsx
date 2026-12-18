"use client";

import type { Character } from "@/components/ui/character-button";

import { Pause, Play } from "lucide-react";
import { useState } from "react";

import styles from "./buttons.module.css";

import BackLink from "@/components/ui/back-link";
import CharacterButton from "@/components/ui/character-button";
import { useSearch } from "@/components/search-provider";

const modes = [
  ["colour", "Colour dots"],
  ["mono", "Mono dots"],
  ["original", "Original artwork"],
] as const;
const characters = ["builder", "explorer", "observer"] as const;

export default function ButtonStudy() {
  const [character, select] = useState<Character>("explorer");
  const [playing, setPlaying] = useState(true);
  const search = useSearch();

  return (
    <section className={styles.page}>
      <div className={styles.toolbar}>
        <BackLink href="/motion" label="Motion studies" />
        <span className="eyebrow">Study 04</span>
      </div>
      <div className={styles.title}>
        <h1>Character buttons</h1>
        <button
          aria-label={playing ? "Pause animations" : "Play animations"}
          className="work-round"
          onClick={() => setPlaying(!playing)}
        >
          {playing ? <Pause size={17} /> : <Play size={17} />}
        </button>
      </div>
      <div className={styles.stage}>
        {modes.map(([mode, label]) => (
          <div key={mode} className={styles.sample}>
            <span className="eyebrow">{label}</span>
            <CharacterButton
              loop
              aria-haspopup="dialog"
              aria-label={`Search with ${label.toLowerCase()}`}
              character={character}
              className={styles.large}
              mode={mode}
              playing={playing}
              onClick={(event) => search?.openSearch(event.detail === 0)}
            >
              Search
            </CharacterButton>
          </div>
        ))}
      </div>
      <div aria-label="Choose a character" className={styles.cast} role="group">
        {characters.map((name) => (
          <CharacterButton
            key={name}
            loop
            aria-pressed={name === character}
            character={name}
            playing={playing}
            onClick={() => select(name)}
          >
            {name[0].toUpperCase() + name.slice(1)}
          </CharacterButton>
        ))}
      </div>
    </section>
  );
}
