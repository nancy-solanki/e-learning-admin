import axios from 'axios';

export function createIdempotencyKey(): string {
  return crypto.randomUUID();
}

/** Retry an idempotent management request once when its response times out. */
export async function withIdempotencyRetry<T>(
  send: (key: string) => Promise<T>,
): Promise<T> {
  const key = createIdempotencyKey();
  try {
    return await send(key);
  } catch (error) {
    if (!isTimeout(error)) throw error;
    return send(key);
  }
}

function isTimeout(error: unknown): boolean {
  return (
    axios.isAxiosError(error) &&
    !error.response &&
    (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')
  );
}
