/**
 * Simple FIFO async mutex ensuring `llama.rn` `LlamaContext.completion()`
 * never executes Chat and Correction concurrently on the same C++ context.
 */
export class AsyncMutex {
  private tail: Promise<void> = Promise.resolve();

  runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const result = this.tail.then(() => task());
    this.tail = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }
}
