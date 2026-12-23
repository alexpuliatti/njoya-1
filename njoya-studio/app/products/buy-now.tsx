"use client";

import type { CSSProperties } from "react";

import { Listbox, ListboxItem } from "@nextui-org/listbox";
import { ArrowUpRight, ChevronDown, Spade } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { checkoutFor, destinations, deviceRegion } from "./checkout.mjs";
import styles from "./deck.module.css";

function ShippingPicker({
  region,
  onChange,
  open,
  setOpen,
}: {
  region: string;
  onChange: (region: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const [hasRoom, setHasRoom] = useState(false);
  const [instant, setInstant] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);

  useEffect(() => {
    // Leave room for the shipping note below the expanded menu.
    const media = window.matchMedia("(min-height: 640px)");
    const sync = () => {
      setHasRoom(media.matches && CSS.supports("selector(:has(*))"));
      setOpen(false);
    };

    sync();
    media.addEventListener("change", sync);

    return () => media.removeEventListener("change", sync);
  }, [setOpen]);

  function focusMenu() {
    const option =
      menu.current?.querySelector<HTMLElement>('[aria-selected="true"]') ??
      menu.current?.querySelector<HTMLElement>('[role="option"]');

    option?.focus({ preventScroll: true });
  }

  useEffect(() => {
    // Keep the rows mounted for reversible transitions, but remove them
    // from keyboard and assistive navigation as soon as the menu closes.
    if (!menu.current) return;
    menu.current.inert = !open;
    if (open) focusMenu();
  }, [open, hasRoom]);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  const label = (
    <>
      {region && !open ? (
        <>
          <span>Ship to</span>
          <span>{region}</span>
        </>
      ) : (
        <span>Where to ship?</span>
      )}
      <ChevronDown aria-hidden="true" size={16} strokeWidth={1.6} />
    </>
  );

  if (!hasRoom) {
    return (
      <label className={styles.shipping}>
        {label}
        <select
          required
          aria-label="Shipping destination"
          value={region}
          onChange={(event) => onChange(event.target.value)}
        >
          <option disabled value="">
            Choose region
          </option>
          {destinations.map(({ name }) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <div
      className={styles.picker}
      data-instant={instant}
      data-open={open}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDownCapture={(event) => {
        setInstant(true);
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
      onPointerDownCapture={() => setInstant(false)}
    >
      <button
        ref={trigger}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={styles.shipping}
        type="button"
        onClick={(event) => {
          setInstant(event.detail === 0);
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (open) focusMenu();
            else setOpen(true);
          }
        }}
        onMouseDown={(event) => {
          // Keep the list focused until the click closes it, including in Safari.
          if (open) event.preventDefault();
        }}
      >
        {label}
      </button>
      <Listbox
        ref={menu}
        disableAnimation
        hideSelectedIcon
        shouldSelectOnPressUp
        aria-label="Shipping destination"
        className={styles.regions}
        selectedKeys={region ? [region] : []}
        selectionMode="single"
        onSelectionChange={(keys) => {
          // Re-selecting the current region confirms it, too.
          if (keys !== "all" && keys.size)
            onChange(String(Array.from(keys)[0]));
          close();
        }}
      >
        {destinations.map(({ name }, index) => (
          <ListboxItem key={name} textValue={name}>
            <span
              className={styles.region}
              style={{ "--order": index } as CSSProperties}
            >
              <span>{name}</span>
              {region === name && (
                <Spade aria-hidden="true" fill="currentColor" size={13} />
              )}
            </span>
          </ListboxItem>
        ))}
      </Listbox>
    </div>
  );
}

export default function BuyNow() {
  const [region, setRegion] = useState("");
  const [open, setOpen] = useState(false);
  const destination = checkoutFor(region);

  useEffect(() => {
    // Detect only after hydration. Never replace a buyer's own selection.
    const suggested = deviceRegion();

    setRegion((current) => current || suggested);
  }, []);

  const caption = (
    <>
      Buy now <ArrowUpRight aria-hidden="true" size={16} strokeWidth={1.6} />
    </>
  );

  return (
    <div className={styles.checkout}>
      <ShippingPicker
        open={open}
        region={region}
        setOpen={setOpen}
        onChange={setRegion}
      />
      {destination ? (
        <a
          aria-describedby="pack-shipping-note"
          aria-label={`Buy now, ship to ${destination.name}`}
          className={styles.buy}
          href={destination.href}
          onClick={() => setOpen(false)}
          onMouseDown={(event) => {
            // Blurring the picker on press would move the link before release.
            if (open && event.button === 0) event.preventDefault();
          }}
        >
          {caption}
        </a>
      ) : (
        <button
          disabled
          aria-describedby="pack-shipping-note"
          className={styles.buy}
          type="button"
        >
          {caption}
        </button>
      )}
      <p className={styles.shippingNote} id="pack-shipping-note">
        Buying more than one pack? At checkout, increase the quantity, then
        select the matching shipping method.
      </p>
    </div>
  );
}
