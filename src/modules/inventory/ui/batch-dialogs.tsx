"use client";

import { type FormEvent, useState } from "react";
import { PART_KIND_LABELS, PART_KINDS, type PartKind } from "@/shared/lib/parts";
import type { ActionResult } from "@/shared/lib/validation";
import { formatPlain } from "@/shared/money";
import { Button } from "@/shared/ui/button";
import { DialogDescription } from "@/shared/ui/dialog";
import { FormAlert } from "@/shared/ui/form-alert";
import { DialogButtons, Modal, useSubmit } from "@/shared/ui/form-dialog";
import { TextField } from "@/shared/ui/form-field";
import { SelectField } from "@/shared/ui/select-field";
import { createBatch, deleteBatch, renameBatch, setBatchWrittenOff, setRemaining, updateBatch } from "../actions/batch-actions";
import { linkedPrices, type StockBatch } from "../domain/batch";

const KIND_ITEMS = PART_KINDS.map((kind) => ({ value: kind, label: PART_KIND_LABELS[kind].one }));

export function BatchDialog({
  batch,
  kind,
  onSaved,
  onClose,
}: {
  batch?: StockBatch;
  kind: PartKind;
  // The kind may be changed in the dialog.
  onSaved: (kind: PartKind) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState({
    kind: batch?.kind ?? kind,
    name: batch?.name ?? "",
    shop: batch?.shop ?? "",
    quantity: batch ? String(batch.quantity) : "",
    priceMode: batch?.priceMode ?? "total",
    priceAmount: batch ? formatPlain(batch.priceAmount, 2) : "",
  });
  const { errors, message, pending, fault, submit } = useSubmit(() => {
    onSaved(values.kind);
    onClose();
  }, "Партія збережена");
  const prices = linkedPrices(values.quantity, values.priceMode, values.priceAmount);

  function change(patch: Partial<typeof values>) {
    setValues((current) => ({ ...current, ...patch }));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    submit(() => (batch ? updateBatch(batch.id, values) : createBatch(values)));
  }

  return (
    <Modal title={batch ? "Змінити партію" : "Нова партія"} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-3">
        <FormAlert message={message} fault={fault} />
        <SelectField
          label="Вид"
          value={values.kind}
          items={KIND_ITEMS}
          onChange={(value) => change({ kind: value as PartKind })}
          error={errors.kind}
        />
        <TextField label="Назва*" value={values.name} onChange={(name) => change({ name })} error={errors.name} />
        <TextField label="Магазин" value={values.shop} onChange={(shop) => change({ shop })} error={errors.shop} />
        <TextField
          label="Кількість*"
          inputMode="numeric"
          value={values.quantity}
          onChange={(quantity) => change({ quantity })}
          error={errors.quantity}
        />
        <TextField
          label="Загальна ціна, грн"
          inputMode="decimal"
          value={prices.total}
          onChange={(priceAmount) => change({ priceMode: "total", priceAmount })}
          error={values.priceMode === "total" ? errors.priceAmount : undefined}
        />
        <TextField
          label="Ціна за штуку, грн"
          inputMode="decimal"
          value={prices.unit}
          onChange={(priceAmount) => change({ priceMode: "unit", priceAmount })}
          error={values.priceMode === "unit" ? errors.priceAmount : undefined}
        />
        <DialogButtons onClose={onClose} pending={pending} label="Зберегти" />
      </form>
    </Modal>
  );
}

// For a batch that orders took from: the rest of its data is frozen.
export function RenameBatchDialog({ batch, onClose }: { batch: StockBatch; onClose: () => void }) {
  const [name, setName] = useState(batch.name);
  const { errors, message, pending, fault, submit } = useSubmit(onClose, "Партія збережена");

  function save(event: FormEvent) {
    event.preventDefault();
    submit(() => renameBatch(batch.id, { name }));
  }

  return (
    <Modal title="Змінити партію" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-3">
        <DialogDescription>
          З партії вже взято {batch.taken} шт., тому тут можна змінити лише назву. Збережені замовлення покажуть стару.
        </DialogDescription>
        <FormAlert message={message} fault={fault} />
        <TextField label="Назва*" value={name} onChange={setName} error={errors.name} />
        <DialogButtons onClose={onClose} pending={pending} label="Зберегти" />
      </form>
    </Modal>
  );
}

export function RemainingDialog({ batch, onClose }: { batch: StockBatch; onClose: () => void }) {
  const [remaining, setValue] = useState(String(batch.remaining));
  const { errors, message, pending, fault, submit } = useSubmit(onClose, "Залишок збережений");

  function save(event: FormEvent) {
    event.preventDefault();
    submit(() => setRemaining(batch.id, { remaining }));
  }

  return (
    <Modal title={`Залишок: ${batch.name}`} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-3">
        <DialogDescription>
          Зараз {batch.remaining} із {batch.quantity} куплених
        </DialogDescription>
        <FormAlert message={message} fault={fault} />
        <TextField
          label="Новий залишок*"
          inputMode="numeric"
          value={remaining}
          onChange={setValue}
          error={errors.remaining}
        />
        <DialogButtons onClose={onClose} pending={pending} label="Зберегти" />
      </form>
    </Modal>
  );
}

// A question with one action.
function ConfirmDialog({
  title,
  description,
  label,
  done,
  action,
  onClose,
}: {
  title: string;
  description?: string;
  label: string;
  // The confirmation shown after a success.
  done: string;
  action: () => Promise<ActionResult>;
  onClose: () => void;
}) {
  const { message, pending, fault, submit } = useSubmit(onClose, done);

  function confirm(event: FormEvent) {
    event.preventDefault();
    submit(action);
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={confirm} className="flex flex-col gap-3">
        {description && <DialogDescription>{description}</DialogDescription>}
        <FormAlert message={message} fault={fault} />
        <DialogButtons onClose={onClose} pending={pending} label={label} />
      </form>
    </Modal>
  );
}

export function DeleteBatchDialog({ batch, onClose }: { batch: StockBatch; onClose: () => void }) {
  return (
    <ConfirmDialog
      title={`Видалити партію «${batch.name}»?`}
      label="Видалити"
      done="Партія видалена"
      action={() => deleteBatch(batch.id)}
      onClose={onClose}
    />
  );
}

export function WriteOffDialog({ batch, onClose }: { batch: StockBatch; onClose: () => void }) {
  return (
    <ConfirmDialog
      title={`Списати партію «${batch.name}»?`}
      description={`Залишок ${batch.remaining} шт. не враховуватиметься на складі, і нові замовлення не зможуть його взяти. Партію можна буде повернути.`}
      label="Списати"
      done="Партія списана"
      action={() => setBatchWrittenOff(batch.id, true)}
      onClose={onClose}
    />
  );
}

export function RestoreDialog({ batch, onClose }: { batch: StockBatch; onClose: () => void }) {
  return (
    <ConfirmDialog
      title={`Повернути партію «${batch.name}» на склад?`}
      description={`Залишок ${batch.remaining} шт. знову буде доступний для замовлень.`}
      label="Повернути"
      done="Партія повернута на склад"
      action={() => setBatchWrittenOff(batch.id, false)}
      onClose={onClose}
    />
  );
}

// Such a batch cannot be deleted, so it offers to correct the remaining units instead.
export function FrozenBatchDialog({
  batch,
  onCorrect,
  onClose,
}: {
  batch: StockBatch;
  onCorrect: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title={batch.name} onClose={onClose}>
      <DialogDescription>
        З партії вже взято {batch.taken} шт., тому видалити її не можна.
      </DialogDescription>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Зрозуміло
        </Button>
        <Button onClick={onCorrect}>Виправити залишок</Button>
      </div>
    </Modal>
  );
}
