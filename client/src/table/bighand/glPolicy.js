// Pure WebGL capability profile and context-health checks for the big-pot cutscenes.
// No three.js or node:* imports so both browser bundles and Node unit tests can share it.

function defaultEnv() {
  return {
    coarse: !!(typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches),
    width: (typeof window !== 'undefined' && window.innerWidth) || 1024,
    height: (typeof window !== 'undefined' && window.innerHeight) || 768,
    ua: (typeof navigator !== 'undefined' && navigator.userAgent) || '',
    deviceMemory: (typeof navigator !== 'undefined' && Number(navigator.deviceMemory)) || 0,
    cores: (typeof navigator !== 'undefined' && Number(navigator.hardwareConcurrency)) || 0,
  };
}

export function isMobileEnv(env = defaultEnv()) {
  return Boolean(
    env.coarse
    || Math.min(env.width || 1024, env.height || 768) <= 600
    || /Android|iPhone|iPad|iPod|Mobile/i.test(env.ua || ''),
  );
}

/**
 * Pick WebGL renderer parameters matched to the device.
 * Mobile disables MSAA (alpha-compositing/VRAM hazards on Android Vulkan) and caps DPR,
 * while safe/software mode strips shadows and PMREM env convolution altogether.
 */
export function stageProfile({ safe = false, software = false, env = defaultEnv() } = {}) {
  const mobile = isMobileEnv(env);
  const lowMem = mobile && ((env.deviceMemory > 0 && env.deviceMemory <= 3) || (env.cores > 0 && env.cores <= 4));
  if (safe || software) {
    return {
      safe: true,
      mobile,
      antialias: false,
      powerPreference: 'low-power',
      maxDpr: 1,
      shadows: false,
      shadowSize: 0,
      pmrem: false,
      wordPx: 84,
      anisotropy: 1,
    };
  }
  if (mobile) {
    return {
      safe: false,
      mobile: true,
      antialias: false,
      powerPreference: 'default',
      maxDpr: lowMem ? 1.25 : 1.5,
      shadows: !lowMem,
      shadowSize: 768,
      pmrem: !lowMem,
      wordPx: 96,
      anisotropy: 2,
    };
  }
  return {
    safe: false,
    mobile: false,
    antialias: true,
    powerPreference: 'high-performance',
    maxDpr: 2,
    shadows: true,
    shadowSize: 1536,
    pmrem: true,
    wordPx: 150,
    anisotropy: 4,
  };
}

/**
 * Verify a WebGL context can still draw without calling readPixels
 * (anti-fingerprinting extensions can zero out readPixels on working canvases).
 */
export function contextHealthy(gl, { shaderFailed = false, expectSized = true } = {}) {
  if (!gl || shaderFailed) return false;
  if (typeof gl.isContextLost === 'function' && gl.isContextLost()) return false;
  if (expectSized && (!(gl.drawingBufferWidth > 0) || !(gl.drawingBufferHeight > 0))) return false;
  if (typeof gl.checkFramebufferStatus === 'function' && gl.FRAMEBUFFER !== undefined && gl.FRAMEBUFFER_COMPLETE !== undefined) {
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;
  }
  if (typeof gl.getError === 'function') {
    const oom = gl.OUT_OF_MEMORY ?? 0x0505;
    const lost = gl.CONTEXT_LOST_WEBGL ?? 0x9242;
    for (let i = 0; i < 8; i++) {
      const err = gl.getError();
      if (!err) break;
      if (err === oom || err === lost) return false;
    }
  }
  return true;
}
