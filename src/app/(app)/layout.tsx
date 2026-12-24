import type { ReactNode } from "react";
import { AppShell } from "../_components/ui/app-shell";
import { requireSession } from "../_lib/session";
import { logoutAction } from "./logout/actions";

export const dynamic = "force-dynamic";

/** Every page in this group needs a session; the same shell for the owner and the father (AC-04). */
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireSession();
  return <AppShell signOut={logoutAction}>{children}</AppShell>;
}
