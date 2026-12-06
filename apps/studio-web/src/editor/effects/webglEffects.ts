import type { DocumentEffect } from '@pxlb/document'
import { applySingleEffectCpu, type EffectApplyOptions } from './effectKernels'

export type EffectBackend = 'webgl2' | 'cpu'

interface WebGlPipelineResources {
  readonly gl: WebGL2RenderingContext
  readonly canvas: HTMLCanvasElement
  readonly maxTextureSize: number
  readonly program: WebGLProgram
  readonly quadBuffer: WebGLBuffer
  readonly texture: WebGLTexture
}

let cachedResources: WebGlPipelineResources | null = null
let probedWebGlSupport: boolean | null = null

export function resetWebGlEffectResources(): void {
  if (cachedResources !== null) {
    try {
      const { gl, texture, quadBuffer, program } = cachedResources
      if (!gl.isContextLost()) {
        gl.deleteTexture(texture)
        gl.deleteBuffer(quadBuffer)
        gl.deleteProgram(program)
      }
    } catch {
      // Ignore cleanup errors on lost contexts
    }
    cachedResources = null
  }
  probedWebGlSupport = null
}

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`

const FRAG_SRC = `#version 300 es
precision mediump float;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform vec3 uColor;
uniform vec3 uSecondColor;
uniform float uRadius;
uniform float uIntensity;
uniform float uOpacity;
uniform float uSpread;
uniform float uThreshold;
uniform float uChromatic;
uniform vec2 uAngleDir;
uniform int uFalloff; // 0 = linear, 1 = exponential, 2 = inverse-square, 3 = stepped
uniform int uMode; // 0 = glow, 1 = bloom, 2 = chromatic-glow
in vec2 vUv;
out vec4 fragColor;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float evalFalloff(float tNorm) {
  float t = clamp(tNorm, 0.0, 1.0);
  if (t <= 0.001) return 0.0;
  float d = 1.0 - t;
  if (uFalloff == 1) {
    float base = exp(-3.4);
    return max(0.0, (exp(-3.4 * d) - base) / (1.0 - base));
  }
  if (uFalloff == 2) {
    return max(0.0, 1.0 / (1.0 + 11.0 * d * d) - 1.0 / 12.0) * (12.0 / 11.0);
  }
  if (uFalloff == 3) {
    if (t >= 0.67) return 1.0;
    if (t >= 0.34) return 0.58;
    if (t > 0.04) return 0.25;
    return 0.0;
  }
  return t;
}

