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
  fetchStock,
  StockChanged,
  VerificationRequired,
} from "./checkout.mjs";
import CheckoutCheck from "./checkout-check";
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

type Stock = { available: number; soldOut: boolean };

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
  const [stock, setStock] = useState<Stock | null>(null);
  const [offline, setOffline] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const available = stock?.available ?? 0;
  const needsChoice = available > 0 && (packs > available || !packs);
  const canBuy = available > 0 && !needsChoice && !offline;
  const [checking, setChecking] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [previewRates, setPreviewRates] = useState<PreviewRates>();
  const preview = previewRates?.[region as keyof PreviewRates]?.find(
    ({ minPacks, maxPacks }) => packs >= minPacks && packs <= maxPacks,
  );
  const attempt = useRef<string>();
  const pending = useRef<AbortController>();
  const destination = checkoutFor(region);
  const showImportNotice = destination && destination.name !== "UK";
  const uk = region === "UK" && canBuy ? ukPrices[packs - 1] : undefined;

  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      setStock({ available: ukPrices.length, soldOut: false });

      return;
    }
    if (busy) return;

    let current: AbortController | undefined;

    async function update() {
      if (document.hidden || current) return;
      const request = new AbortController();

      current = request;
      const timeout = window.setTimeout(() => request.abort(), 8000);

      try {
        const next = await fetchStock(request.signal);

        if (current === request) {
          setStock(next);
          setOffline(false);
        }
      } catch {
        if (current === request) {
          setOffline(true);
          setChecking(undefined);
        }
      } finally {
        window.clearTimeout(timeout);
        current = undefined;
      }
    }
    void update();
    const timer = window.setInterval(update, 15_000);

    document.addEventListener("visibilitychange", update);
    window.addEventListener("pageshow", update);

    return () => {
      current?.abort();
      current = undefined;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("pageshow", update);
    };
  }, [busy, refresh, ukPrices.length]);

  useEffect(() => {
    if (stock && packs > stock.available) {
      // Never silently switch a customer's order to a smaller quantity.
      attempt.current = undefined;
      setChecking(undefined);
      setPacks(0);
      setPreviewRates(undefined);
    }
  }, [stock, packs]);

  useEffect(() => {
    // Detect only after hydration. Never replace a buyer's own selection.
    const suggested = deviceRegion();

    setRegion((current) => current || suggested);
  }, []);

  useEffect(() => {
    function cancel() {
      setChecking(undefined);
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
    setChecking(undefined);
    setError(false);
  }

  function goToCheckout() {
    if (offline) {
      setOffline(false);
      setStock(null);
      setRefresh((i) => i + 1);

      return;
    }
    if (!destination || !canBuy || pending.current) return;
    setOpen(false);
    setError(false);
    if (process.env.NODE_ENV !== "development") {
      attempt.current ??= crypto.randomUUID();
      if (packs > 1 || available === 1) {
        setChecking(attempt.current);

        return;
      }
    }
    void openCheckout();
  }

  async function openCheckout(token?: string) {
    setChecking(undefined);
    if (!destination || !canBuy || pending.current) return;
    setBusy(true);
    const request = new AbortController();
    const timeout = window.setTimeout(() => request.abort(), 22000);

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
      if (!attempt.current) throw new Error("Missing order ID");
      const url = await createCheckout(
        destination.name,
        packs,
        attempt.current,
        request.signal,
        token,
      );

      if (pending.current !== request) return;
      window.location.assign(url);
      resetOrder();
    } catch (reason) {
      if (pending.current !== request) return;
      if (reason instanceof VerificationRequired && !token) {
        setChecking(attempt.current);
      } else if (reason instanceof StockChanged) {
        resetOrder();
        setStock(reason.stock);
      } else {
        setError(true);
      }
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
      <label className={styles.shipping}>
        <span>Quantity</span>
        <span>{canBuy ? packs : needsChoice ? "Choose" : "–"}</span>
        {available > 0 && !offline && (
          <ChevronDown aria-hidden="true" size={16} strokeWidth={1.6} />
        )}
        {uk && (
          <small className={styles.priceNote}>
            {pounds(uk.unitAmount)} each incl. VAT
          </small>
        )}
        <select
          aria-label="Quantity of packs"
          disabled={!available || offline}
          value={canBuy ? packs : ""}
          onChange={(event) => {
            resetOrder();
            setPacks(Number(event.target.value));
          }}
        >
          {!canBuy && (
            <option disabled value="">
              Choose quantity
            </option>
          )}
          {ukPrices.slice(0, available).map((_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
      </label>
      <button
        aria-busy={busy}
        aria-describedby={showImportNotice ? "import-notice" : undefined}
        aria-live="polite"
        className={styles.buy}
        data-stock-notice={
          stock && (!available || needsChoice) ? true : undefined
        }
        disabled={busy || (!offline && (!destination || !canBuy))}
        type="button"
        onClick={goToCheckout}
        onMouseDown={(event) => {
          if (open && event.button === 0) event.preventDefault();
        }}
      >
        {busy ? (
          "Opening checkout…"
        ) : offline ? (
          "Retry stock check"
        ) : !stock ? (
          "Checking stock…"
        ) : stock.soldOut ? (
          "Sold out"
        ) : !available ? (
          "All packs reserved"
        ) : needsChoice ? (
          <>
            <span>Choose quantity</span>
            <small className={styles.priceNote}>
              {available} {available === 1 ? "pack" : "packs"} available
            </small>
          </>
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
      {error && canBuy && (
        <p className={styles.shippingNote} role="alert">
          Couldn’t open checkout. Please try again.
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
      {showImportNotice && (
        <p
          className={`${styles.shippingNote} ${styles.importNotice}`}
          id="import-notice"
        >
          For shipping outside the UK, import duties and VAT may apply on
          arrival. These are not included in our prices and are the buyer&apos;s
          responsibility.
        </p>
      )}
      {checking && canBuy && (
        <CheckoutCheck
          orderId={checking}
          onClose={() => setChecking(undefined)}
          onVerified={openCheckout}
        />
      )}
      {terms && (
        <TermsDialog
          instant={terms === "keyboard"}
          onClose={() => setTerms(null)}
        />
      )}
    </fieldset>
  );
}
