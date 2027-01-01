import { getFacts, StatisticsView } from "@/modules/statistics";

// Reads the database on every request; the build runs without one.
export const dynamic = "force-dynamic";

export default async function StatisticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { year } = await searchParams;

  return (
    <main className="flex flex-col gap-6 p-4 md:p-8">
      <h1 className="text-2xl font-semibold">Статистика</h1>
      <StatisticsView facts={await getFacts()} year={year} now={new Date()} />
    </main>
  );
}
