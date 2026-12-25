"use client";

import { Copy } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { notify } from "@/shared/ui/toast";

export function CopyButton({ value, label, className }: { value: string; label: string; className?: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(value.trim());
      notify("Скопійовано");
    } catch {
      notify("Не вдалося скопіювати");
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className={cn("text-muted-foreground max-md:size-9", className)}
      aria-label={label}
      title={label}
      onClick={copy}
    >
      <Copy aria-hidden />
    </Button>
  );
}
