"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FiActivity, FiCheck, FiCopy, FiCpu, FiSend, FiShield } from "react-icons/fi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format";
import styles from "./assistant.module.scss";

const STARTER_PROMPTS = {
  Admin: [
    "Which products will run out first?",
    "Show pending orders above 50,000",
    "What are our top selling products?",
    "Give me a warehouse stock summary",
  ],
  Sales: [
    "Show pending orders above 50,000",
    "Which products will run out first?",
    "What are our top selling products?",
  ],
  Warehouse: [
    "Which products will run out first?",
    "Which orders are ready to pack or dispatch?",
    "Show recent stock movements",
    "Give me a warehouse stock summary",
  ],
};

function renderFormattedText(text) {
  if (!text) return null;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={idx} className="font-semibold text-slate-900">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    )
  );
}

function renderSnapshotPreview(groundedData) {
  if (!Array.isArray(groundedData) || groundedData.length === 0) return null;
  return (
    <details className="mt-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs">
      <summary className="cursor-pointer font-medium text-slate-600">
        Inspect live MongoDB snapshot sent to model (
        {groundedData.map((g) => g.tool).join(", ")})
      </summary>
      <pre className="mt-2 max-h-48 overflow-auto text-[11px] text-slate-700 leading-relaxed">
        {JSON.stringify(groundedData, null, 2)}
      </pre>
    </details>
  );
}

