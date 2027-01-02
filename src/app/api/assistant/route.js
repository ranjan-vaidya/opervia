import { jsonOk, withApiHandler } from "@/lib/api";
import { requireSession } from "@/lib/authz";
import { getOpenRouterConfig } from "@/lib/env";
import { ForbiddenError } from "@/lib/errors";
import { assistantPromptSchema } from "@/lib/validation";
import { logAiUsage, routeAssistantQuestion } from "@/services/ai-tools";

const REQUEST_TIMEOUT_MS = 35_000;

function isPlaceholderKey(key) {
  return !key || key.includes("replace-with-your-key");
}

function supportsDisableReasoning(model) {
  return /nemotron/i.test(model || "");
}

function encodeEvent(payload) {
  return new TextEncoder().encode(`${JSON.stringify(payload)}\n`);
}

export const POST = withApiHandler(async (req) => {
  const ctx = await requireSession();
  const body = await req.json();
  const { message } = assistantPromptSchema.parse(body);
  const config = getOpenRouterConfig();
  const startedAt = Date.now();

  // 1. Run deterministic, tenant- and role-scoped MongoDB query tools
  const routed = await routeAssistantQuestion(ctx, message);
  if (routed.denied) {
    await logAiUsage({
      ctx,
      model: config.model,
      promptSummary: message,
      toolsUsed: [],
      status: "role_denied",
      latencyMs: Date.now() - startedAt,
      errorCode: "ROLE_RESTRICTED",
    });
    throw new ForbiddenError(routed.deniedReason);
  }

  // Handle simple greetings immediately without wasting tokens or dumping DB tables
  if (routed.greeting) {
    const firstName = (ctx.name || "there").split(" ")[0];
    const examples =
      ctx.role === "Warehouse"
        ? "• Which products will run out first?\n• Which orders are ready to pack or dispatch?\n• Show recent stock movements"
        : "• Which products will run out first?\n• Show pending orders above 50,000\n• What are our top selling products?";
    const reply = `Hi ${firstName}! I’m your Opervia assistant for **${ctx.companyName}** (${ctx.role} scope).\n\nTry asking:\n${examples}`;

    await logAiUsage({
      ctx,
      model: "local-greeting-router",
      promptSummary: message,
      toolsUsed: [],
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      usageAvailable: true,
      status: "ok",
      latencyMs: Date.now() - startedAt,
    });

    const greetingStream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encodeEvent({
            type: "meta",
            toolsUsed: [],
            model: "local-greeting-router",
            groundedData: [],
          })
        );
        controller.enqueue(encodeEvent({ type: "delta", text: reply }));
        controller.enqueue(
          encodeEvent({
            type: "done",
            usageAvailable: true,
            usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
            latencyMs: Date.now() - startedAt,
          })
        );
        controller.close();
      },
    });

    return new Response(greetingStream, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  }

  // 2. Gracefully handle missing/unconfigured OpenRouter API key
  if (isPlaceholderKey(config.apiKey)) {
    await logAiUsage({
      ctx,
      model: config.model,
      promptSummary: message,
      toolsUsed: routed.toolsUsed,
      status: "missing_api_key",
      latencyMs: Date.now() - startedAt,
      errorCode: "MISSING_API_KEY",
    });

    return jsonOk(
      {
        error: {
          code: "OPENROUTER_NOT_CONFIGURED",
          message:
            "OpenRouter API key is not configured yet. Add OPENROUTER_API_KEY in .env.local (or Vercel env vars) to enable streaming AI answers.",
        },
        toolsUsed: routed.toolsUsed,
        groundedData: routed.results,
      },
      503
    );
  }

  const systemPrompt = [
    `You are Opervia's internal retail operations assistant for "${ctx.companyName}".`,
    `The logged-in user has role "${ctx.role}".`,
    "Rules:",
    "1. Answer ONLY using the LIVE_DATABASE_SNAPSHOT JSON provided below. Never invent SKUs, order numbers, quantities, or currency figures.",
    "2. If a number or record is not in the snapshot, say so clearly.",
    "3. Format currency in INR (₹) when amounts are present. Keep answers concise, crisp, and actionable using bullet points.",
    "4. Only answer what the user specifically asked; never dump unrequested tables or echo raw JSON.",
    `5. Never reference or speculate about other companies.`,
    "",
    `LIVE_DATABASE_SNAPSHOT (${routed.toolsUsed.join(", ")}):`,
    JSON.stringify(routed.results),
  ].join("\n");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let upstream;
  try {
    upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": config.siteUrl,
        "X-Title": config.appName,
      },
      body: JSON.stringify({
        model: config.model,
        stream: true,
        stream_options: { include_usage: true },
        temperature: 0.2,
        max_tokens: 900,
        ...(supportsDisableReasoning(config.model)
          ? { reasoning: { enabled: false } }
          : {}),
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: message },
        ],
      }),
    });
  } catch (err) {
    clearTimeout(timeout);
    const isTimeout = err?.name === "AbortError";
    await logAiUsage({
      ctx,
      model: config.model,
      promptSummary: message,
      toolsUsed: routed.toolsUsed,
      status: isTimeout ? "timeout" : "network_error",
      latencyMs: Date.now() - startedAt,
      errorCode: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
    });

    return jsonOk(
      {
        error: {
          code: isTimeout ? "UPSTREAM_TIMEOUT" : "UPSTREAM_NETWORK_ERROR",
          message: isTimeout
            ? "OpenRouter timed out before responding. Please try again."
            : "Could not reach OpenRouter right now. Please try again.",
        },
        toolsUsed: routed.toolsUsed,
        groundedData: routed.results,
      },
      isTimeout ? 504 : 502
    );
  }

  if (!upstream.ok) {
    clearTimeout(timeout);
    const status = upstream.status;
    await logAiUsage({
      ctx,
      model: config.model,
      promptSummary: message,
      toolsUsed: routed.toolsUsed,
      status: status === 429 ? "rate_limited" : "upstream_error",
      latencyMs: Date.now() - startedAt,
      errorCode: `HTTP_${status}`,
    });

    return jsonOk(
      {
        error: {
          code: status === 429 ? "RATE_LIMITED" : "UPSTREAM_ERROR",
          message:
            status === 429
              ? "OpenRouter free-model rate limit reached (429). Please wait a moment and retry."
              : `OpenRouter returned an error (HTTP ${status}). Try another free model or retry shortly.`,
        },
        toolsUsed: routed.toolsUsed,
        groundedData: routed.results,
      },
      status === 429 ? 429 : 502
    );
  }

  // 3. Stream NDJSON events (meta -> delta* -> done/error) while logging usage safely
  const stream = new ReadableStream({
    async start(streamController) {
      let promptTokens = null;
      let completionTokens = null;
      let totalTokens = null;
      let usageAvailable = false;
      let statusLabel = "ok";
      let errorCode = null;

      try {
        streamController.enqueue(
          encodeEvent({
            type: "meta",
            toolsUsed: routed.toolsUsed,
            model: config.model,
            groundedData: routed.results,
          })
        );

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || !line.startsWith("data:")) continue;
            const dataStr = line.slice(5).trim();
            if (dataStr === "[DONE]") continue;

            let parsed;
            try {
              parsed = JSON.parse(dataStr);
            } catch {
              continue;
            }

            const deltaText = parsed?.choices?.[0]?.delta?.content;
            if (deltaText) {
              streamController.enqueue(
                encodeEvent({ type: "delta", text: deltaText })
              );
            }

            // Free models may omit usage metadata; capture safely when present
            if (parsed?.usage) {
              usageAvailable = true;
              promptTokens = parsed.usage.prompt_tokens ?? null;
              completionTokens = parsed.usage.completion_tokens ?? null;
              totalTokens = parsed.usage.total_tokens ?? null;
            }
          }
        }

        streamController.enqueue(
          encodeEvent({
            type: "done",
            usageAvailable,
            usage: { promptTokens, completionTokens, totalTokens },
            latencyMs: Date.now() - startedAt,
          })
        );
      } catch (err) {
        statusLabel = err?.name === "AbortError" ? "timeout" : "stream_error";
        errorCode = err?.name === "AbortError" ? "TIMEOUT" : "STREAM_ERROR";
        streamController.enqueue(
          encodeEvent({
            type: "error",
            message:
              err?.name === "AbortError"
                ? "Response stream timed out."
                : "Stream interrupted unexpectedly.",
          })
        );
      } finally {
        clearTimeout(timeout);
        try {
          await logAiUsage({
            ctx,
            model: config.model,
            promptSummary: message,
            toolsUsed: routed.toolsUsed,
            promptTokens,
            completionTokens,
            totalTokens,
            usageAvailable,
            status: statusLabel,
            latencyMs: Date.now() - startedAt,
            errorCode,
          });
        } catch (logErr) {
          console.error("[AI Usage Log Error]", logErr);
        }
        streamController.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
});
