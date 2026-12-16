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
  function fail(error: unknown) {
    resources.dispose();
    send({ type: "failed", message: String(error) });
  }
  canvas.addEventListener(
    "webglcontextlost",
    () => fail("Worker context lost"),
    { signal: resources.signal },
  );
  function draw(frame: Frame) {
    try {
      if (!engine.draw(frame)) {
        setTimeout(() => draw(frame), 16);
        return;
      }
      const bitmap = canvas.transferToImageBitmap();
      function deliver() {
        if (engine.available()) send({ type: "frame", bitmap }, [bitmap]);
        else setTimeout(deliver, 4);
      }
      deliver();
    } catch (error) {
      fail(error);
    }
  }
  return async (
    request: { frame: Frame } | { config: Settings; bed: string },
  ) => {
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
      const image = await createImageBitmap(await (await fetch(bed)).blob());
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
      image.close();
      gl.generateMipmap(gl.TEXTURE_2D);
      send({ type: "ready" });
    } catch (error) {
      fail(error);
    }
  };
}
