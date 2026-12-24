"use client";

import { useEffect, useState } from "react";
import { Share, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/primitives";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "mentalisty_pwa_install_dismissed_v13";

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    nav.standalone === true
  );
}

function isIosSafariBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isWebKit = /WebKit/i.test(ua);
  const isCriOS = /CriOS|FxiOS|EdgiOS/i.test(ua);
  return isIos && isWebKit && !isCriOS;
}

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [iosHintVisible, setIosHintVisible] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    // Register LGPD-strict static-only Service Worker once
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      (window.location.protocol === "https:" ||
        window.location.hostname === "localhost")
    ) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Silent fallback if browser blocks SW (e.g. private browsing)
      });
    }

    if (isStandaloneMode()) {
      setDismissed(true);
      return;
    }

    let isDismissed = false;
    try {
      isDismissed = window.localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      isDismissed = false;
    }
    setDismissed(isDismissed);

    if (!isDismissed && isIosSafariBrowser()) {
      setIosHintVisible(true);
    }

    function onBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIosHintVisible(false);
    }

    function onAppInstalled() {
      setDeferredPrompt(null);
      setIosHintVisible(false);
      setDismissed(true);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (dismissed || (!deferredPrompt && !iosHintVisible)) return null;

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
    }
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage failure
    }
  }

  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-accent/65 px-3.5 py-2.5 text-xs text-foreground shadow-2xs">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          {iosHintVisible ? (
            <Share className="h-4 w-4" />
          ) : (
            <Smartphone className="h-4 w-4" />
          )}
        </span>
        {iosHintVisible ? (
          <span className="leading-snug">
            Instale o <strong>Mentalisty</strong> no iPhone: toque em{" "}
            <strong>Compartilhar</strong> e depois em{" "}
            <strong>Adicionar à Tela de Início</strong>.
          </span>
        ) : (
          <span className="leading-snug">
            Instale o <strong>Mentalisty</strong> no celular para abrir a
            Agenda, Evoluções e Pix com 1 toque.
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {deferredPrompt ? (
          <Button type="button" size="sm" onClick={() => void handleInstall()}>
            Instalar
          </Button>
        ) : null}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dispensar aviso de instalação"
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface hover:text-foreground cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
