export const CATALOG_USER_AGENT = "IronMacro/0.1 (catalog ingestion)";

const RETRY_DELAYS_MS = [500, 1000, 2000, 4000];

export async function fetchWithRetry(
  url: string,
  fetchImpl: typeof fetch = fetch,
  accept = "application/json",
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        headers: { Accept: accept, "User-Agent": CATALOG_USER_AGENT },
      });
    } catch (error) {
      lastError = error;
      if (attempt === RETRY_DELAYS_MS.length) break;
      await delay(RETRY_DELAYS_MS[attempt]);
      continue;
    }

    if (response.ok) return response;
    lastError = new Error(`${response.status} ${response.statusText} for ${url}`);
    await response.body?.cancel();
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt === RETRY_DELAYS_MS.length) throw lastError;
    await delay(RETRY_DELAYS_MS[attempt]);
  }

  throw lastError instanceof Error ? lastError : new Error(`Request failed for ${url}`);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
