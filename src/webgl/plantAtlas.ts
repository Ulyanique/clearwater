import { atlasWidth, atlasHeight, growCoast } from "../simulation/vegetation";
import type { resourceScope } from "./resources";
export function plantAtlas(
  gl: WebGL2RenderingContext,
  scope: ReturnType<typeof resourceScope>,
) {
  let atlas: WebGLTexture | undefined;
  return function plants() {
    if (!atlas) {
      atlas = scope.tex(atlasWidth, atlasHeight, gl.SRGB8_ALPHA8, {
        mip: true,
      });
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        atlasWidth,
        atlasHeight,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        growCoast(),
      );
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    return atlas;
  };
}
