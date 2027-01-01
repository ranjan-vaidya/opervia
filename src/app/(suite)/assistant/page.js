import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "AI Assistant — Opervia" };

export default function AssistantPlaceholderPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>AI Assistant</CardTitle>
        <CardDescription>
          Scheduled for PR #5 (feat/ai-assistant-docs): streaming OpenRouter chat
          with tenant- and role-scoped server query functions and token logging.
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-slate-600">
        Route shell is active and protected by server-side session checks.
      </CardContent>
    </Card>
  );
}
