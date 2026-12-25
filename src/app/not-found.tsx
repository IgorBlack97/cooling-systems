import Link from "next/link";
import { buttonVariants } from "@/shared/ui/button";

export default function NotFoundPage() {
  return (
    <main className="flex flex-col items-start gap-4 p-4 md:p-8">
      <p>Такої сторінки немає.</p>
      <Link href="/orders" className={buttonVariants()}>
        До замовлень
      </Link>
    </main>
  );
}
