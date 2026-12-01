// Tier B: plays a stacked-alpha H.264 clip (colour on top, matte below, keyed offline) on a <canvas> with WebGL.
// No chroma key runs in the page; the shader only recombines the two halves. Nothing is drawn while no clip plays.

const VS = `attribute vec2 p; varying vec2 vUv; void main() { vUv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
const FS = `precision mediump float;
uniform sampler2D uTex; uniform float uHalf; varying vec2 vUv;
void main() {
  vec3 rgb = texture2D(uTex, vec2(vUv.x, min(vUv.y * .5, uHalf))).rgb;
  float a = texture2D(uTex, vec2(vUv.x, max(.5 + vUv.y * .5, 1. - uHalf))).g;
  gl_FragColor = vec4(min(rgb, vec3(a)), a);
}`;

export function createAlphaVideo(canvas, { onLost } = {}) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const uHalf = gl.getUniformLocation(prog, 'uHalf');
  let video = null, handle = 0, lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; stop(); onLost?.(); });

  function draw() {
    if (!video || lost) return;
    if (video.readyState >= 2) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(uHalf, 0.5 - 0.5 / video.videoHeight);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    handle = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(draw) : requestAnimationFrame(draw);
  }
  function stop() {
    if (video) {
      if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(handle); else cancelAnimationFrame(handle);
      video.pause();
    }
    video = null;
    if (!lost) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  }
  return {
    /** Resolves when the first frame is on the canvas; rejects when the clip will not play (clips are then off). */
    async play(v, { loop = false } = {}) {
      stop();
      video = v;
      v.loop = loop;
      v.muted = true;
      v.playsInline = true;
      await v.play();
      draw();
    },
    stop,
    get lost() { return lost; },
  };
}
