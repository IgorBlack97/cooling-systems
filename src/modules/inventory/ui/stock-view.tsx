"use client";

import { ChevronRight } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { cn } from "@/shared/lib/utils";
import { PART_KIND_LABELS, PART_KINDS, type PartKind } from "@/shared/lib/parts";
import { purchaseTrackingUrl } from "@/shared/lib/carrier";
import { formatMoney, unitPrice } from "@/shared/money";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { CopyButton } from "@/shared/ui/copy-button";
import { ACTIONS_CELL, RecordCell, RecordRow, RecordTable } from "@/shared/ui/record-table";
import { Tiles } from "@/shared/ui/tiles";
import { type Tone, ToneLegend } from "@/shared/ui/tone";
import { TrackingNumber } from "@/shared/ui/tracking-number";
import { batchPlace, batchStatus, type StockBatch, stockValue, stockWarning, totalRemaining } from "../domain/batch";
import {
  BatchDialog,
  DeleteBatchDialog,
  FrozenBatchDialog,
  ReceiveDialog,
  RestoreDialog,
  WriteOffDialog,
} from "./batch-dialogs";

type OpenDialog =
  | { type: "create"; kind: PartKind }
  | { type: "edit" | "delete" | "receive" | "writeOff" | "restore"; batch: StockBatch };

type BatchState = "on_the_way" | "active" | "used" | "written_off";

const STATES: Record<BatchState, { label: string; tone: Tone | null }> = {
  on_the_way: { label: "в дорозі", tone: "shipped" },
  active: { label: "активна", tone: "waiting" },
  used: { label: "використана", tone: "done" },
  written_off: { label: "списана", tone: null },
};

function batchState(batch: StockBatch): BatchState {
  const place = batchPlace(batch);
  return place === "stock" ? batchStatus(batch.remaining) : place;
}

const COLUMNS = [
  { key: "name", label: "Назва" },
  { key: "shop", label: "Магазин" },
  { key: "quantity", label: "Куплено", numeric: true },
  { key: "remaining", label: "Залишок", numeric: true },
  { key: "price", label: "Ціна/шт", numeric: true },
  { key: "status", label: "Статус" },
  { key: "actions", label: "" },
];

export function StockView({ batches }: { batches: StockBatch[] }) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  // Closed at first, so every kind with its total fits on one screen.
  const [expanded, setExpanded] = useState<PartKind[]>([]);
  const stock = batches.filter((batch) => !batch.writtenOffAt);
  const writtenOff = batches.filter((batch) => batch.writtenOffAt);
  const close = () => setDialog(null);
  // A saved batch must be seen, so its section opens.
  const expand = (kind: PartKind) => setExpanded((kinds) => [...kinds, kind]);

  function toggle(kind: PartKind) {
    setExpanded((kinds) => (kinds.includes(kind) ? kinds.filter((other) => other !== kind) : [...kinds, kind]));
  }

  return (
    <>
      {batches.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p>Склад порожній.</p>
          <Button onClick={() => setDialog({ type: "create", kind: "cooler" })}>Додати першу партію</Button>
        </div>
      ) : (
        <>
          <StockTiles batches={stock} />
          <ToneLegend
            label="Кольори партій"
            items={[
              { tone: "shipped", label: "В дорозі" },
              { tone: "waiting", label: "Активна" },
              { tone: "done", label: "Використана" },
            ]}
          />
          {PART_KINDS.map((kind) => (
            <KindSection
              key={kind}
              kind={kind}
              batches={stock.filter((batch) => batch.kind === kind)}
              expanded={expanded.includes(kind)}
              onToggle={() => toggle(kind)}
              open={setDialog}
            />
          ))}
          {writtenOff.length > 0 && <WrittenOffSection batches={writtenOff} open={setDialog} />}
        </>
      )}

      {dialog?.type === "create" && <BatchDialog kind={dialog.kind} onSaved={expand} onClose={close} />}
      {dialog?.type === "receive" && <ReceiveDialog batch={dialog.batch} onClose={close} />}
      {dialog?.type === "writeOff" && <WriteOffDialog batch={dialog.batch} onClose={close} />}
      {dialog?.type === "restore" && <RestoreDialog batch={dialog.batch} onClose={close} />}
      {dialog?.type === "edit" && (
        <BatchDialog
          batch={dialog.batch}
          kind={dialog.batch.kind}
          onSaved={expand}
          onRestore={() => setDialog({ type: "restore", batch: dialog.batch })}
          onClose={close}
        />
      )}
      {dialog?.type === "delete" &&
        // A batch that orders took from explains the rule and offers the correction.
        (dialog.batch.taken > 0 ? (
          <FrozenBatchDialog
            batch={dialog.batch}
            onCorrect={() => setDialog({ type: "edit", batch: dialog.batch })}
            onClose={close}
          />
        ) : (
          <DeleteBatchDialog batch={dialog.batch} onClose={close} />
        ))}
    </>
  );
}

