export function loadBed(
  gl: WebGL2RenderingContext,
  texture: WebGLTexture,
  src: string,
  signal: AbortSignal,
  ready: () => void,
  fail: (message: string) => void,
) {
  const image = new Image();
  image.addEventListener(
    "load",
    () => {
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
      gl.generateMipmap(gl.TEXTURE_2D);
      ready();
    },
    { signal },
  );
  image.addEventListener(
    "error",
    () => fail("Could not decode the pebble texture."),
    { signal },
  );
  image.src = src;
}
