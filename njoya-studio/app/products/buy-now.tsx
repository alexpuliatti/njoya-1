"use client";

import type { CSSProperties } from "react";

import { Listbox, ListboxItem } from "@nextui-org/listbox";
import { ArrowUpRight, ChevronDown, Spade } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  checkoutFor,
  createCheckout,
  destinations,
  deviceRegion,
} from "./checkout.mjs";
import styles from "./deck.module.css";
import TermsDialog from "./terms-dialog";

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
    // Keep the expanded menu clear of the title and purchase controls.
    const media = window.matchMedia(
      "(min-height: 640px) and (min-width: 768px), (min-height: 700px)",
    );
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

const automaticShipping = process.env.NEXT_PUBLIC_AUTOMATIC_SHIPPING === "true";

type PreviewRates =
  (typeof import("../../docs/52-plus-2-shipping-rates.json"))["regions"];

function pounds(pence: number) {
  return `£${(pence / 100).toFixed(2).replace(/\.00$/, "")}`;
}

export default function BuyNow({
  ukPrices,
}: {
  ukPrices: { unitAmount: number; shippingAmount: number; total: number }[];
}) {
  const [region, setRegion] = useState("");
  const [open, setOpen] = useState(false);
  const [terms, setTerms] = useState<"keyboard" | "pointer" | null>(null);
  const [packs, setPacks] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [previewRates, setPreviewRates] = useState<PreviewRates>();
  const preview = previewRates?.[region as keyof PreviewRates]?.find(
    ({ minPacks, maxPacks }) => packs >= minPacks && packs <= maxPacks,
  );
  const attempt = useRef<string>();
  const pending = useRef<AbortController>();
  const destination = checkoutFor(region);
  const uk = region === "UK" ? ukPrices[packs - 1] : undefined;
  // The legacy UK Payment Link still has the pre-VAT amounts.
  const useCheckout = automaticShipping || region === "UK";

  useEffect(() => {
    // Detect only after hydration. Never replace a buyer's own selection.
    const suggested = deviceRegion();

    setRegion((current) => current || suggested);
  }, []);

  useEffect(() => {
    function cancel() {
      pending.current?.abort();
      pending.current = undefined;
    }

    window.addEventListener("pagehide", cancel);

    return () => {
      window.removeEventListener("pagehide", cancel);
      cancel();
    };
  }, []);

  function resetOrder() {
    attempt.current = undefined;
    setError(false);
  }

  async function goToCheckout() {
    if (!destination || pending.current) return;
    setOpen(false);
    setError(false);
    setBusy(true);
    const request = new AbortController();
    const timeout = window.setTimeout(() => request.abort(), 15000);

    pending.current = request;
    try {
      // Local previews use the same rate table without creating a live session.
      if (process.env.NODE_ENV === "development") {
        const { default: catalog } = await import(
          "../../docs/52-plus-2-shipping-rates.json"
        );

        setPreviewRates(catalog.regions);

        return;
      }

      // Reuse the same Stripe session if the response was lost on the way back.
      attempt.current ??= crypto.randomUUID();
      const url = await createCheckout(
        destination.name,
        packs,
        attempt.current,
        request.signal,
      );

      if (pending.current !== request) return;
      window.location.assign(url);
      resetOrder();
    } catch {
      if (pending.current === request) setError(true);
    } finally {
      window.clearTimeout(timeout);
      pending.current = undefined;
      setBusy(false);
    }
  }

  const caption = (
    <>
      Buy now <ArrowUpRight aria-hidden="true" size={16} strokeWidth={1.6} />
    </>
  );

  return (
    <fieldset className={styles.checkout} disabled={busy}>
      <ShippingPicker
        open={open}
        region={region}
        setOpen={setOpen}
        onChange={(name) => {
          if (region !== name) resetOrder();
          setRegion(name);
        }}
      />
      {useCheckout ? (
        <>
          <label className={styles.shipping}>
            <span>Quantity</span>
            <span>{packs}</span>
            <ChevronDown aria-hidden="true" size={16} strokeWidth={1.6} />
            {uk && (
              <small className={styles.priceNote}>
                {pounds(uk.unitAmount)} each incl. VAT
              </small>
            )}
            <select
              aria-label="Quantity of packs"
              value={packs}
              onChange={(event) => {
                resetOrder();
                setPacks(Number(event.target.value));
              }}
            >
              {Array.from({ length: 15 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <button
            aria-busy={busy}
            className={styles.buy}
            disabled={!destination || busy}
            type="button"
            onClick={goToCheckout}
            onMouseDown={(event) => {
              if (open && event.button === 0) event.preventDefault();
            }}
          >
            {busy ? (
              "Opening checkout…"
            ) : uk ? (
              <>
                <span>Buy now</span>
                <span className={styles.total}>{pounds(uk.total)}</span>
                <small className={styles.priceNote}>
                  Incl. {pounds(uk.shippingAmount)} delivery
                </small>
              </>
            ) : (
              caption
            )}
          </button>
          {process.env.NODE_ENV === "development" && preview && (
            <p className={styles.shippingNote} role="status">
              Local preview
              <br />
              Shipping {pounds(uk?.shippingAmount ?? preview.amountPence)}
              <br />
              Total {pounds(uk?.total ?? packs * 2000 + preview.amountPence)}
            </p>
          )}
          {error && (
            <p className={styles.shippingNote} role="alert">
              Couldn’t open checkout. Please try again.
            </p>
          )}
        </>
      ) : destination ? (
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
      {!useCheckout && (
        <p className={styles.shippingNote} id="pack-shipping-note">
          Buying more than one pack? At checkout, increase the quantity, then
          select the matching shipping method.
        </p>
      )}
      <button
        aria-haspopup="dialog"
        className={styles.termsButton}
        type="button"
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setOpen(false);
          setTerms(event.detail === 0 ? "keyboard" : "pointer");
        }}
        onMouseDown={(event) => {
          // As with Buy now, keep the target still until the click lands.
          if (open && event.button === 0) event.preventDefault();
        }}
      >
        Terms and Conditions
      </button>
      {terms && (
        <TermsDialog
          instant={terms === "keyboard"}
          onClose={() => setTerms(null)}
        />
      )}
    </fieldset>
  );
}