// What is here and what is paid for but still on the way, apart and together.
function StockTiles({ batches }: { batches: StockBatch[] }) {
  const tile = (label: string, own: StockBatch[], className?: string) => ({
    label,
    value: `${formatMoney(stockValue(own))} грн`,
    note: `${totalRemaining(own)} шт`,
    className,
  });
  return (
    <Tiles
      className="xl:grid-cols-3"
      items={[
        tile("На складі", batches.filter((batch) => batchPlace(batch) === "stock")),
        tile("В дорозі", batches.filter((batch) => batchPlace(batch) === "on_the_way")),
        tile("Разом", batches, "max-md:col-span-2"),
      ]}
    />
  );
}

function KindSection({
  kind,
  batches,
  expanded,
  onToggle,
  open,
}: {
  kind: PartKind;
  batches: StockBatch[];
  expanded: boolean;
  onToggle: () => void;
  open: (dialog: OpenDialog) => void;
}) {
  const contentId = useId();
  const [showUsed, setShowUsed] = useState(false);
  const inState = (state: BatchState) => batches.filter((batch) => batchState(batch) === state);
  const [onTheWay, active, used] = [inState("on_the_way"), inState("active"), inState("used")];
  // What is on the way cannot be used yet, so it neither counts nor calms the warning.
  const inStock = [...active, ...used];
  const warning = stockWarning(inStock);
  // The used ones come last even when they are shown.
  const shown = [...onTheWay, ...active, ...(showUsed ? used : [])];

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-3 md:px-6 md:py-4">
      <div className="flex items-center justify-between gap-2">
        <SectionToggle expanded={expanded} contentId={contentId} onToggle={onToggle}>
          <span>
            {PART_KIND_LABELS[kind].many} — разом {totalRemaining(inStock)}
          </span>
          {warning && <Badge variant="destructive">{warning === "out" ? "закінчились" : "закінчуються"}</Badge>}
          {onTheWay.length > 0 && (
            <Badge variant="outline" className="border-tone-shipped-strong bg-tone-shipped">
              в дорозі {totalRemaining(onTheWay)}
            </Badge>
          )}
        </SectionToggle>
        <Button variant="outline" onClick={() => open({ type: "create", kind })}>
          Додати партію
        </Button>
      </div>
      <div id={contentId} hidden={!expanded} className="flex flex-col items-stretch gap-3">
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {batches.length === 0 ? "Партій ще немає" : "Активних партій немає"}
          </p>
        ) : (
          <BatchTable batches={shown} open={open} />
        )}
        {used.length > 0 && (
          <Button variant="ghost" className="self-start" aria-expanded={showUsed} onClick={() => setShowUsed(!showUsed)}>
            {showUsed ? "Сховати використані" : `Показати використані (${used.length})`}
          </Button>
        )}
      </div>
    </section>
  );
}