export default function AssistantClient({ role, companyName }) {
  const isAdmin = role === "Admin";
  const prompts = STARTER_PROMPTS[role] || STARTER_PROMPTS.Admin;

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [usageSummary, setUsageSummary] = useState(null);
  const [showUsage, setShowUsage] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const endRef = useRef(null);
  const msgCounterRef = useRef(0);

  async function copyReply(id, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((curr) => (curr === id ? "" : curr));
      }, 1600);
    } catch {
      // Clipboard unavailable in restricted browser contexts
    }
  }

  const loadUsage = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await fetch("/api/assistant/usage", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setUsageSummary(json);
      }
    } catch {
      // Non-critical telemetry panel
    }
  }, [isAdmin]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  async function sendQuestion(rawText) {
    const text = (rawText ?? input).trim();
    if (!text || streaming) return;

    setInput("");
    setStreaming(true);

    msgCounterRef.current += 1;
    const seq = msgCounterRef.current;
    const userMsg = { id: `u-${seq}`, role: "user", content: text };
    const assistantId = `a-${seq}`;
    const assistantPlaceholder = {
      id: assistantId,
      role: "assistant",
      content: "",
      toolsUsed: [],
      model: "",
      groundedData: null,
      usage: null,
      usageAvailable: false,
      latencyMs: null,
      error: "",
    };

    setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);

    const patchAssistant = (patch) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, ...patch(m) } : m))
      );
    };

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/x-ndjson")) {
        const json = await res.json();
        patchAssistant(() => ({
          error: json?.error?.message || "Assistant request failed.",
          toolsUsed: json?.toolsUsed || [],
          groundedData: json?.groundedData || null,
        }));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const rawLine of lines) {
          if (!rawLine.trim()) continue;
          let evt;
          try {
            evt = JSON.parse(rawLine);
          } catch {
            continue;
          }

          if (evt.type === "meta") {
            patchAssistant(() => ({
              toolsUsed: evt.toolsUsed || [],
              model: evt.model || "",
              groundedData: evt.groundedData || null,
            }));
          } else if (evt.type === "delta") {
            patchAssistant((curr) => ({
              content: curr.content + (evt.text || ""),
            }));
          } else if (evt.type === "done") {
            patchAssistant(() => ({
              usage: evt.usage || null,
              usageAvailable: Boolean(evt.usageAvailable),
              latencyMs: evt.latencyMs ?? null,
            }));
          } else if (evt.type === "error") {
            patchAssistant(() => ({
              error: evt.message || "Stream interrupted.",
            }));
          }
        }
      }
    } catch {
      patchAssistant(() => ({
        error: "Network error while contacting the AI assistant.",
      }));
    } finally {
      setStreaming(false);
      if (isAdmin) loadUsage();
    }
  }

  return (
    <div className="space-y-5 max-w-4xl mx-auto w-full">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FiCpu className="text-[#0f766e]" size={20} />
            Opervia AI Assistant
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Grounded in live MongoDB queries for <strong>{companyName}</strong>.
            OpenRouter never generates raw queries or accesses other companies.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="brand">
            <FiShield size={11} className="mr-1" />
            {role} scope
          </Badge>
          {isAdmin && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const next = !showUsage;
                setShowUsage(next);
                if (next) loadUsage();
              }}
            >
              <FiActivity size={14} />
              Token Logs
            </Button>
          )}
        </div>
      </div>

      {/* Admin Token Usage Panel */}
      {isAdmin && showUsage && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>AI Usage & Token Telemetry (Admin)</CardTitle>
            <CardDescription>
              Logged per request in <code>ai_usage_logs</code> scoped to your company.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!usageSummary ? (
              <p className="text-sm text-slate-500">Loading usage logs...</p>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <div className="text-[11px] uppercase text-slate-500">Requests</div>
                    <div className="text-lg font-bold">{usageSummary.totals.totalRequests}</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <div className="text-[11px] uppercase text-slate-500">Prompt Tokens</div>
                    <div className="text-lg font-bold">{usageSummary.totals.totalPromptTokens}</div>
                  </div>
                  <div className="rounded-lg bg-[#f0fdfa] p-3">
                    <div className="text-[11px] uppercase text-[#0f766e]">Total Tokens</div>
                    <div className="text-lg font-bold text-[#0f766e]">{usageSummary.totals.totalTokens}</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <div className="text-[11px] uppercase text-slate-500">Errors / Denied</div>
                    <div className="text-lg font-bold">{usageSummary.totals.errorCount}</div>
                  </div>
                </div>

                {usageSummary.logs.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-500">
                        <tr>
                          <th className="py-2 px-3">Time</th>
                          <th className="py-2 px-3">Role</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3">Prompt</th>
                          <th className="py-2 px-3 text-right">Tokens</th>
                          <th className="py-2 px-3 text-right">Latency</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {usageSummary.logs.slice(0, 10).map((log) => (
                          <tr key={log._id}>
                            <td className="py-2 px-3 whitespace-nowrap text-slate-500">
                              {formatDateTime(log.createdAt)}
                            </td>
                            <td className="py-2 px-3">{log.role}</td>
                            <td className="py-2 px-3">
                              <Badge variant={log.status === "ok" ? "success" : "warning"}>
                                {log.status}
                              </Badge>
                            </td>
                            <td className="py-2 px-3 max-w-[200px] truncate text-slate-700">
                              {log.promptSummary}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              {log.usageAvailable ? log.totalTokens : "n/a"}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-slate-500">
                              {log.latencyMs}ms
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Chat Container */}
      <Card className="flex flex-col min-h-[480px]">
        <CardContent className="flex-1 p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="py-10 text-center space-y-5">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-[#f0fdfa] text-[#0f766e] grid place-items-center">
                <FiCpu size={24} />
              </div>
              <div className="space-y-1">
                <h3 className="font-semibold text-slate-900">
                  Ask a question about live operations
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Answers stream from OpenRouter grounded strictly in{" "}
                  <strong>{companyName}</strong> records visible to{" "}
                  <strong>{role}</strong>.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-xl mx-auto">
                {prompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendQuestion(prompt)}
                    className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#0f766e] hover:text-[#0f766e] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                    msg.role === "user"
                      ? "bg-[#0f172a] text-white"
                      : "bg-white border border-slate-200 text-slate-800 shadow-xs"
                  }`}
                >
                  {msg.error && (
                    <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 mb-2">
                      {msg.error}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap leading-relaxed">
                    {msg.content ? (
                      msg.role === "assistant" ? (
                        renderFormattedText(msg.content)
                      ) : (
                        msg.content
                      )
                    ) : !msg.error && streaming ? (
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className={styles.typingDots} aria-label="Streaming response">
                          <span />
                          <span />
                          <span />
                        </span>
                        <span>Querying database & drafting reply…</span>
                      </div>
                    ) : (
                      ""
                    )}
                  </div>

                  {msg.role === "assistant" && (msg.toolsUsed?.length > 0 || msg.latencyMs !== null) && (
                    <div className="mt-3 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      {msg.toolsUsed.map((tool) => (
                        <Badge key={tool} variant="outline" className="text-[10px] py-0">
                          {tool}
                        </Badge>
                      ))}
                      {msg.latencyMs !== null && (
                        <span className="font-mono">{msg.latencyMs}ms</span>
                      )}
                      {msg.latencyMs !== null && (
                        <span className="font-mono">
                          ·{" "}
                          {msg.usageAvailable
                            ? `${msg.usage?.totalTokens ?? 0} tokens`
                            : "usage omitted by model"}
                        </span>
                      )}
                      {msg.content && (
                        <button
                          type="button"
                          onClick={() => copyReply(msg.id, msg.content)}
                          className={styles.copyBtn}
                          aria-label="Copy assistant reply"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <FiCheck size={12} className="text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <FiCopy size={12} />
                              Copy
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  {msg.role === "assistant" && renderSnapshotPreview(msg.groundedData)}
                </div>
              </div>
            ))
          )}
          <div ref={endRef} />
        </CardContent>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion();
          }}
          className="sticky bottom-0 z-10 border-t border-slate-200 p-4 flex gap-2 bg-slate-50/70 backdrop-blur-sm rounded-b-lg"
        >
          <Input
            placeholder="Ask e.g. Which products will run out first?"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={streaming}
          />
          <Button type="submit" variant="brand" disabled={streaming || !input.trim()}>
            <FiSend size={15} />
            {streaming ? "Streaming..." : "Send"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
