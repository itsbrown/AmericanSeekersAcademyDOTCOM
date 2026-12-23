import { useCallback, useEffect, useRef, useState } from "react";

type FormProtectionConfig = {
  turnstileEnabled: boolean;
  turnstileSiteKey: string | null;
};

export type ProtectionPayload = {
  asa_hp: string;
  formStartedAt: number;
  turnstileToken?: string;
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

const TURNSTILE_WAIT_MS = 15000;
const TURNSTILE_MISSING_MESSAGE = "Please complete the verification and try again.";

export function useFormProtection(active = true) {
  const startedAtRef = useRef(Date.now());
  const widgetIdRef = useRef<string | null>(null);
  const tokenRef = useRef("");
  const waitersRef = useRef<Array<(token: string) => void>>([]);
  const [honeypot, setHoneypot] = useState("");
  const [token, setToken] = useState("");
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);
  const [containerNode, setContainerNode] = useState<HTMLDivElement | null>(null);
  const [widgetError, setWidgetError] = useState("");

  const setTokenValue = useCallback((nextToken: string) => {
    tokenRef.current = nextToken;
    setToken(nextToken);
    if (nextToken) {
      const waiters = waitersRef.current;
      waitersRef.current = [];
      waiters.forEach((resolve) => resolve(nextToken));
    }
  }, []);

  const setContainerRef = useCallback((node: HTMLDivElement | null) => {
    setContainerNode(node);
  }, []);

  const resetProtection = useCallback(() => {
    startedAtRef.current = Date.now();
    setHoneypot("");
    setTokenValue("");
    setWidgetError("");
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [setTokenValue]);

  useEffect(() => {
    if (!active) return;
    resetProtection();
  }, [active, resetProtection]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/form-protection")
      .then((res) => res.json())
      .then((data: FormProtectionConfig) => {
        if (cancelled) return;
        if (data?.turnstileEnabled && data.turnstileSiteKey) {
          setTurnstileEnabled(true);
          setSiteKey(data.turnstileSiteKey);
        } else {
          setTurnstileEnabled(false);
          setSiteKey(null);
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
    if (!active || !siteKey || !containerNode) return;
    let cancelled = false;

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerNode || !window.turnstile) return;
        if (widgetIdRef.current) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
        widgetIdRef.current = window.turnstile.render(containerNode, {
          sitekey: siteKey,
          theme: "light",
          callback: (nextToken: string) => {
            setWidgetError("");
            setTokenValue(nextToken);
          },
          "expired-callback": () => setTokenValue(""),
          "error-callback": () => {
            setTokenValue("");
            setWidgetError(TURNSTILE_MISSING_MESSAGE);
          },
        });
      })
      .catch(() => {
        setTokenValue("");
        setWidgetError(TURNSTILE_MISSING_MESSAGE);
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [active, siteKey, containerNode, setTokenValue]);

  const protectionPayload = useCallback((): ProtectionPayload => {
    return {
      asa_hp: honeypot,
      formStartedAt: startedAtRef.current,
      ...(token ? { turnstileToken: token } : {}),
    };
  }, [honeypot, token]);

  const ensureProtectionReady = useCallback(async (): Promise<
    { ok: true; payload: ProtectionPayload } | { ok: false; message: string }
  > => {
    const basePayload: ProtectionPayload = {
      asa_hp: honeypot,
      formStartedAt: startedAtRef.current,
    };

    if (!turnstileEnabled) {
      return { ok: true, payload: basePayload };
    }

    if (tokenRef.current) {
      return { ok: true, payload: { ...basePayload, turnstileToken: tokenRef.current } };
    }

    const waited = await new Promise<string>((resolve) => {
      const timer = window.setTimeout(() => {
        waitersRef.current = waitersRef.current.filter((waiter) => waiter !== onToken);
        resolve("");
      }, TURNSTILE_WAIT_MS);
      function onToken(nextToken: string) {
        window.clearTimeout(timer);
        resolve(nextToken);
      }
      waitersRef.current.push(onToken);
    });

    if (!waited) {
      return { ok: false, message: widgetError || TURNSTILE_MISSING_MESSAGE };
    }
    return { ok: true, payload: { ...basePayload, turnstileToken: waited } };
  }, [honeypot, turnstileEnabled, widgetError]);

  return {
    honeypot,
    setHoneypot,
    siteKey,
    token,
    turnstileEnabled,
    setContainerRef,
    protectionPayload,
    ensureProtectionReady,
    resetProtection,
  };
}
