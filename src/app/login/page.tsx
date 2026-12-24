import { redirect } from "next/navigation";
import { auth } from "../../modules/auth/app";
import { Card } from "../_components/ui/card";
import { getSessionToken } from "../_lib/session";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const token = await getSessionToken();
  if (token && (await auth().getSession(token))) redirect("/");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 p-4">
      <h1 className="text-center text-xl font-semibold">cooling-systems</h1>
      <Card>
        <LoginForm />
      </Card>
    </main>
  );
}
