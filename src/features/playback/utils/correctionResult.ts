// --------------------------------------------------------------------------
// Pure mapping of POST /song/:id/correct outcomes (status + body) onto the
// CorrectionResult the UI switches on. Dependency-free and unit-tested;
// correctSong() in api/playbackApi.ts is the thin axios wrapper around it.
// --------------------------------------------------------------------------

import type { CorrectionResult } from "../types";

function bodyMessage(data: unknown, fallback: string): string {
  if (typeof data === "object" && data !== null && "message" in data) {
    const message = (data as { message?: unknown }).message;
    if (typeof message === "string" && message.length > 0) return message;
  }
  return fallback;
}

function bodyString(data: unknown, field: string): string {
  if (typeof data === "object" && data !== null && field in data) {
    const value = (data as Record<string, unknown>)[field];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return "";
}

/**
 * Map a correction response by HTTP status. Throws on a malformed job body
 * or an unexpected status — correctSong lets those propagate like any other
 * request error.
 */
export function mapCorrectionResult(
  status: number,
  data: unknown,
): CorrectionResult {
  switch (status) {
    case 200:
      return { kind: "unchanged" };
    case 201: {
      const jobId = bodyString(data, "jobId");
      if (!jobId) {
        throw new Error("Correction accepted but no jobId was returned");
      }
      return { kind: "job", jobId };
    }
    case 400:
      return {
        kind: "invalid",
        message: bodyMessage(data, "That doesn't look like a YouTube link."),
      };
    case 404:
      return { kind: "notFound" };
    case 409:
      return {
        kind: "conflict",
        existingSongId: bodyString(data, "existingSongId"),
        message: bodyMessage(data, "Another song already uses this video."),
      };
    default:
      throw new Error(`Unexpected correction status: ${status}`);
  }
}
