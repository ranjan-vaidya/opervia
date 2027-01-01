import { redirect } from "next/navigation";
import { auth } from "@/auth";
import SuiteShell from "@/components/suite/suite-shell";

export default async function SuiteLayout({ children }) {
  const session = await auth();

  if (!session?.user?.id || !session?.user?.companyId) {
    redirect("/login");
  }

  return <SuiteShell user={session.user}>{children}</SuiteShell>;
}
