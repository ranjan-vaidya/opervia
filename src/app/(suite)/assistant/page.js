import { requireSession } from "@/lib/authz";
import AssistantClient from "./assistant-client";

export const metadata = {
  title: "AI Assistant — Opervia",
};

export default async function AssistantPage() {
  const ctx = await requireSession();
  return <AssistantClient role={ctx.role} companyName={ctx.companyName} />;
}
