import { createEngine } from "./engine";
import type { Frame, Settings } from "./contracts";
import { lifecycle } from "./lifecycle";
import type { Reply } from "./workerClient";
export function workerRenderer(
  send: (reply: Reply, transfer?: Transferable[]) => void,
) {
  const resources = lifecycle();
  const canvas = new OffscreenCanvas(1, 1);
  let engine: ReturnType<typeof createEngine>;
  // The client permits only one outstanding frame. Until transfer succeeds,
  // its bitmap and retry timer belong to this render session.
  let pending: ImageBitmap | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  function fail(error: unknown) {
    if (resources.signal.aborted) return;
    clearTimeout(retry);
    pending?.close();
    pending = undefined;
    resources.dispose();
    send({ type: "failed", message: String(error) });
  }
  canvas.addEventListener(
    "webglcontextlost",
    () => fail("Worker context lost"),
    { signal: resources.signal },
  );
  function deliver() {
    try {
      if (!engine.available()) {
        retry = setTimeout(deliver, 4);
        return;
      }
      send({ type: "frame", bitmap: pending! }, [pending!]);
      pending = undefined;
    } catch (error) {
      fail(error);
    }
  }
  function draw(frame: Frame) {
    try {
      if (!engine.draw(frame)) {
        retry = setTimeout(() => draw(frame), 16);
        return;
      }
      pending = canvas.transferToImageBitmap();
      deliver();
    } catch (error) {
      fail(error);
    }
  }
  return async (
    request: { frame: Frame } | { config: Settings; bed: string },
  ) => {
    if (resources.signal.aborted) return;
    if ("frame" in request) return draw(request.frame);
    try {
      const { config, bed } = request;
      engine = createEngine(
        canvas,
        config,
        {
          optics: [],
          status: (message, rocks) => send({ type: "status", message, rocks }),
          sound: (data) => send({ type: "sound", data }),
          stats: (...data) => send({ type: "stats", data }),
        },
        resources,
      );
      const { gl, texture } = engine;
      const image = await createImageBitmap(
        await (await fetch(bed, { signal: resources.signal })).blob(),
      );
      try {
        if (resources.signal.aborted) return;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          image,
        );
      } finally {
        image.close();
      }
      gl.generateMipmap(gl.TEXTURE_2D);
      send({ type: "ready" });
    } catch (error) {
      fail(error);
    }
  };
}
