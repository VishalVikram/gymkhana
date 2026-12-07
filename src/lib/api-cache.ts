import { NextResponse } from "next/server";

/**
 * Add cache headers to a JSON response.
 *
 * "no-cache" lets the browser keep a copy but forces it to check with the server on every
 * request. The old max-age=60 plus stale-while-revalidate=60 made the dashboard, plan list and
 * expense list show data up to two minutes old after an add, edit or delete.
 */
export function cachedJson<T>(data: T, init?: ResponseInit): NextResponse {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "private, no-cache, max-age=0, must-revalidate");
  return NextResponse.json(data, { ...init, headers });
}

/** No-cache JSON for frequently mutating dashboard payloads. */
export function noStoreJson<T>(data: T, init?: ResponseInit): NextResponse {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, max-age=0");
  return NextResponse.json(data, { ...init, headers });
}
