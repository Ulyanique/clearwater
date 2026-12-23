export function lifecycle() {
  const controller = new AbortController();
  const cleanup: (() => void)[] = [];
  function own<T extends { dispose(): void }>(resource: T) {
    cleanup.push(() => resource.dispose());
    return resource;
  }
  function dispose() {
    controller.abort();
    while (cleanup.length) cleanup.pop()!();
  }
  return { signal: controller.signal, own, dispose };
}
