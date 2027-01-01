import { PART_KIND_LABELS, PART_KINDS } from "@/shared/lib/parts";
import { Tiles } from "@/shared/ui/tiles";
import { inYear, monthsStarted, yearOf } from "../domain/period";
import {
  bestMonth, changePercent, flowTotal, type Ledger, stockNow, type Summary, summarize, summarizeMonths,
} from "../domain/statistics";
import { ColumnChart } from "./column-chart";
import {
  MONTHS, SHORT_MONTHS, showChange, showDays, showKilograms, showMoney, showNumber, showPercent, sourceLabel,
} from "./format";
import { Section, StatTable } from "./parts";

const hryvnias = (value: string | null) => (value === null ? "—" : `${showMoney(value)} грн`);
const chartMoney = (value: number) => hryvnias(String(value));
const share = (part: string | number, whole: string | number) =>
  Number(whole) ? showPercent((Number(part) / Number(whole)) * 100) : "—";

// A year from the spreadsheet: only what does not need real dates.
export function PlainYearView({ ledger, year }: { ledger: Ledger; year: number }) {
  const summary = summarize(ledger, inYear(year));
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Точних дат замовлень за {year} рік немає, тому тут лише підсумки за весь рік.
      </p>
      <YearTiles summary={summary} />
      <Breakdown summary={summary} />
    </>
  );
}

export function MonthlyYearView({ ledger, year, today }: { ledger: Ledger; year: number; today: string }) {
  const summary = summarize(ledger, inYear(year));
  const months = summarizeMonths(ledger, year, today);
  const running = year === yearOf(today);

  return (
    <>
      {summary.orders === 0 && <p>За {year} рік замовлень ще немає.</p>}
      <YearTiles summary={summary} />
      {summary.orders > 0 && <MonthCharts months={months} />}
      <MonthTables months={months} summary={summary} runningMonth={running ? monthsStarted(year, today) - 1 : null} />
      {summary.orders > 0 && <Breakdown summary={summary} />}
      <PartsSection summary={summary} months={months} stock={running ? stockNow(ledger, today) : null} />
    </>
  );
}

function YearTiles({ summary }: { summary: Summary }) {
  const writtenOff = flowTotal(summary.writtenOff);
  return (
    <Tiles
      items={[
        { label: "Комплекти", value: `${showNumber(summary.kits)} шт`, note: `Замовлень: ${showNumber(summary.orders)}` },
        { label: "Продано", value: hryvnias(summary.sale), note: `Податок: ${hryvnias(summary.tax)}` },
        { label: "Собівартість", value: hryvnias(summary.cost), note: `На комплект: ${hryvnias(summary.kitCost)}` },
        {
          label: "Націнка",
          value: hryvnias(summary.margin),
          note: `До собівартості: ${showPercent(summary.marginPercent)}`,
        },
        { label: "Націнка на комплект", value: hryvnias(summary.kitMargin) },
        { label: "Середній чек", value: hryvnias(summary.averageCheck) },
        { label: "Середня ціна комплекту", value: hryvnias(summary.kitPrice) },
        { label: "Підряднику", value: hryvnias(summary.contractor), note: `${share(summary.contractor, summary.margin)} націнки` },
        { label: "Частка власника", value: hryvnias(summary.owner), note: `${share(summary.owner, summary.margin)} націнки` },
        {
          label: "Скасовано",
          value: `${showNumber(summary.cancelled)} зам.`,
          note: `${showPercent(summary.cancelledPercent)} усіх замовлень`,
        },
        {
          label: "Списано запчастин",
          value: hryvnias(writtenOff.amount),
          note: `${showNumber(writtenOff.quantity)} шт, не входить у собівартість`,
        },
      ]}
    />
  );
}

