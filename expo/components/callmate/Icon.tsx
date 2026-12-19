import { type AndroidSymbol, type SFSymbol, SymbolView } from "expo-symbols";
import type { ColorValue } from "react-native";

import { symbolProps } from "@/lib/symbols";

// Material names for the symbols the shared map does not know.
const android: Record<string, string> = {
  "flag.fill": "flag",
  "clock.arrow.circlepath": "history",
  "bell.slash": "notifications_off",
  "speaker.wave.2.fill": "volume_up",
  "moon.fill": "dark_mode",
  zzz: "snooze",
  "exclamationmark.circle": "error",
  "person.crop.circle": "account_circle",
  "paperplane.fill": "send",
  "arrow.up": "arrow_upward",
  repeat: "repeat",
  "phone.fill": "call",
  "mic.fill": "mic",
  waveform: "graphic_eq",
  "person.2.fill": "group",
  "calendar.badge.clock": "event_upcoming",
  "checkmark.circle.fill": "check_circle",
  "phone.down.fill": "call_end",
};

export function Icon({ name, size = 22, color }: { name: string; size?: number; color: ColorValue }) {
  const override = android[name] as AndroidSymbol | undefined;
  return <SymbolView {...symbolProps(name as SFSymbol, override ? { android: override } : {})} size={size} tintColor={color} />;
}
