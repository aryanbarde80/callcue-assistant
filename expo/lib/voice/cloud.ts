import type { Command } from "./parse";

/** Whether Cloud AI can be used right now (signed in). */
export function useCloudReady(): boolean {
  return false;
}

export async function cloudInterpret(_text: string): Promise<Command | null> {
  return null;
}
