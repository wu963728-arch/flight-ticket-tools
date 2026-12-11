import "server-only";
import { createDuffelProvider } from "./duffel";
import { createFlightService } from "./service";

/** One service per server process, shared by the API routes. */
export const flightService = createFlightService({ provider: createDuffelProvider() });

/** Best-effort client id for rate limiting. Trust these headers only behind a proxy that sets them. */
export function clientId(headers: Headers): string {
  return (
    headers.get("x-real-ip") ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

export function toResponse({ status, body, headers }: { status: number; body: unknown; headers?: Record<string, string> }) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}
