"use client";

import { useSyncExternalStore } from "react";

const KEY = "cooling-crm.hidden-columns";

// Anything unexpected in the storage means "show every column".
export function parseHidden(stored: string | null, known: string[]): string[] {
  try {
    const value: unknown = JSON.parse(stored ?? "[]");
    return Array.isArray(value) ? known.filter((key) => value.includes(key)) : [];
  } catch {
    return [];
  }
}

// Kept in memory too, so the choice works for this visit when the storage does not.
let remembered: string | null = null;
const listeners = new Set<() => void>();

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY) ?? remembered;
  } catch {
    return remembered;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useHiddenColumns(known: string[]) {
  const stored = useSyncExternalStore(subscribe, read, () => null);

  function setHidden(keys: string[]) {
    remembered = JSON.stringify(keys);
    try {
      window.localStorage.setItem(KEY, remembered);
    } catch {
      // Private mode or a full storage: the choice just is not remembered.
    }
    listeners.forEach((listener) => listener());
  }

  return { hidden: parseHidden(stored, known), setHidden };
}
