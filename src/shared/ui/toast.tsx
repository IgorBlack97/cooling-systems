"use client";

import { CircleCheck } from "lucide-react";
import { useSyncExternalStore } from "react";

const SHOWN_FOR = 3_000;

let current: { id: number; text: string } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: typeof current) {
  current = next;
  listeners.forEach((listener) => listener());
}

// A short confirmation. It outlives the page, so it can be sent just before leaving one.
export function notify(text: string) {
  clearTimeout(timer);
  set({ id: (current?.id ?? 0) + 1, text });
  timer = setTimeout(() => set(null), SHOWN_FOR);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function Toaster() {
  const toast = useSyncExternalStore(subscribe, () => current, () => null);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(9rem+env(safe-area-inset-bottom))] z-60 flex justify-center md:inset-x-auto md:right-6 md:bottom-6"
    >
      {toast && (
        <p
          key={toast.id}
          className="flex animate-in items-center gap-2 rounded-xl bg-foreground px-4 py-3 text-sm font-medium text-background shadow-lg fade-in-0 slide-in-from-bottom-2"
        >
          <CircleCheck aria-hidden className="size-4 shrink-0" />
          {toast.text}
        </p>
      )}
    </div>
  );
}