function MonthCharts({ months }: { months: Summary[] }) {
  const categories = MONTHS.map((full, index) => ({ full, short: SHORT_MONTHS[index] }));
  // The months ahead keep their places empty.
  const values = (value: (month: Summary) => string | number) =>
    MONTHS.map((_, index) => (months[index] ? Number(value(months[index])) : null));

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <ColumnChart
        title="Продано комплектів, шт"
        categories={categories}
        series={[{ label: "Комплекти", values: values((month) => month.kits) }]}
        format={showNumber}
      />
      <ColumnChart
        title="Продажі й націнка, грн"
        categories={categories}
        series={[
          { label: "Продано", values: values((month) => month.sale) },
          { label: "Націнка", values: values((month) => month.margin) },
        ]}
        format={chartMoney}
      />
      <ColumnChart
        title="Кому йде націнка, грн"
        categories={categories}
        stacked
        series={[
          { label: "Підряднику", values: values((month) => month.contractor) },
          { label: "Власнику", values: values((month) => month.owner) },
        ]}
        format={chartMoney}
      />
      <ColumnChart
        title="З чого складається собівартість, грн"
        categories={categories}
        stacked
        series={[
          { label: "Запчастини", values: values((month) => month.partsCost) },
          { label: "Друк", values: values((month) => month.printing) },
          { label: "Додаткові витрати", values: values((month) => month.extra) },
        ]}
        format={chartMoney}
      />
    </div>
  );
}

function MonthTables({
  months,
  summary,
  runningMonth,
}: {
  months: Summary[];
  summary: Summary;
  runningMonth: number | null;
}) {
  const best = bestMonth(months);
  const row = (key: string, label: string, cells: (month: Summary) => string[]) => ({
    columns: months.map((month, index) => ({
      key: `${key}-${index}`,
      label: index === runningMonth ? `${MONTHS[index]} (триває)` : MONTHS[index],
      cells: cells(month),
    })),
    footer: { key, label, cells: cells(summary) },
  });

  const sales = row("sales", "Рік", (month) => [
    showNumber(month.orders),
    showNumber(month.kits),
    showMoney(month.sale),
    showMoney(month.averageCheck),
    showMoney(month.kitPrice),
    `${showNumber(month.cancelled)} (${showPercent(month.cancelledPercent)})`,
    showDays(month.daysToShip),
    showDays(month.daysToDone),
  ]);
  // A month that still goes on is not compared with a full one.
  const changes = months.map((month, index) =>
    index === 0 || index === runningMonth ? "—" : showChange(changePercent(month.sale, months[index - 1].sale)),
  );
  const money = row("money", "Рік", (month) => [
    showMoney(month.sale),
    showMoney(month.tax),
    showMoney(month.cost),
    showMoney(month.kitCost),
    showMoney(month.margin),
    showPercent(month.marginPercent),
    showMoney(month.kitMargin),
    showMoney(month.contractor),
    showMoney(month.owner),
    showMoney(month.paid),
  ]);
  const costs = row("costs", "Рік", (month) => [
    showMoney(month.printing),
    showKilograms(month.grams),
    ...PART_KINDS.map((kind) => showMoney(month.used[kind].amount)),
    showMoney(month.extra),
    showMoney(month.cost),
  ]);

  return (
    <>
      <Section
        title="Продажі по місяцях"
        note={best === null ? undefined : `Найкращий місяць за сумою продажів: ${MONTHS[best].toLowerCase()}, ${hryvnias(months[best].sale)}.`}
      >
        <StatTable
          columns={[
            "Місяць", "Замовлень", "Комплектів", "Продано, грн", "До попереднього", "Середній чек", "Ціна комплекту",
            "Скасовано", "До відправлення", "До виконання",
          ]}
          rows={sales.columns.map((line, index) => ({ ...line, cells: line.cells.toSpliced(3, 0, changes[index]) }))}
          footer={{ ...sales.footer, cells: sales.footer.cells.toSpliced(3, 0, "—") }}
        />
      </Section>
      <Section title="Гроші по місяцях, грн" note="«Виплачено» рахується за датою виплати, решта — за датою замовлення.">
        <StatTable
          columns={[
            "Місяць", "Продано", "Податок", "Собівартість", "На комплект", "Націнка", "Націнка, %", "Націнка на комплект",
            "Підряднику", "Власнику", "Виплачено",
          ]}
          rows={money.columns}
          footer={money.footer}
        />
      </Section>
      <Section title="Собівартість по місяцях, грн">
        <StatTable
          columns={[
            "Місяць", "Друк", "Надруковано", ...PART_KINDS.map((kind) => PART_KIND_LABELS[kind].many), "Додаткові", "Разом",
          ]}
          rows={costs.columns}
          footer={costs.footer}
        />
      </Section>
    </>
  );
}

