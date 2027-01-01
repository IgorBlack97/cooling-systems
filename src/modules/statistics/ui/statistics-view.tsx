import Link from "next/link";
import { cn } from "@/shared/lib/utils";
import { dayOf, FIRST_MONTHLY_YEAR, parseTab } from "../domain/period";
import { type Facts, listYears, toLedger } from "../domain/statistics";
import { MonthlyYearView, PlainYearView } from "./year-view";
import { YearsView } from "./years-view";

export function StatisticsView({ facts, year, now }: { facts: Facts; year: string | string[] | undefined; now: Date }) {
  const ledger = toLedger(facts);
  const today = dayOf(now);
  const years = listYears(ledger, today);
  const tab = parseTab(year, years);

  return (
    <>
      <nav aria-label="Рік статистики" className="flex flex-wrap gap-2">
        {(["all", ...years] as const).map((item) => (
          <Link
            key={item}
            href={item === "all" ? "/statistics" : `/statistics?year=${item}`}
            aria-current={item === tab ? "page" : undefined}
            className={cn(
              "rounded-lg border bg-card px-3 py-1.5 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
              item === tab && "border-primary bg-primary text-primary-foreground hover:bg-primary",
            )}
          >
            {item === "all" ? "Усі роки" : item}
          </Link>
        ))}
      </nav>
      {tab === "all" ? (
        <YearsView ledger={ledger} today={today} />
      ) : tab < FIRST_MONTHLY_YEAR ? (
        <PlainYearView ledger={ledger} year={tab} />
      ) : (
        <MonthlyYearView ledger={ledger} year={tab} today={today} />
      )}
    </>
  );
}