void main() {
  vec4 base = texture(uTex, vUv);
  int rad = int(clamp(uRadius, 1.0, 14.0));
  vec4 acc = vec4(0.0);
  float wSum = 0.0;

  if (uMode == 2) {
    vec2 shift = uAngleDir * uChromatic * uTexel;
    int stepSize = rad <= 8 ? 1 : 2;
    for (int y = -rad; y <= rad; y += stepSize) {
      for (int x = -rad; x <= rad; x += stepSize) {
        vec2 off = vec2(float(x), float(y)) * uTexel;
        float w = exp(-float(x * x + y * y) / max(1.0, uRadius * uRadius * 0.45));
        float aR = texture(uTex, clamp(vUv + off + shift, 0.0, 1.0)).a;
        float aG = texture(uTex, clamp(vUv + off, 0.0, 1.0)).a;
        float aB = texture(uTex, clamp(vUv + off - shift, 0.0, 1.0)).a;
        acc.r += aR * mix(1.0, uSecondColor.r, 0.65) * w;
        acc.g += aG * mix(uColor.g, uSecondColor.g, 0.5) * w;
        acc.b += aB * mix(1.0, uColor.b, 0.65) * w;
        acc.a += max(max(aR, aG), aB) * w;
        wSum += w;
      }
    }
    vec4 glow = acc / max(0.001, wSum);
    float gA = clamp(glow.a * uIntensity * uOpacity * 0.72, 0.0, 1.0);
    vec3 straightRgb = clamp(glow.rgb / max(0.001, glow.a), 0.0, 1.0);
    vec3 outRgb = base.a < 0.01 ? straightRgb : clamp(base.rgb + straightRgb * gA, 0.0, 1.0);
    float outA = clamp(base.a + gA * (1.0 - base.a), 0.0, 1.0);
    fragColor = vec4(outRgb, outA);
    return;
  }

  for (int y = -rad; y <= rad; y += 1) {
    for (int x = -rad; x <= rad; x += 1) {
      vec2 uv = clamp(vUv + vec2(float(x), float(y)) * uTexel, 0.0, 1.0);
      vec4 s = texture(uTex, uv);
      float w = exp(-float(x * x + y * y) / max(1.0, uRadius * uRadius * 0.42));
      if (uMode == 1) {
        float lum = luma(s.rgb);
        float ex = clamp((lum - uThreshold) / max(0.01, 1.0 - uThreshold), 0.0, 1.0) * s.a;
        acc.rgb += mix(s.rgb, uColor, 0.35) * ex * w;
        acc.a += ex * w;
      } else {
        float lum = max(0.25, luma(s.rgb));
        float lumW = s.a * lum;
        acc.rgb += mix(s.rgb, uColor, 0.55) * lumW * w;
        acc.a += lumW * w;
      }
      wSum += w;
    }
  }
  vec4 glow = acc / max(0.001, wSum);
  float spreadBoost = uMode == 0 ? (1.0 + uSpread / 100.0) : 1.0;
  float alpha = clamp(evalFalloff(glow.a * spreadBoost) * uIntensity * uOpacity * (uMode == 1 ? 0.85 : 0.72), 0.0, 1.0);
  vec3 straightRgb = clamp(glow.rgb / max(0.001, glow.a), 0.0, 1.0);
  vec3 outRgb = base.a < 0.01 ? straightRgb : clamp(base.rgb + straightRgb * alpha, 0.0, 1.0);
  float outA = clamp(base.a + alpha * (1.0 - base.a), 0.0, 1.0);
  fragColor = vec4(outRgb, outA);
}`

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const sh = gl.createShader(type)
  if (!sh) return null
  gl.shaderSource(sh, source)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh)
    return null
  }
  return sh
}

function getWebGlResources(): WebGlPipelineResources | null {
  if (probedWebGlSupport === false) return null
  if (cachedResources !== null) {
    if (cachedResources.gl.isContextLost()) {
      cachedResources = null
    } else {
      return cachedResources
    }
  }
  if (typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined') {
    probedWebGlSupport = false
    return null
  }
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    })
    if (!gl) {
      probedWebGlSupport = false
      return null
    }
    const vert = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC)
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC)
    if (!vert || !frag) {
      if (vert) gl.deleteShader(vert)
      if (frag) gl.deleteShader(frag)
      probedWebGlSupport = false
      return null
    }
    const program = gl.createProgram()
    if (!program) {
      gl.deleteShader(vert)
      gl.deleteShader(frag)
      probedWebGlSupport = false
      return null
    }
    gl.attachShader(program, vert)
    gl.attachShader(program, frag)
    gl.linkProgram(program)
    gl.deleteShader(vert)
    gl.deleteShader(frag)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      probedWebGlSupport = false
      return null
    }
    const quadBuffer = gl.createBuffer()
    const texture = gl.createTexture()
    if (!quadBuffer || !texture) {
      if (quadBuffer) gl.deleteBuffer(quadBuffer)
      if (texture) gl.deleteTexture(texture)
      gl.deleteProgram(program)
      probedWebGlSupport = false
      return null
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 2048
    probedWebGlSupport = true
    cachedResources = { gl, canvas, maxTextureSize, program, quadBuffer, texture }
    return cachedResources
  } catch {
    probedWebGlSupport = false
    return null
  }
}

export function isWebGlEffectsSupported(): boolean {
  return getWebGlResources() !== null
}

function hexNorm(hex: string): readonly [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  const num = Number.parseInt(clean, 16)
  if (Number.isNaN(num)) return [1, 1, 1]
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255]
}

function tryWebGlPass(
  input: Uint8ClampedArray,
  width: number,
  height: number,
  effect: DocumentEffect,
): Uint8ClampedArray | null {
  if (
    effect.lightingMode !== 'smooth' ||
    effect.selectionOnly ||
    effect.blendMode !== 'add' ||
    (effect.type !== 'glow' && effect.type !== 'bloom' && effect.type !== 'chromatic-glow') ||
    effect.params.radius > 14 ||
    width * height < 64 * 64
  ) {
    return null
  }
  const res = getWebGlResources()
  if (!res) return null
  if (width > res.maxTextureSize || height > res.maxTextureSize) return null

  const { gl, canvas, program, quadBuffer, texture } = res
  if (gl.isContextLost()) {
    cachedResources = null
    return null
  }

  try {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    gl.viewport(0, 0, width, height)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array(input.buffer, input.byteOffset, input.byteLength),
    )

    gl.useProgram(program)
    const locPos = gl.getAttribLocation(program, 'aPos')
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer)
    gl.enableVertexAttribArray(locPos)
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0)

    const [r1, g1, b1] = hexNorm(effect.params.color)
    const [r2, g2, b2] = hexNorm(effect.params.secondColor ?? effect.params.color)
    const ang = ((effect.params.angle ?? 0) * Math.PI) / 180
    const falloffMode =
      effect.params.falloff === 'exponential'
        ? 1
        : effect.params.falloff === 'inverse-square'
          ? 2
          : effect.params.falloff === 'stepped'
            ? 3
            : 0
    gl.uniform1i(gl.getUniformLocation(program, 'uTex'), 0)
    gl.uniform2f(gl.getUniformLocation(program, 'uTexel'), 1 / width, 1 / height)
    gl.uniform3f(gl.getUniformLocation(program, 'uColor'), r1, g1, b1)
    gl.uniform3f(gl.getUniformLocation(program, 'uSecondColor'), r2, g2, b2)
    gl.uniform1f(gl.getUniformLocation(program, 'uRadius'), Math.max(1, effect.params.radius))
    gl.uniform1f(gl.getUniformLocation(program, 'uIntensity'), effect.params.intensity / 100)
    gl.uniform1f(gl.getUniformLocation(program, 'uOpacity'), effect.params.opacity / 100)
    gl.uniform1f(gl.getUniformLocation(program, 'uSpread'), effect.params.spread ?? 0)
    gl.uniform1f(gl.getUniformLocation(program, 'uThreshold'), (effect.params.threshold ?? 175) / 255)
    gl.uniform1f(gl.getUniformLocation(program, 'uChromatic'), effect.params.chromatic ?? 3)
    gl.uniform2f(gl.getUniformLocation(program, 'uAngleDir'), Math.cos(ang), Math.sin(ang))
    gl.uniform1i(gl.getUniformLocation(program, 'uFalloff'), falloffMode)
    gl.uniform1i(
      gl.getUniformLocation(program, 'uMode'),
      effect.type === 'bloom' ? 1 : effect.type === 'chromatic-glow' ? 2 : 0,
    )

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    const out = new Uint8Array(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, out)
    return new Uint8ClampedArray(out)
  } catch {
    return null
  }
}

export interface EffectPassResult {
  readonly pixels: Uint8ClampedArray
  readonly backend: EffectBackend
}

export function applySingleEffectWithFallback(
  input: Uint8ClampedArray,
  width: number,
  height: number,
  effect: DocumentEffect,
  options: EffectApplyOptions & { readonly forceCpu?: boolean } = {},
): EffectPassResult {
  if (!effect.enabled || width <= 0 || height <= 0) {
    return { pixels: input, backend: 'cpu' }
  }
  if (!options.forceCpu && options.quality !== 'draft') {
    const gpuOut = tryWebGlPass(input, width, height, effect)
    if (gpuOut !== null) {
      return { pixels: gpuOut, backend: 'webgl2' }
    }
  }
  return {
    pixels: applySingleEffectCpu(input, width, height, effect, options),
    backend: 'cpu',
  }
}
