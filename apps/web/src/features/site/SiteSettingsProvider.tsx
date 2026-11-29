"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DEFAULT_SITE_SETTINGS } from "@caffeinawa/types";
import type { SiteSettings } from "@caffeinawa/types";
import { getSiteSettings } from "./site.api";
const EVENT = "caffeinawa_site_changed";
const SiteContext = createContext<{
  settings: SiteSettings;
  publish: (value: SiteSettings) => void;
}>({
  settings: DEFAULT_SITE_SETTINGS as SiteSettings,
  publish: () => {},
});
export function SiteSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<SiteSettings>({
    ...DEFAULT_SITE_SETTINGS,
  });
  const pending = useRef<AbortController | null>(null),
    generation = useRef(0);
  const refresh = useCallback(() => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const version = ++generation.current;
    void getSiteSettings(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted && generation.current === version)
          setSettings(value);
      })
      .catch(() => {
        // Keep public content usable. Ordering has separate fail-closed controls.
      });
  }, []);
  useEffect(() => {
    void refresh();
    const storage = (event: StorageEvent) => {
      if (event.key === EVENT) void refresh();
    };
    window.addEventListener("storage", storage);
    window.addEventListener("focus", refresh);
    return () => {
      pending.current?.abort();
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);
  const publish = useCallback((value: SiteSettings) => {
    generation.current++;
    pending.current?.abort();
    setSettings(value);
    try {
      localStorage.setItem(EVENT, crypto.randomUUID());
    } catch {
      /* A notification failure must not fail a committed save. */
    }
  }, []);
  return (
    <SiteContext.Provider value={{ settings, publish }}>
      {children}
    </SiteContext.Provider>
  );
}
export const useSiteSettings = () => useContext(SiteContext);
