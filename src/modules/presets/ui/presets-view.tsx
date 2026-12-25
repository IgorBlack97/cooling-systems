"use client";

import { useState } from "react";
import { PART_KIND_LABELS, PART_KINDS } from "@/shared/lib/parts";
import { formatPlain } from "@/shared/money";
import { Button } from "@/shared/ui/button";
import { ACTIONS_CELL, RecordCell, RecordRow, RecordTable } from "@/shared/ui/record-table";
import type { Preset } from "../domain/preset";
import { DeletePresetDialog, PresetDialog } from "./preset-dialogs";

type OpenDialog = { type: "create" } | { type: "edit" | "delete"; preset: Preset };

const COLUMNS = [
  { key: "name", label: "Назва" },
  { key: "weight", label: "Вага, г", numeric: true },
  ...PART_KINDS.map((kind) => ({ key: kind, label: PART_KIND_LABELS[kind].many, numeric: true })),
  { key: "actions", label: "" },
];

export function PresetsView({ presets }: { presets: Preset[] }) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  return (
    <section className="flex flex-col gap-3 md:rounded-xl md:border md:bg-card md:p-6">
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
        <RecordTable columns={COLUMNS}>
          {presets.map((preset) => (
            <RecordRow key={preset.id} onOpen={() => setDialog({ type: "edit", preset })}>
              <RecordCell title className="max-md:col-span-6 md:min-w-48 md:whitespace-normal">
                {preset.name}
              </RecordCell>
              <RecordCell label="Вага, г" numeric>
                {formatPlain(preset.weightGrams)}
              </RecordCell>
              {PART_KINDS.map((kind) => (
                <RecordCell key={kind} label={PART_KIND_LABELS[kind].many} numeric>
                  {preset.counts[kind]}
                </RecordCell>
              ))}
              <RecordCell controls className={ACTIONS_CELL}>
                <Button variant="ghost" size="sm" onClick={() => setDialog({ type: "edit", preset })}>
                  Змінити
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setDialog({ type: "delete", preset })}>
                  Видалити
                </Button>
              </RecordCell>
            </RecordRow>
          ))}
        </RecordTable>
      )}
      {dialog?.type === "create" && <PresetDialog onClose={close} />}
      {dialog?.type === "edit" && <PresetDialog preset={dialog.preset} onClose={close} />}
      {dialog?.type === "delete" && <DeletePresetDialog preset={dialog.preset} onClose={close} />}
    </section>
  );
}
