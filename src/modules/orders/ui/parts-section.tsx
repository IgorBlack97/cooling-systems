"use client";

import { PART_KIND_LABELS, PART_KINDS, type PartKind } from "@/shared/lib/parts";
import type { FieldErrors } from "@/shared/lib/validation";
import { formatMoney, unitPrice } from "@/shared/money";
import { Button } from "@/shared/ui/button";
import { FieldError } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import type { OrderInput } from "../domain/order-schema";
import type { PartOption } from "../domain/part-options";

type Lines = OrderInput["parts"];

const price = (option: PartOption) =>
  formatMoney(unitPrice(option.priceMode, option.priceAmount, option.batchQuantity));

const describe = (option: PartOption) => `${option.name} · ${price(option)} · доступно ${option.available}`;

export function PartsSection({
  options,
  lines,
  errors,
  onChange,
  locked,
}: {
  options: PartOption[];
  lines: Lines;
  errors: FieldErrors;
  onChange: (lines: Lines) => void;
  locked: boolean;
}) {
  const byId = new Map(options.map((option) => [option.batchId, option]));

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Запчастини</h2>
      <FieldError>{errors.parts}</FieldError>
      {lines
        .filter((line) => !byId.has(line.batchId))
        .map((line) => (
          <div key={line.batchId} className="flex items-center gap-2 text-sm text-destructive">
            <span>Партії вже немає</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Прибрати партію, якої немає"
              onClick={() => onChange(lines.filter((other) => other !== line))}
            >
              Прибрати
            </Button>
          </div>
        ))}
      {PART_KINDS.map((kind) => (
        <KindLines key={kind} kind={kind} {...{ options, byId, lines, errors, onChange, locked }} />
      ))}
    </section>
  );
}

function KindLines({
  kind,
  options,
  byId,
  lines,
  errors,
  onChange,
  locked,
}: {
  kind: PartKind;
  options: PartOption[];
  byId: Map<number, PartOption>;
  lines: Lines;
  errors: FieldErrors;
  onChange: (lines: Lines) => void;
  locked: boolean;
}) {
  // A batch is offered once per order, and only while something is left in it.
  const chosen = new Set(lines.map((line) => line.batchId));
  const free = options.filter((option) => option.kind === kind && option.available > 0 && !chosen.has(option.batchId));
  const own = lines
    .flatMap((line, index) => {
      const option = byId.get(line.batchId);
      return option?.kind === kind ? [{ line, index, option }] : [];
    });

  function replace(index: number, patch: Partial<Lines[number]>) {
    onChange(lines.map((line, other) => (other === index ? { ...line, ...patch } : line)));
  }

  return (
    <div role="group" aria-label={PART_KIND_LABELS[kind].many} className="flex flex-col gap-2 border-t pt-3">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">{PART_KIND_LABELS[kind].many}</h3>
        {!locked && free.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange([...lines, { batchId: free[0].batchId, quantity: "1" }])}
          >
            + партія
          </Button>
        )}
      </div>
      {own.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {locked ? "—" : free.length === 0 ? "Немає партій із залишком" : "Не вибрано"}
        </p>
      )}
      {own.map(({ line, index, option }) =>
        locked ? (
          <p key={line.batchId} className="text-sm">
            {option.name} · {price(option)} грн · {line.quantity} шт.
          </p>
        ) : (
          <div key={line.batchId} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <Select
                items={[option, ...free].map((item) => ({ value: item.batchId, label: describe(item) }))}
                value={line.batchId}
                onValueChange={(batchId) => batchId && replace(index, { batchId })}
              >
                <SelectTrigger className="min-w-0 flex-1 max-sm:basis-full" aria-label={`Партія: ${PART_KIND_LABELS[kind].one}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[option, ...free].map((item) => (
                    <SelectItem key={item.batchId} value={item.batchId}>
                      {describe(item)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                className="flex-1 sm:w-20 sm:flex-none"
                inputMode="numeric"
                aria-label={`Кількість: ${option.name}`}
                aria-invalid={errors[`parts.${index}.quantity`] ? true : undefined}
                value={line.quantity}
                onChange={(event) => replace(index, { quantity: event.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Прибрати: ${option.name}`}
                onClick={() => onChange(lines.filter((_, other) => other !== index))}
              >
                ✕
              </Button>
            </div>
            <FieldError>{errors[`parts.${index}.quantity`]}</FieldError>
          </div>
        ),
      )}
    </div>
  );
}
