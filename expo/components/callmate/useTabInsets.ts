import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";

/** Padding a tab screen's scroll content needs: the iPhone's tab bar insets it by itself. */
export function useTabInsets() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  return {
    top: Platform.OS === "ios" ? 0 : insets.top,
    bottom: Platform.OS === "web" ? clearance : 0,
  };
}