// Below the stock and outside its totals.
function WrittenOffSection({ batches, open }: { batches: StockBatch[]; open: (dialog: OpenDialog) => void }) {
  const contentId = useId();
  const [expanded, setExpanded] = useState(false);

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-dashed p-3 md:px-6 md:py-4">
      <SectionToggle expanded={expanded} contentId={contentId} onToggle={() => setExpanded(!expanded)}>
        <span className="text-muted-foreground">Списані ({batches.length})</span>
      </SectionToggle>
      <div id={contentId} hidden={!expanded}>
        <BatchTable batches={batches} open={open} />
      </div>
    </section>
  );
}

function SectionToggle({
  expanded,
  contentId,
  onToggle,
  children,
}: {
  expanded: boolean;
  contentId: string;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <h2 className="min-w-0 flex-1 text-base font-semibold md:text-lg">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center gap-2 rounded-lg py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ChevronRight
          aria-hidden
          className={cn("size-5 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-90")}
        />
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">{children}</span>
      </button>
    </h2>
  );
}

function BatchTable({ batches, open }: { batches: StockBatch[]; open: (dialog: OpenDialog) => void }) {
  return (
    <RecordTable columns={COLUMNS}>
      {batches.map((batch) => {
        const state = batchState(batch);
        const writtenOff = state === "written_off";
        return (
          <RecordRow
            key={batch.id}
            tone={STATES[state].tone}
            onOpen={() => open({ type: "edit", batch })}
          >
            <RecordCell title className="max-md:-order-2 max-md:col-span-4 md:min-w-48 md:whitespace-normal">
              {batch.name}
              {writtenOff && (
                <span className="block text-xs font-normal text-muted-foreground">{PART_KIND_LABELS[batch.kind].one}</span>
              )}
              {/* Once the parcel has arrived its number is only of use in the batch itself. */}
              {state === "on_the_way" &&
                batch.trackingNumbers.map((number) => (
                  <span key={number} className="flex items-center gap-0.5 text-sm font-normal">
                    <TrackingNumber
                      ttn={number}
                      url={purchaseTrackingUrl(number)}
                      className="whitespace-normal wrap-anywhere"
                    />
                    <CopyButton
                      value={number}
                      label={`Скопіювати трек-номер ${number}`}
                      className="-my-1 size-6 max-md:size-7"
                    />
                  </span>
                ))}
            </RecordCell>
            <RecordCell label="Магазин" empty={!batch.shop} className="max-md:col-span-6">
              {batch.shop ?? "—"}
            </RecordCell>
            <RecordCell label="Куплено" numeric>
              {batch.quantity}
            </RecordCell>
            <RecordCell label="Залишок" numeric>
              <span className="font-semibold">{batch.remaining}</span>
              {batch.correction !== 0 && (
                <Badge
                  variant="outline"
                  className="bg-card max-md:h-auto max-md:justify-start max-md:text-left max-md:whitespace-normal md:ml-2"
                >
                  виправлено вручну {batch.correction > 0 ? "+" : ""}
                  {batch.correction}
                </Badge>
              )}
            </RecordCell>
            <RecordCell label="Ціна/шт" numeric>
              {formatMoney(unitPrice(batch.priceMode, batch.priceAmount, batch.quantity))}
            </RecordCell>
            <RecordCell className="max-md:-order-1 max-md:col-span-2 max-md:items-end">
              <Badge variant="outline" className="bg-card">
                {STATES[state].label}
              </Badge>
            </RecordCell>
            <RecordCell controls className={ACTIONS_CELL}>
              {writtenOff ? (
                <Button variant="ghost" size="sm" onClick={() => open({ type: "restore", batch })}>
                  Повернути
                </Button>
              ) : (
                <>
                  {state === "on_the_way" && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="max-md:basis-full!"
                      onClick={() => open({ type: "receive", batch })}
                    >
                      Отримано
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => open({ type: "edit", batch })}>
                    Змінити
                  </Button>
                  {state !== "used" && (
                    <Button variant="ghost" size="sm" onClick={() => open({ type: "writeOff", batch })}>
                      Списати
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => open({ type: "delete", batch })}>
                    Видалити
                  </Button>
                </>
              )}
            </RecordCell>
          </RecordRow>
        );
      })}
    </RecordTable>
  );
}
