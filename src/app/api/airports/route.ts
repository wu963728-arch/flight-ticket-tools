import type { NextRequest } from "next/server";
import { flightService, toResponse } from "@/lib/flights/server";

export async function GET(request: NextRequest) {
  return toResponse(await flightService.searchAirports(request.nextUrl.searchParams.get("keyword")));
}
