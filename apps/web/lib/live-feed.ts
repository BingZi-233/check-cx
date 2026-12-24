const MAX_CONNECTIONS = 100;
const POLL_INTERVAL_MS = 3000;

export function createLiveFeed(readRevision: () => Promise<string>) {
  const listeners = new Set<(revision: string) => void>();
  const encoder = new TextEncoder();
  let last: string | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let polling = false;

  async function poll() {
    if (polling) return;
    polling = true;
    try {
      const revision = await readRevision();
      if (!listeners.size) return;
      const changed = last !== undefined && last !== revision;
      last = revision;
      if (changed) {
        for (const send of listeners) send(revision);
      }
    } catch {
      // 数据库暂时不可用时保留上次版本，下一次轮询重试。
    } finally {
      polling = false;
    }
  }

  function subscribe(signal: AbortSignal) {
    if (listeners.size >= MAX_CONNECTIONS || signal.aborted) return null;
    let unsubscribe: () => void;
    return new ReadableStream<Uint8Array>({
      start(controller) {
        function send(revision: string) {
          try {
            controller.enqueue(encoder.encode(`data: ${revision}\n\n`));
          } catch (error) {
            unsubscribe();
            controller.error(error);
          }
        }
        unsubscribe = () => {
          if (!listeners.delete(send)) return;
          signal.removeEventListener("abort", close);
          if (!listeners.size) {
            clearInterval(timer);
            timer = undefined;
            last = undefined;
          }
        };
        function close() {
          unsubscribe();
          controller.close();
        }
        signal.addEventListener("abort", close, { once: true });
        listeners.add(send);
        try {
          // 立即发送注释帧，让代理与 Next 马上刷新响应头，EventSource 才能触发 open。
          controller.enqueue(encoder.encode(": connected\n\n"));
        } catch (error) {
          unsubscribe();
          controller.error(error);
          return;
        }
        if (!timer) {
          void poll();
          timer = setInterval(poll, POLL_INTERVAL_MS);
        }
      },
      cancel() {
        unsubscribe();
      },
    });
  }

  return {
    subscribe,
    get full() {
      return listeners.size >= MAX_CONNECTIONS;
    },
  };
}
