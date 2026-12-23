import { useCallback, useEffect, useRef, useState } from "react";

type FormProtectionConfig = {
  turnstileEnabled: boolean;
  turnstileSiteKey: string | null;
};

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
          theme?: "light" | "dark" | "auto";
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

let turnstileScriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (turnstileScriptPromise) return turnstileScriptPromise;
  turnstileScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-asa-turnstile]");
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Turnstile failed to load")));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.dataset.asaTurnstile = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Turnstile failed to load"));
    document.head.appendChild(script);
  });
  return turnstileScriptPromise;
}

export function useFormProtection(active = true) {
  const startedAtRef = useRef(Date.now());
  const widgetIdRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [honeypot, setHoneypot] = useState("");
  const [token, setToken] = useState("");
  const [siteKey, setSiteKey] = useState<string | null>(null);

  const resetProtection = useCallback(() => {
    startedAtRef.current = Date.now();
    setHoneypot("");
    setToken("");
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    resetProtection();
  }, [active, resetProtection]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/form-protection")
      .then((res) => res.json())
      .then((data: FormProtectionConfig) => {
        if (!cancelled && data?.turnstileEnabled && data.turnstileSiteKey) {
          setSiteKey(data.turnstileSiteKey);
        }
      })
      .catch(() => {
        // Other protections still apply when the config endpoint is unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!active || !siteKey || !containerRef.current) return;
    let cancelled = false;

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        if (widgetIdRef.current) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: "light",
          callback: (nextToken: string) => setToken(nextToken),
          "expired-callback": () => setToken(""),
          "error-callback": () => setToken(""),
        });
      })
      .catch(() => {
        setToken("");
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [active, siteKey]);

  const protectionPayload = useCallback(() => {
    return {
      asa_hp: honeypot,
      formStartedAt: startedAtRef.current,
      ...(token ? { turnstileToken: token } : {}),
    };
  }, [honeypot, token]);

  return {
    honeypot,
    setHoneypot,
    siteKey,
    token,
    containerRef,
    protectionPayload,
    resetProtection,
  };
}
