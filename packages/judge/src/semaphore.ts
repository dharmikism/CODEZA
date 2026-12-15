/** Counting semaphore. A released slot is handed straight to the next waiter, so `active` never exceeds `limit`. */
export class Semaphore {
  private queue: (() => void)[] = [];
  private active = 0;
  constructor(private readonly limit: number) {}

  get pending() {
    return this.queue.length;
  }

  get running() {
    return this.active;
  }

  async use<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) {
      await new Promise<void>((resolve) => this.queue.push(resolve)); // slot handed over by the releaser
    } else {
      this.active++;
    }
    try {
      return await fn();
    } finally {
      const next = this.queue.shift();
      if (next) next();
      else this.active--;
    }
  }
}
