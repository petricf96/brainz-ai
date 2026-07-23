export function calculateOutboxRetryDelayMs(attempts: number): number {
  if (attempts < 1) {
    return 5_000;
  }

  return Math.min(5_000 * 2 ** (attempts - 1), 300_000);
}
