import { useCallback, useEffect, useRef, useState } from "react";

import { parseCategoryParam } from "../config/categories";
import { Match } from "../types/football";
import { readPlayed } from "../utils/playedRecord";

const apiUrl = import.meta.env.VITE_API_URL;

/** Abort a match request that has not completed after this many milliseconds. */
const REQUEST_TIMEOUT_MS = 60_000;

/** The reason passed to `AbortController.abort` when the timer fires. */
const TIMEOUT_REASON = "timeout";

/**
 * The state of a match request.
 * - `loading`: a request is pending (the warm-up screen).
 * - `ready`: a match was received.
 * - `exhausted`: HTTP 404, no unplayed matches remain in the category.
 * - `network-error`: fetch failed with a TypeError, or the 60 second timeout fired.
 * - `server-error`: another non-OK HTTP status, or the body was not valid JSON.
 * - `unknown-category`: the category parameter is not offered on the home page. No request is sent.
 */
export type LoadState =
  | { status: "loading" }
  | { status: "ready"; match: Match }
  | { status: "exhausted" }
  | { status: "network-error" }
  | { status: "server-error" }
  | { status: "unknown-category" };

export interface MatchLoader {
  state: LoadState;
  /**
   * Requests a random unplayed match for the category in `rawParam`.
   * `rawParam` is the raw `category` URL parameter (`null` when absent), and
   * `parseCategoryParam` validates it here. Aborts any pending request.
   */
  load: (rawParam: string | null) => void;
  /** Repeats the last `load` call. Does nothing if `load` has never been called. */
  retry: () => void;
}

/**
 * Builds the random match URL. `category` is sent only for a real category label,
 * and `exclude` lists the match IDs already played in that category.
 */
function buildMatchUrl(label: string | null): string {
  const params = new URLSearchParams();

  if (label !== null) params.append("category", label);

  const played = readPlayed(label);
  if (played.length > 0) params.append("exclude", played.join(","));

  const query = params.toString();
  return query ? `${apiUrl}/matches/random?${query}` : `${apiUrl}/matches/random`;
}

/**
 * Turns a failed request into a state. A timeout or a `TypeError` from fetch
 * means the network failed. Anything else (such as a JSON syntax error) is a server error.
 */
function classifyFailure(error: unknown, signal: AbortSignal): LoadState {
  if (signal.reason === TIMEOUT_REASON || error instanceof TypeError) {
    return { status: "network-error" };
  }
  return { status: "server-error" };
}

/**
 * Fetches one match. Resolves to a state for every HTTP outcome, and rejects
 * only for network failures, aborts, and invalid JSON.
 */
async function requestMatch(url: string, signal: AbortSignal): Promise<LoadState> {
  const res = await fetch(url, { signal });

  if (res.status === 404) return { status: "exhausted" };
  if (!res.ok) return { status: "server-error" };

  const match = (await res.json()) as Match;
  return { status: "ready", match };
}

/**
 * Loads random matches for the Game Page.
 *
 * Each request has its own `AbortController`, which is kept in a ref. A new `load`
 * aborts the pending request. A 60 second timer aborts a slow request with the
 * reason "timeout". A response is applied only while its controller is still the
 * current one, so responses from superseded or unmounted requests are ignored.
 */
export function useMatchLoader(): MatchLoader {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const controllerRef = useRef<AbortController | null>(null);
  const lastParamRef = useRef<{ raw: string | null } | null>(null);

  // Aborts the pending request, if any, and forgets its controller.
  const abortCurrent = useCallback(() => {
    const controller = controllerRef.current;
    controllerRef.current = null;
    controller?.abort();
  }, []);

  const load = useCallback(
    (rawParam: string | null) => {
      lastParamRef.current = { raw: rawParam };
      abortCurrent();

      const parsed = parseCategoryParam(rawParam);
      if (!parsed.ok) {
        setState({ status: "unknown-category" });
        return;
      }

      const controller = new AbortController();
      controllerRef.current = controller;
      const timer = setTimeout(() => controller.abort(TIMEOUT_REASON), REQUEST_TIMEOUT_MS);
      setState({ status: "loading" });

      // Applies a result only when this request is still the current one.
      const settle = (next: LoadState) => {
        if (controllerRef.current !== controller) return;
        controllerRef.current = null;
        setState(next);
      };

      requestMatch(buildMatchUrl(parsed.label), controller.signal)
        .then(
          (next) => settle(next),
          (error: unknown) => settle(classifyFailure(error, controller.signal)),
        )
        .finally(() => clearTimeout(timer));
    },
    [abortCurrent],
  );

  const retry = useCallback(() => {
    const last = lastParamRef.current;
    if (last !== null) load(last.raw);
  }, [load]);

  // Abort any pending request when the component unmounts.
  useEffect(() => abortCurrent, [abortCurrent]);

  return { state, load, retry };
}
