import { useCallback, useEffect, useState } from "react";

type DeferredPrompt = Event & {
  prompt: () => void;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export default function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<DeferredPrompt | null>(
    null
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    try {
      return (
        (window.matchMedia &&
          window.matchMedia("(display-mode: standalone)").matches) ||
        // @ts-ignore - some browsers expose this for iOS
        (navigator as any).standalone === true
      );
    } catch (e) {
      return false;
    }
  });

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as DeferredPrompt);
    };

    const onAppInstalled = () => setIsInstalled(true);

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    // Detect display-mode changes (some browsers support it)
    const mql =
      window.matchMedia && window.matchMedia("(display-mode: standalone)");
    const handler = (e: MediaQueryListEvent) => setIsInstalled(e.matches);
    if (mql && mql.addEventListener) mql.addEventListener("change", handler);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      if (mql && mql.removeEventListener)
        mql.removeEventListener("change", handler);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) throw new Error("No install prompt available");
    try {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === "accepted") setIsInstalled(true);
      return choice;
    } catch (err) {
      setDeferredPrompt(null);
      throw err;
    }
  }, [deferredPrompt]);

  return {
    isInstalled,
    hasPrompt: !!deferredPrompt,
    promptInstall,
  };
}
