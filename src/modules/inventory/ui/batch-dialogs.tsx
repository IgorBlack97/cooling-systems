"use client";

import { type FormEvent, useState } from "react";
import { PART_KIND_LABELS, PART_KINDS, type PartKind } from "@/shared/lib/parts";
import type { ActionResult } from "@/shared/lib/validation";
import { formatPlain } from "@/shared/money";
import { Button } from "@/shared/ui/button";
import { DialogDescription } from "@/shared/ui/dialog";
import { FormAlert } from "@/shared/ui/form-alert";
import { DialogButtons, Modal, Panel, useSubmit } from "@/shared/ui/form-dialog";
import { TextField } from "@/shared/ui/form-field";
import { SelectField } from "@/shared/ui/select-field";
import { SheetFooter } from "@/shared/ui/sheet";
import { createBatch, deleteBatch, receiveBatch, setBatchWrittenOff, updateBatch } from "../actions/batch-actions";
import { linkedPrices, type StockBatch } from "../domain/batch";
import { BatchHistory } from "./batch-history";
import { TrackingFields } from "./tracking-fields";

const KIND_ITEMS = PART_KINDS.map((kind) => ({ value: kind, label: PART_KIND_LABELS[kind].one }));
const STATE_ITEMS = [
  { value: "ordered", label: "Замовлена, в дорозі" },
  { value: "received", label: "Отримана, на складі" },
];

// One dialog for every batch: what its state does not let change is locked.
export function BatchDialog({
  batch,
  kind,
  onSaved,
  onRestore,
  onClose,
}: {
  batch?: StockBatch;
  kind: PartKind;
  // The kind may be changed in the dialog.
  onSaved: (kind: PartKind) => void;
  onRestore?: () => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState({
    kind: batch?.kind ?? kind,
    name: batch?.name ?? "",
    shop: batch?.shop ?? "",
    quantity: batch ? String(batch.quantity) : "",
    remaining: batch ? String(batch.remaining) : "",
    priceMode: batch?.priceMode ?? "total",
    priceAmount: batch ? formatPlain(batch.priceAmount, 2) : "",
    // A purchase is usually written down before it arrives.
    received: Boolean(batch?.receivedAt),
    trackingNumbers: batch?.trackingNumbers.length ? batch.trackingNumbers : [""],
  });
  const { form: formRef, errors, message, pending, fault, submit } = useSubmit(() => {
    onSaved(values.kind);
    onClose();
  }, "Партія збережена");
  const prices = linkedPrices(values.quantity, values.priceMode, values.priceAmount);
  const writtenOff = Boolean(batch?.writtenOffAt);
  const taken = batch?.taken ?? 0;
  const locked = writtenOff || taken > 0;

  function change(patch: Partial<typeof values>) {
    setValues((current) => ({ ...current, ...patch }));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!batch) return submit(() => createBatch(values));
    // The stock is sent only when it was edited: an order may take units while the dialog is open.
    const sameStock = values.quantity === String(batch.quantity) && values.remaining === String(batch.remaining);
    submit(() => updateBatch(batch.id, { ...values, remaining: sameStock ? undefined : values.remaining }));
  }

  const form = (
    <form ref={formRef} onSubmit={save} className="flex grow flex-col gap-3">
      {locked && (
        <DialogDescription>
          {writtenOff
            ? "Партія списана. Щоб змінити її, поверніть її."
            : `З партії вже взято ${taken} шт., тому змінити можна лише назву, залишок і трек-номери. У збережених замовленнях назва лишиться старою.`}
        </DialogDescription>
      )}
      <FormAlert message={message} fault={fault} />
      <SelectField
        label="Вид"
        value={values.kind}
        items={KIND_ITEMS}
        onChange={(value) => change({ kind: value as PartKind })}
        error={errors.kind}
        disabled={locked}
      />
      <SelectField
        label="Стан"
        value={values.received ? "received" : "ordered"}
        items={STATE_ITEMS}
        onChange={(value) => change({ received: value === "received" })}
        disabled={locked}
      />
      <TextField
        label="Назва*"
        value={values.name}
        onChange={(name) => change({ name })}
        error={errors.name}
        disabled={writtenOff}
      />
      <TextField
        label="Магазин"
        value={values.shop}
        onChange={(shop) => change({ shop })}
        error={errors.shop}
        disabled={locked}
      />
      <TrackingFields
        numbers={values.trackingNumbers}
        onChange={(trackingNumbers) => change({ trackingNumbers })}
        errors={errors}
        disabled={writtenOff}
      />
      <TextField
        label="Кількість*"
        inputMode="numeric"
        value={values.quantity}
        // Nothing was taken from a batch whose quantity can change, so all of it remains.
        onChange={(quantity) => change({ quantity, remaining: quantity })}
        error={errors.quantity}
        disabled={locked}
      />
      {batch && (
        <TextField
          label="Залишок*"
          inputMode="numeric"
          value={values.remaining}
          onChange={(remaining) => change({ remaining })}
          error={errors.remaining}
          disabled={writtenOff}
        />
      )}
      <TextField
        label="Загальна ціна, грн"
        inputMode="decimal"
        value={prices.total}
        onChange={(priceAmount) => change({ priceMode: "total", priceAmount })}
        error={values.priceMode === "total" ? errors.priceAmount : undefined}
        disabled={locked}
      />
      <TextField
        label="Ціна за штуку, грн"
        inputMode="decimal"
        value={prices.unit}
        onChange={(priceAmount) => change({ priceMode: "unit", priceAmount })}
        error={values.priceMode === "unit" ? errors.priceAmount : undefined}
        disabled={locked}
      />
      <SheetFooter>
        {writtenOff ? (
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Назад
            </Button>
            <Button type="button" onClick={onRestore}>
              Повернути
            </Button>
          </div>
        ) : (
          <DialogButtons onClose={onClose} pending={pending} label="Зберегти" />
        )}
      </SheetFooter>
    </form>
  );

  return (
    <Panel title={batch ? "Партія" : "Нова партія"} onClose={onClose} className={batch && "md:max-w-3xl"}>
      {batch ? (
        <div className="grid grow grid-cols-1 gap-6 md:grid-cols-2">
          {form}
          <BatchHistory batchId={batch.id} />
        </div>
      ) : (
        form
      )}
    </Panel>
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

export function ReceiveDialog({ batch, onClose }: { batch: StockBatch; onClose: () => void }) {
  return (
    <ConfirmDialog
      title={`Партія «${batch.name}» приїхала?`}
      description={`${batch.remaining} шт. з'являться на складі й будуть доступні для замовлень.`}
      label="Отримано"
      done="Партія на складі"
      action={() => receiveBatch(batch.id)}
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
      title={`Повернути партію «${batch.name}»?`}
      description={
        batch.receivedAt
          ? `Залишок ${batch.remaining} шт. знову буде доступний для замовлень.`
          : `${batch.remaining} шт. знову вважатимуться такими, що в дорозі.`
      }
      label="Повернути"
      done="Партія повернута"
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
