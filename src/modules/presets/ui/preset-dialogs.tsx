"use client";

import { type FormEvent, useState } from "react";
import { PART_KIND_LABELS, PART_KINDS } from "@/shared/lib/parts";
import { formatPlain } from "@/shared/money";
import { DialogDescription } from "@/shared/ui/dialog";
import { FormAlert } from "@/shared/ui/form-alert";
import { DialogButtons, Modal, Panel, useSubmit } from "@/shared/ui/form-dialog";
import { TextField } from "@/shared/ui/form-field";
import { SheetFooter } from "@/shared/ui/sheet";
import { createPreset, deletePreset, updatePreset } from "../actions/preset-actions";
import type { Preset, PresetInput } from "../domain/preset";

export function PresetDialog({ preset, onClose }: { preset?: Preset; onClose: () => void }) {
  const count = (kind: keyof PresetInput["counts"]) => String(preset?.counts[kind] ?? 0);
  const [values, setValues] = useState<PresetInput>({
    name: preset?.name ?? "",
    weightGrams: preset ? formatPlain(preset.weightGrams) : "",
    counts: {
      cooler: count("cooler"),
      control_board: count("control_board"),
      power_supply: count("power_supply"),
      plug: count("plug"),
      extension_cord: count("extension_cord"),
    },
  });
  const { form, errors, message, pending, fault, submit } = useSubmit(onClose, "Шаблон збережений");

  function change(patch: Partial<PresetInput>) {
    setValues((current) => ({ ...current, ...patch }));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    submit(() => (preset ? updatePreset(preset.id, values) : createPreset(values)));
  }

  return (
    <Panel title={preset ? "Змінити шаблон" : "Новий шаблон"} onClose={onClose}>
      <form ref={form} onSubmit={save} className="flex grow flex-col gap-3">
        <DialogDescription>Вага й кількість — на один комплект.</DialogDescription>
        <FormAlert message={message} fault={fault} />
        <TextField label="Назва*" value={values.name} onChange={(name) => change({ name })} error={errors.name} />
        <TextField
          label="Вага, г*"
          inputMode="decimal"
          value={values.weightGrams}
          onChange={(weightGrams) => change({ weightGrams })}
          error={errors.weightGrams}
        />
        {PART_KINDS.map((kind) => (
          <TextField
            key={kind}
            label={PART_KIND_LABELS[kind].many}
            inputMode="numeric"
            value={values.counts[kind]}
            onChange={(value) => change({ counts: { ...values.counts, [kind]: value } })}
            error={errors[`counts.${kind}`]}
          />
        ))}
        <SheetFooter>
          <DialogButtons onClose={onClose} pending={pending} label="Зберегти" />
        </SheetFooter>
      </form>
    </Panel>
  );
}

export function DeletePresetDialog({ preset, onClose }: { preset: Preset; onClose: () => void }) {
  const { message, pending, fault, submit } = useSubmit(onClose, "Шаблон видалений");

  function remove(event: FormEvent) {
    event.preventDefault();
    submit(() => deletePreset(preset.id));
  }

  return (
    <Modal title={`Видалити шаблон «${preset.name}»?`} onClose={onClose}>
      <form onSubmit={remove} className="flex flex-col gap-3">
        <DialogDescription>Створені за ним замовлення не зміняться.</DialogDescription>
        <FormAlert message={message} fault={fault} />
        <DialogButtons onClose={onClose} pending={pending} label="Видалити" />
      </form>
    </Modal>
  );
}
