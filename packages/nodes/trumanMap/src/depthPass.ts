import { DepthTexture, NearestFilter, ShaderMaterial, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer } from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

// Decode the hardware depth buffer, then map the focus plane to middle grey.
// The UV transform matches cameraOptics. Do not apply blur, tone mapping or sRGB.
export const depthFragment = `
  varying vec2 vUv;
  uniform highp sampler2D depthMap;
  uniform float zNear, zFar, anchor, distortion, aspect;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    vec2 q = vec2(p.x * aspect, p.y);
    vec2 uv = 0.5 + 0.5 * p * (1.0 + distortion * dot(q,q) / (aspect * aspect + 1.0));
    float shade = 0.0;
    if (all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)))) {
      float raw = texture2D(depthMap, uv).r;
      float z = zNear * zFar / (zNear + (1.0 - raw) * (zFar - zNear));
      if (raw < 1.0) shade = anchor / (anchor + z);
    }
    gl_FragColor = vec4(vec3(shade), 1.0);
  }
`;

export function drawDepth(renderer: WebGLRenderer, camera: PerspectiveCamera, width: number, height: number,
  anchor: number, distortion: number, drawScene: () => void) {
  const previous = renderer.getRenderTarget();
  const target = new WebGLRenderTarget(width, height);
  const texture = new DepthTexture(width, height);
  texture.minFilter = texture.magFilter = NearestFilter;
  target.depthTexture = texture;
  const material = new ShaderMaterial({
    uniforms: { depthMap: { value: texture }, zNear: { value: camera.near }, zFar: { value: camera.far },
      anchor: { value: Math.max(camera.near, anchor) }, distortion: { value: distortion }, aspect: { value: width / height } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }",
    fragmentShader: depthFragment, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new FullScreenQuad(material);
  try {
    renderer.setRenderTarget(target);
    renderer.clear();
    drawScene();
    renderer.setRenderTarget(null);
    quad.render(renderer);
  } finally {
    renderer.setRenderTarget(previous);
    quad.dispose();
    material.dispose();
    target.dispose();
  }
}
