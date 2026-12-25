"use client";

import { useSyncExternalStore } from "react";

const KEY = "cooling-crm.orders-address";
const DEFAULT = "/orders";

// Kept in memory too, for a browser that refuses the storage.
let remembered = DEFAULT;

// Each tab returns to the list as it was left there.
export function rememberListAddress(address: string) {
  remembered = address;
  try {
    window.sessionStorage.setItem(KEY, address);
  } catch {
    // The value in memory is enough until the page is reloaded.
  }
}

function read(): string {
  try {
    return window.sessionStorage.getItem(KEY) ?? remembered;
  } catch {
    return remembered;
  }
}

const subscribe = () => () => {};

export function useListAddress(): string {
  return useSyncExternalStore(subscribe, read, () => DEFAULT);
}