// What does not depend on months: where the orders came from, what was in them and what they cost.
function Breakdown({ summary }: { summary: Summary }) {
  const { kits } = summary;
  const kind = (label: string, count: number) => ({ key: label, label, cells: [showNumber(count), share(count, kits)] });
  const cost = (label: string, amount: string) => ({
    key: label,
    label,
    cells: [showMoney(amount), share(amount, summary.cost)],
  });
  const coolers = (perKit: number | null) =>
    perKit === null ? "Різна кількість кулерів" : perKit === 0 ? "Без кулерів" : `Кулерів: ${perKit}`;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <div className="xl:col-span-2">
        <Section title="Звідки замовлення">
          <StatTable
            columns={["Джерело", "Замовлень", "Частка", "Продано, грн", "Середній чек", "Націнка, грн"]}
            rows={summary.sources.map((row) => ({
              key: row.source ?? "none",
              label: sourceLabel(row.source),
              cells: [
                showNumber(row.orders), share(row.orders, summary.orders), showMoney(row.sale),
                showMoney(row.averageCheck), showMoney(row.margin),
              ],
            }))}
          />
        </Section>
      </div>
      <Section title="Які комплекти продаються" note="За запчастинами в замовленнях, а не за назвою.">
        <StatTable
          columns={["Комплектація", "Комплектів", "Частка"]}
          rows={[
            kind("З блоком живлення", summary.kitsWith.power_supply),
            kind("Без блока живлення", kits - summary.kitsWith.power_supply),
            kind("З платою керування", summary.kitsWith.control_board),
            kind("Без плати керування", kits - summary.kitsWith.control_board),
            ...summary.coolers.map(({ perKit, kits: count }) => kind(coolers(perKit), count)),
          ]}
        />
      </Section>
      <Section title="З чого складається собівартість" note={`Надруковано: ${showKilograms(summary.grams)}.`}>
        <StatTable
          columns={["Складова", "Сума, грн", "Частка"]}
          rows={[
            cost("Друк", summary.printing),
            ...PART_KINDS.map((part) => cost(PART_KIND_LABELS[part].many, summary.used[part].amount)),
            cost("Додаткові витрати", summary.extra),
          ]}
          footer={cost("Разом", summary.cost)}
        />
      </Section>
    </div>
  );
}

const FLOW_COLUMNS = [
  "Куплено, шт", "Куплено, грн", "Використано, шт", "Використано, грн", "Списано, шт", "Списано, грн",
];

function PartsSection({
  summary,
  months,
  stock,
}: {
  summary: Summary;
  months: Summary[];
  // Null for a past year: only the stock of today is known.
  stock: ReturnType<typeof stockNow> | null;
}) {
  const flow = ({ bought, used, writtenOff }: Summary) =>
    [flowTotal(bought), flowTotal(used), flowTotal(writtenOff)].flatMap(({ quantity, amount }) => [showNumber(quantity), showMoney(amount)]);

  return (
    <>
      <Section
        title="Закупівлі, використання й списання запчастин"
        note="Закупівля рахується за датою, коли партію додали на склад, списання — за датою, коли її списали."
      >
        <div className="grid grid-cols-1 items-start gap-4 2xl:grid-cols-2">
          <StatTable
            columns={["Місяць", ...FLOW_COLUMNS]}
            rows={months.map((month, index) => ({ key: index, label: MONTHS[index], cells: flow(month) }))}
            footer={{ key: "year", label: "Рік", cells: flow(summary) }}
          />
          <StatTable
            columns={["Вид, за рік", ...FLOW_COLUMNS]}
            rows={PART_KINDS.map((kind) => ({
              key: kind,
              label: PART_KIND_LABELS[kind].many,
              cells: [summary.bought[kind], summary.used[kind], summary.writtenOff[kind]].flatMap(({ quantity, amount }) => [
                showNumber(quantity),
                showMoney(amount),
              ]),
            }))}
          />
        </div>
      </Section>
      {stock && (
        <Section
          title="Склад зараз"
          note="Запас рахується за середнім використанням останніх повних місяців, не більше трьох. Поки повного місяця немає, стоїть риска."
        >
          <StatTable
            columns={["Вид", "Залишок, шт", "Вартість, грн", "Вистачить, міс."]}
            rows={stock.map(({ kind, remaining, value, monthsLeft }) => ({
              key: kind,
              label: PART_KIND_LABELS[kind].many,
              cells: [showNumber(remaining), showMoney(value), showNumber(monthsLeft)],
            }))}
          />
        </Section>
      )}
    </>
  );
}
