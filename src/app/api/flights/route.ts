import { clientId, flightService, toResponse } from "@/lib/flights/server";

// Duffel searches airlines live and can take longer per date pair than the
// old Amadeus endpoint did; give the up-to-9-pair auto search enough room.
export const maxDuration = 90;

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 5000) return toResponse({ status: 413, body: { message: "查詢內容過大。" } });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return toResponse({ status: 400, body: { message: "查詢格式錯誤。" } });
  }
  return toResponse(await flightService.searchFlights(body, clientId(request.headers)));
}
