import { jsonOk } from "@/lib/api";

export async function GET() {
  return jsonOk({
    ok: true,
    service: "opervia",
    timestamp: new Date().toISOString(),
  });
}
