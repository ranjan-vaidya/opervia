import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import LoginForm from "./login-form";
import LoginView from "./login-view";

export const metadata = {
  title: "Sign In — Opervia",
};

export default async function LoginPage() {
  const session = await auth();
  if (session?.user?.id) {
    redirect("/suite");
  }

  return (
    <LoginView>
      <Suspense
        fallback={<div className="text-sm text-slate-500">Loading form...</div>}
      >
        <LoginForm />
      </Suspense>
    </LoginView>
  );
}
