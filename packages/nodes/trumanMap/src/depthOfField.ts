import { HalfFloatType, LinearFilter, PerspectiveCamera, Vector4, WebGLRenderTarget, type Scene, type WebGLRenderer } from "three";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

/** 预演景深参数：focus、sensorHeight 单位米；focalLength 是 35mm 等效焦距（毫米）。 */
export type DepthOfFieldSettings = {
  focus: number;
  fStop: number;
  focalLength: number;
  sensorHeight: number;
  maxblur: number;
};

/** 薄透镜弥散圆近似：换算 Bokeh 的 aperture 强度；越小光圈值、越长焦段、越近对焦，景深越浅。 */
export function getBokehAperture(fStop: number, focalLength: number, focus: number, sensorHeight: number): number {
  const focal = Math.max(0.001, focalLength / 1000);
  const distance = Math.max(0.1, focus);
  const height = Math.max(0.001, sensorHeight);
  return focal * focal / Math.max(0.000001, Math.max(1, fStop) * height * Math.max(0.01, distance - focal) * distance);
}

/**
 * 预览级景深：BokehPass 先取彩色与深度再虚化，OutputPass 负责色调映射与 sRGB 输出。
 * 渲染期间临时改写 renderer 的目标与自动清屏，结束后恢复，调用方继续按原视口绘制。
 */
export function createDepthOfField(renderer: WebGLRenderer, scene: Scene) {
  const pass = new BokehPass(scene, new PerspectiveCamera(), { focus: 1, aperture: 0.001, maxblur: 0.012 });
  const outputPass = new OutputPass();
  const colorTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true });
  const resultTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  const uniforms = pass.uniforms as Record<string, { value: number }>;

  function render(camera: PerspectiveCamera, settings: DepthOfFieldSettings) {
    const previousTarget = renderer.getRenderTarget();
    const previousAutoClear = renderer.autoClear;
    const previousOverride = scene.overrideMaterial;
    const previousBackground = scene.background;
    const viewport = renderer.getViewport(new Vector4());
    const scissor = renderer.getScissor(new Vector4());
    const scissorTest = renderer.getScissorTest();
    const pixelRatio = renderer.getPixelRatio();
    const width = Math.max(1, Math.round(viewport.z * pixelRatio));
    const height = Math.max(1, Math.round(viewport.w * pixelRatio));
    try {
      colorTarget.setSize(width, height);
      resultTarget.setSize(width, height);
      pass.camera = camera;
      pass.setSize(width, height);
      const focus = Math.max(0.1, settings.focus);
      uniforms.focus.value = focus;
      uniforms.aperture.value = getBokehAperture(settings.fStop, settings.focalLength, focus, settings.sensorHeight);
      uniforms.maxblur.value = Math.max(0.001, settings.maxblur);
      renderer.setRenderTarget(colorTarget);
      renderer.autoClear = true;
      renderer.render(scene, camera);
      // 深度通道要白底清屏（深度=1）；场景底色会让 BokehPass 的深度清屏变成有限深度。
      scene.background = null;
      pass.render(renderer, resultTarget, colorTarget, 0, false);
      outputPass.renderToScreen = true;
      outputPass.render(renderer, resultTarget, resultTarget, 0, false);
    } finally {
      scene.overrideMaterial = previousOverride;
      scene.background = previousBackground;
      renderer.autoClear = previousAutoClear;
      renderer.setRenderTarget(previousTarget);
      renderer.setViewport(viewport.x, viewport.y, viewport.z, viewport.w);
      renderer.setScissor(scissor.x, scissor.y, scissor.z, scissor.w);
      renderer.setScissorTest(scissorTest);
    }
  }

  function dispose() {
    pass.dispose();
    outputPass.dispose();
    colorTarget.dispose();
    resultTarget.dispose();
  }

  return { render, dispose };
}
