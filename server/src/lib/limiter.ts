// A tiny concurrency limiter (semaphore): at most `max` tasks run at once, the rest wait in a queue.
// This is what keeps a list of 300 titles from firing 300 simultaneous TMDB requests (which once froze the Pi).
export class ConcurrencyLimiter {
  private active = 0;
  private readonly queue: (() => void)[] = [];

  constructor(private readonly max: number) {
    if (max < 1) throw new Error('max must be at least 1');
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) await new Promise<void>((resolve) => this.queue.push(resolve));
    this.active++;
    try {
      return await task();
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }

  get pending(): number {
    return this.queue.length;
  }

  get running(): number {
    return this.active;
  }
}
