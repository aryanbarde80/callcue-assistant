import AsyncStorage from "@react-native-async-storage/async-storage";
import { colorScheme } from "nativewind";
import { useEffect, useSyncExternalStore } from "react";

import type { AlertSound } from "./reminders/types";

export type Appearance = "system" | "light" | "dark";

export interface Prefs {
  /** Whether the assistant says its replies aloud. */
  voiceReplies: boolean;
  /** How new reminders alert: a spoken line, a ringtone, or silently. */
  alertSound: AlertSound;
  appearance: Appearance;
  /** The person agreed to let CallMate look names up in their contacts. */
  contactsOn: boolean;
  /** New reminders keep nudging until answered. */
  repeatByDefault: boolean;
}

const KEY = "callmate.prefs.v1";
const DEFAULTS: Prefs = { voiceReplies: true, alertSound: "voice", appearance: "system", contactsOn: false, repeatByDefault: false };

let prefs: Prefs = DEFAULTS;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function loadPrefs(): Promise<void> {
  loading ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) prefs = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Prefs>) };
      if (prefs.appearance !== "system") colorScheme.set(prefs.appearance);
      listeners.forEach((l) => l());
    })
    .catch(() => {});
  return loading;
}

export function getPrefs(): Prefs {
  return prefs;
}

export async function setPrefs(patch: Partial<Prefs>): Promise<void> {
  await loadPrefs();
  prefs = { ...prefs, ...patch };
  if (patch.appearance) colorScheme.set(patch.appearance);
  listeners.forEach((l) => l());
  await AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => {});
}

export function usePrefs(): Prefs {
  useEffect(() => {
    loadPrefs();
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => prefs,
    () => prefs,
  );
}
