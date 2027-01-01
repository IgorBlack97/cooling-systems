import { SOURCES } from "@/modules/orders";
import { FIRST_MONTHLY_YEAR } from "../domain/period";
import { changePercent, compareYears, flowTotal, type Ledger, type Summary, summarizeMonths } from "../domain/statistics";
import { ColumnChart, MAX_SERIES } from "./column-chart";
import { MONTHS, SHORT_MONTHS, showChange, showMoney, showNumber, showPercent, sourceLabel } from "./format";
import { Section, StatTable } from "./parts";

const count = (value: string | number | null) => showNumber(value === null ? null : Number(value));
const money = (value: string | number | null) => showMoney(value === null ? null : String(value));

const METRICS: { label: string; value: (summary: Summary) => string | number | null; show: typeof count }[] = [
  { label: "Замовлень", value: (summary) => summary.orders, show: count },
  { label: "Комплектів", value: (summary) => summary.kits, show: count },
  { label: "Продано, грн", value: (summary) => summary.sale, show: money },
  { label: "Собівартість, грн", value: (summary) => summary.cost, show: money },
  { label: "Податок, грн", value: (summary) => summary.tax, show: money },
  { label: "Націнка, грн", value: (summary) => summary.margin, show: money },
  { label: "Націнка на комплект, грн", value: (summary) => summary.kitMargin, show: money },
  { label: "Підряднику, грн", value: (summary) => summary.contractor, show: money },
  { label: "Власнику, грн", value: (summary) => summary.owner, show: money },
  { label: "Середній чек, грн", value: (summary) => summary.averageCheck, show: money },
  { label: "Середня ціна комплекту, грн", value: (summary) => summary.kitPrice, show: money },
  { label: "Списано запчастин, грн", value: (summary) => flowTotal(summary.writtenOff).amount, show: money },
];

export function YearsView({ ledger, today }: { ledger: Ledger; today: string }) {
  const rows = compareYears(ledger, today);
  const oldestFirst = rows.toReversed();
  const categories = oldestFirst.map(({ year }) => ({ short: String(year), full: String(year) }));
  const yearLabels = rows.map(({ year, running }) => (running ? `${year} (триває)` : String(year)));
  // Newest first, as many as the chart can tell apart.
  const monthly = rows
    .filter(({ year }) => year >= FIRST_MONTHLY_YEAR)
    .slice(0, MAX_SERIES)
    .map(({ year }) => ({ year, months: summarizeMonths(ledger, year, today) }))
    .toReversed();
  const byMonth = (value: (month: Summary) => string | number) =>
    monthly.map(({ year, months }) => ({
      label: String(year),
      values: MONTHS.map((_, index) => (months[index] ? Number(value(months[index])) : null)),
    }));
  const monthCategories = MONTHS.map((full, index) => ({ full, short: SHORT_MONTHS[index] }));
  const runningBefore = rows.find(({ running }) => running)?.before;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ColumnChart
          title="Продано комплектів, шт"
          categories={categories}
          series={[{ label: "Комплекти", values: oldestFirst.map(({ summary }) => summary.kits) }]}
          format={showNumber}
        />
        <ColumnChart
          title="Продажі й націнка, грн"
          categories={categories}
          series={[
            { label: "Продано", values: oldestFirst.map(({ summary }) => Number(summary.sale)) },
            { label: "Націнка", values: oldestFirst.map(({ summary }) => Number(summary.margin)) },
          ]}
          format={(value) => `${money(value)} грн`}
        />
      </div>

      <Section
        title="Роки поруч"
        note={
          runningBefore
            ? "Під числом — зміна до попереднього року; рік, що триває, порівнюється з тим самим періодом."
            : "Під числом — зміна до попереднього року. Рік, що триває, з повним не порівнюється."
        }
      >
        <StatTable
          columns={["Показник", ...yearLabels]}
          rows={[
            ...METRICS.map(({ label, value, show }) => ({
              key: label,
              label,
              cells: rows.map(({ year, summary, before }) => (
                <Compared
                  key={year}
                  value={show(value(summary))}
                  change={before && showChange(changePercent(value(summary), value(before)))}
                />
              )),
            })),
            // Percents are not compared in percent.
            {
              key: "marginPercent",
              label: "Націнка до собівартості",
              cells: rows.map(({ summary }) => showPercent(summary.marginPercent)),
            },
            {
              key: "cancelled",
              label: "Скасовано",
              cells: rows.map(({ summary }) => `${count(summary.cancelled)} (${showPercent(summary.cancelledPercent)})`),
            },
          ]}
        />
      </Section>

      {monthly.length > 1 && (
        <Section title="Місяць до місяця">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <ColumnChart
              title="Комплекти, шт"
              categories={monthCategories}
              series={byMonth((month) => month.kits)}
              format={showNumber}
            />
            <ColumnChart
              title="Продано, грн"
              categories={monthCategories}
              series={byMonth((month) => month.sale)}
              format={(value) => `${money(value)} грн`}
            />
          </div>
        </Section>
      )}

      <Section title="Частка джерел у замовленнях">
        <StatTable
          columns={["Джерело", ...yearLabels]}
          rows={[...SOURCES, null]
            .filter((source) => rows.some(({ summary }) => summary.sources.some((row) => row.source === source)))
            .map((source) => ({
              key: source ?? "none",
              label: sourceLabel(source),
              cells: rows.map(({ summary }) => {
                const orders = summary.sources.find((row) => row.source === source)?.orders ?? 0;
                return summary.orders ? showPercent((orders / summary.orders) * 100) : "—";
              }),
            }))}
        />
      </Section>
    </>
  );
}

function Compared({ value, change }: { value: string; change: string | null }) {
  return (
    <span className="flex flex-col">
      {value}
      {change && <span className="text-xs text-muted-foreground">{change}</span>}
    </span>
  );
}
