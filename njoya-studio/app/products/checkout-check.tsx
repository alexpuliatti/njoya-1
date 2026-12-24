"use client";

import { useEffect, useRef, useState } from "react";

import styles from "./deck.module.css";

import {
  StudioDialog,
  StudioDialogClose,
  StudioDialogPanel,
} from "@/components/ui/studio-dialog";

type Turnstile = {
  render: (
    target: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      cData: string;
      theme: "dark";
      size: "flexible";
      retry: "never";
      "response-field": false;
      callback: (token: string) => void;
      "error-callback": () => void;
      "expired-callback": () => void;
      "timeout-callback": () => void;
    },
  ) => string;
  remove: (id: string) => void;
};

// Load only when a buyer starts checkout. Never put the secret in the site.
const sitekey = "0x4AAAAAAG_eztBBnhm7BS9b";
let loading: Promise<Turnstile> | undefined;

function loadTurnstile() {
  const api = () => (window as Window & { turnstile?: Turnstile }).turnstile;

  const loaded = api();

  if (loaded) return Promise.resolve(loaded);
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      script.remove();
      reject(new Error("Verification unavailable"));
    };
    const timeout = window.setTimeout(fail, 12000);

    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => {
      window.clearTimeout(timeout);
      const turnstile = api();

      if (turnstile) resolve(turnstile);
      else fail();
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      fail();
    };
    document.head.appendChild(script);
  }).catch((error) => {
    loading = undefined;
    throw error;
  });

  return loading;
}

export default function CheckoutCheck({
  orderId,
  onVerified,
  onClose,
}: {
  orderId: string;
  onVerified: (token: string) => void;
  onClose: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const latest = useRef(onVerified);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    latest.current = onVerified;
  }, [onVerified]);

  useEffect(() => {
    let active = true;
    let remove: (() => void) | undefined;
    const fail = () => {
      if (!active) return;
      active = false;
      setFailed(true);
    };
    const timeout = window.setTimeout(fail, 120000);

    void loadTurnstile()
      .then((api) => {
        if (!active || !container.current) return;
        const widget = api.render(container.current, {
          sitekey,
          action: "checkout",
          cData: orderId,
          theme: "dark",
          size: "flexible",
          retry: "never",
          "response-field": false,
          callback: (token) => {
            if (!active) return;
            active = false;
            latest.current(token);
          },
          "error-callback": fail,
          "expired-callback": fail,
          "timeout-callback": fail,
        });

        remove = () => api.remove(widget);
      })
      .catch(fail);

    return () => {
      active = false;
      window.clearTimeout(timeout);
      remove?.();
    };
  }, [attempt, orderId]);

  return (
    <StudioDialog
      instant
      aria-labelledby="check-title"
      className={styles.checkDialog}
      onClose={onClose}
    >
      <StudioDialogPanel className={styles.checkPanel}>
        <header>
          <h2 id="check-title">Checkout verification</h2>
          <StudioDialogClose label="Cancel verification" />
        </header>
        <div ref={container} className={styles.challenge} hidden={failed} />
        {failed && (
          <p role="alert">
            Verification couldn’t finish. Check your connection or allow
            challenges.cloudflare.com.
            <button
              className={styles.termsButton}
              type="button"
              onClick={() => {
                setFailed(false);
                setAttempt((value) => value + 1);
              }}
            >
              Try again
            </button>
          </p>
        )}
      </StudioDialogPanel>
    </StudioDialog>
  );
}
