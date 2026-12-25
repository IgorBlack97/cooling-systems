"use client";

import { useState } from "react";
import { PART_KIND_LABELS, PART_KINDS } from "@/shared/lib/parts";
import { formatPlain } from "@/shared/money";
import { Button } from "@/shared/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import type { Preset } from "../domain/preset";
import { DeletePresetDialog, PresetDialog } from "./preset-dialogs";

type OpenDialog = { type: "create" } | { type: "edit" | "delete"; preset: Preset };

export function PresetsView({ presets }: { presets: Preset[] }) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Шаблони замовлень</h2>
        <Button variant="outline" onClick={() => setDialog({ type: "create" })}>
          Додати шаблон
        </Button>
      </div>
      {presets.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Шаблонів ще немає. Шаблон заповнює в новому замовленні назву, вагу й запчастини.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Назва</TableHead>
              <TableHead className="text-right">Вага, г</TableHead>
              {PART_KINDS.map((kind) => (
                <TableHead key={kind} className="text-right">
                  {PART_KIND_LABELS[kind].many}
                </TableHead>
              ))}
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {presets.map((preset) => (
              <TableRow key={preset.id}>
                <TableCell>{preset.name}</TableCell>
                <TableCell className="text-right">{formatPlain(preset.weightGrams)}</TableCell>
                {PART_KINDS.map((kind) => (
                  <TableCell key={kind} className="text-right">
                    {preset.counts[kind]}
                  </TableCell>
                ))}
                <TableCell className="flex justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setDialog({ type: "edit", preset })}>
                    Змінити
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDialog({ type: "delete", preset })}>
                    Видалити
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {dialog?.type === "create" && <PresetDialog onClose={close} />}
      {dialog?.type === "edit" && <PresetDialog preset={dialog.preset} onClose={close} />}
      {dialog?.type === "delete" && <DeletePresetDialog preset={dialog.preset} onClose={close} />}
    </section>
  );
}
