"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";

// The part of the Navigation API used here; TypeScript does not describe it yet.
type NavigateEvent = Event & { navigationType: string; destination: { key: string } };
type Navigation = EventTarget & { traverseTo: (key: string) => { finished: Promise<unknown> } };

const getNavigation = () => (window as unknown as { navigation?: Navigation }).navigation;

type Leave = { href: string } | { historyKey: string };

// Asks before typed input is lost. Navigation started by the code, as after saving, is not stopped.
export function UnsavedGuard({ dirty }: { dirty: boolean }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState<Leave | null>(null);

  useEffect(() => {
    // Once the owner has agreed to leave, nothing stops the way out.
    if (!dirty || leaving) return;

    // Closing or reloading the tab: the browser shows its own question.
    function onUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || link.origin !== window.location.origin) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving({ href: link.pathname + link.search });
    }

    // The Back button, in browsers that let a page stop it.
    function onNavigate(event: Event) {
      const { navigationType, destination } = event as NavigateEvent;
      if (navigationType !== "traverse" || !event.cancelable) return;
      event.preventDefault();
      setLeaving({ historyKey: destination.key });
    }

    const navigation = getNavigation();
    window.addEventListener("beforeunload", onUnload);
    // Before React and the router see the click.
    document.addEventListener("click", onClick, true);
    navigation?.addEventListener("navigate", onNavigate);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
      navigation?.removeEventListener("navigate", onNavigate);
    };
  }, [dirty, leaving]);

  if (!leaving) return null;

  function leave(target: Leave) {
    if ("href" in target) router.push(target.href);
    else getNavigation()?.traverseTo(target.historyKey);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && setLeaving(null)}>
      <DialogContent>
        <DialogTitle>Вийти без збереження?</DialogTitle>
        <DialogDescription>Введені зміни зникнуть.</DialogDescription>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setLeaving(null)}>
            Залишитися
          </Button>
          <Button type="button" onClick={() => leave(leaving)}>
            Вийти
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
