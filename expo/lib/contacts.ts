import { requireOptionalNativeModule } from "expo";
import type * as ContactsModule from "expo-contacts/legacy";
import { Platform } from "react-native";

import { getPrefs } from "./prefs";
import type { ContactMatch } from "./voice/assistant";

// The phone's address book. Never read until the person connects it in Settings and allows it.
const Contacts: typeof ContactsModule | null =
  Platform.OS !== "web" && requireOptionalNativeModule("ExpoContacts") ? require("expo-contacts/legacy") : null;

export const contactsAvailable = !!Contacts;

let cache: ContactMatch[] | null = null;

export async function contactsAllowed(): Promise<boolean> {
  if (!Contacts) return false;
  try {
    return (await Contacts.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Shows the system prompt. Returns whether the person allowed it, and whether they can still be asked. */
export async function askForContacts(): Promise<{ granted: boolean; canAskAgain: boolean }> {
  if (!Contacts) return { granted: false, canAskAgain: false };
  try {
    const p = await Contacts.requestPermissionsAsync();
    cache = null;
    return { granted: p.granted, canAskAgain: p.canAskAgain };
  } catch {
    return { granted: false, canAskAgain: false };
  }
}

export function forgetContacts() {
  cache = null;
}

/** Every phone number in the address book, one entry per number. Empty until contacts are connected and allowed. */
export async function allContacts(): Promise<ContactMatch[]> {
  if (!Contacts || !getPrefs().contactsOn || !(await contactsAllowed())) return [];
  if (cache) return cache;
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] });
  const out: ContactMatch[] = [];
  for (const c of data) {
    const name = c.name?.trim();
    if (!name) continue;
    const seen = new Set<string>();
    for (const p of c.phoneNumbers ?? []) {
      const phone = p.number?.trim();
      const key = phone?.replace(/[^\d+]/g, "");
      if (!phone || !key || seen.has(key)) continue;
      seen.add(key);
      out.push({ name, phone, label: p.label ?? undefined });
    }
  }
  cache = out.sort((a, b) => a.name.localeCompare(b.name));
  return cache;
}

/** People whose name, or one word of it, is what was said: "Rahul" finds "Rahul Verma". An exact full name wins. */
export async function findContacts(spoken: string): Promise<ContactMatch[]> {
  const q = spoken.trim().toLowerCase();
  if (!q) return [];
  const all = await allContacts();
  const exact = all.filter((c) => c.name.toLowerCase() === q);
  if (exact.length) return exact;
  return all.filter((c) => {
    const name = c.name.toLowerCase();
    return name.startsWith(`${q} `) || name.split(/\s+/).includes(q);
  });
}
