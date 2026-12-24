"use server";

import { redirect } from "next/navigation";
import { auth } from "../../../modules/auth/app";
import { clearSessionCookie, getSessionToken, requireSession } from "../../_lib/session";

export async function logoutAction(): Promise<void> {
  await requireSession();
  await auth().logout(await getSessionToken());
  await clearSessionCookie();
  redirect("/login");
}
