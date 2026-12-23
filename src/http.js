// -----------------------------------------------------------------------------
// HTTP downloads from the Opendatasoft portal: a timeout on every request and
// a size cap on every body (the sandbox has 256 MB). A refused request (429,
// 5xx) simply waits for the next reading, a quarter of an hour later.
//
// `fetch` is injectable: the tests never touch the network.
// -----------------------------------------------------------------------------

export const USER_AGENT =
  'gladys-toulouse-meteo (+https://github.com/guim31/gladys-toulouse-meteo)';

export class HttpError extends Error {
  constructor(message, status = null) {
    super(message);
    this.status = status;
  }
}

/**
 * Host of a URL, for messages and logs: never the path nor the query string,
 * where some operators put a public key (`?apiKey=…`).
 */
export function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return 'unknown host';
  }
}

async function readCapped(response, url, maxBytes) {
  const declared = Number(response.headers?.get?.('content-length'));
  if (declared > maxBytes) {
    await response.body?.cancel?.().catch(() => {});
    throw new HttpError(`${hostOf(url)}: response too large (${declared} bytes)`);
  }
  if (!response.body?.getReader) {
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > maxBytes) {
      throw new HttpError(`${hostOf(url)}: response too large`);
    }
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new HttpError(`${hostOf(url)}: response too large`);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}

/** GET a body into memory. */
export async function getBuffer(fetchImpl, url, { timeoutMs = 20000, maxBytes = 20e6 } = {}) {
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const reason = err?.name === 'TimeoutError' ? 'timeout' : (err?.cause?.code ?? err?.message);
    throw new HttpError(`${hostOf(url)}: ${reason}`);
  }
  if (!response.ok) {
    await response.body?.cancel?.().catch(() => {});
    throw new HttpError(`${hostOf(url)}: HTTP ${response.status}`, response.status);
  }
  return readCapped(response, url, maxBytes);
}

/** Parses a JSON body, or says which host sent something else. */
export function parseJson(body, url) {
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    throw new HttpError(`${hostOf(url)}: invalid JSON`);
  }
}

/** GET a JSON document. */
export async function getJson(fetchImpl, url, options = {}) {
  return parseJson(await getBuffer(fetchImpl, url, options), url);
}
