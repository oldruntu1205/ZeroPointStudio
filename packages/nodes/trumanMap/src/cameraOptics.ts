import { HalfFloatType, LinearFilter, PerspectiveCamera, ShaderMaterial, Vector4, WebGLRenderTarget, type Scene, type WebGLRenderer } from "three";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

/** 预演景深参数：focus、sensorHeight 单位米；focalLength 是 35mm 等效焦距（毫米）。 */
export type DepthOfFieldSettings = {
  focus: number;
  fStop: number;
  focalLength: number;
  sensorHeight: number;
  maxblur: number;
};
export type CameraOpticsSettings = {
  depthOfField?: DepthOfFieldSettings;
  /** 径向畸变：正值桶形，负值枕形，0 为关闭；超出源画面的边缘为黑色。 */
  distortion?: number;
};

/** 薄透镜弥散圆近似：换算 Bokeh 的 aperture 强度；越小光圈值、越长焦段、越近对焦，景深越浅。 */
export function getBokehAperture(fStop: number, focalLength: number, focus: number, sensorHeight: number): number {
  const focal = Math.max(0.001, focalLength / 1000);
  const distance = Math.max(0.1, focus);
  const height = Math.max(0.001, sensorHeight);
  return focal * focal / Math.max(0.000001, Math.max(1, fStop) * height * Math.max(0.01, distance - focal) * distance);
}

const distortionVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const distortionFragmentShader = `
  uniform sampler2D tDiffuse;
  uniform float distortion;
  uniform float aspect;
  varying vec2 vUv;
  void main() {
    vec2 point = vUv * 2.0 - 1.0;
    point.x *= aspect;
    float radius = length(point) / sqrt(aspect * aspect + 1.0);
    point *= 1.0 + distortion * radius * radius;
    point.x /= aspect;
    vec2 source = point * 0.5 + 0.5;
    if (source.x < 0.0 || source.x > 1.0 || source.y < 0.0 || source.y > 1.0) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    } else {
      gl_FragColor = texture2D(tDiffuse, source);
    }
  }
`;

/**
 * 预览级镜头后处理：可选 BokehPass 景深、径向畸变，OutputPass 负责色调映射与 sRGB 输出。
 * 渲染期间临时改写 renderer 的目标与自动清屏，结束后恢复，调用方继续按原视口绘制。
 */
export function createCameraOptics(renderer: WebGLRenderer, scene: Scene) {
  const pass = new BokehPass(scene, new PerspectiveCamera(), { focus: 1, aperture: 0.001, maxblur: 0.012 });
  const outputPass = new OutputPass();
  const colorTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true });
  const dofTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  const distortedTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  const distortionMaterial = new ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, distortion: { value: 0 }, aspect: { value: 1 } },
    vertexShader: distortionVertexShader,
    fragmentShader: distortionFragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  const distortionQuad = new FullScreenQuad(distortionMaterial);
  const uniforms = pass.uniforms as Record<string, { value: number }>;

  function render(camera: PerspectiveCamera, settings: CameraOpticsSettings) {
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
    const distortion = settings.distortion ?? 0;
    const useDistortion = Math.abs(distortion) > 0.0001;
    try {
      colorTarget.setSize(width, height);
      renderer.setRenderTarget(colorTarget);
      renderer.autoClear = true;
      renderer.render(scene, camera);
      let source = colorTarget;
      if (settings.depthOfField) {
        const depthOfField = settings.depthOfField;
        dofTarget.setSize(width, height);
        pass.camera = camera;
        pass.setSize(width, height);
        const focus = Math.max(0.1, depthOfField.focus);
        uniforms.focus.value = focus;
        uniforms.aperture.value = getBokehAperture(depthOfField.fStop, depthOfField.focalLength, focus, depthOfField.sensorHeight);
        uniforms.maxblur.value = Math.max(0.001, depthOfField.maxblur);
        // 深度通道要白底清屏（深度=1）；场景底色会让 BokehPass 的深度清屏变成有限深度。
        scene.background = null;
        pass.render(renderer, dofTarget, colorTarget, 0, false);
        scene.background = previousBackground;
        source = dofTarget;
      }
      if (useDistortion) {
        distortedTarget.setSize(width, height);
        distortionMaterial.uniforms.tDiffuse.value = source.texture;
        distortionMaterial.uniforms.distortion.value = distortion;
        distortionMaterial.uniforms.aspect.value = width / height;
        renderer.setRenderTarget(distortedTarget);
        renderer.autoClear = false;
        distortionQuad.render(renderer);
        source = distortedTarget;
      }
      outputPass.renderToScreen = true;
      outputPass.render(renderer, source, source, 0, false);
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
    dofTarget.dispose();
    distortedTarget.dispose();
    distortionMaterial.dispose();
    distortionQuad.dispose();
  }

  return { render, dispose };
}
