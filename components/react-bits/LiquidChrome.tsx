'use client';

import { useEffect, useRef } from 'react';

/**
 * LiquidChrome (React Bits, JS-CSS) reescrito em WebGL puro, sem a dependência `ogl`.
 * Só desenha quando o card está visível na tela e sem `prefers-reduced-motion` (nesse caso fica um quadro parado).
 * `detail` vira o número de amostras por pixel (limitado a 2x2) e a resolução interna é reduzida para poupar GPU.
 */
interface LiquidChromeProps {
  color?: string;
  speed?: number;
  amplitude?: number;
  detail?: number;
  thickness?: number;
  interactive?: boolean;
  className?: string;
}

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;
const frag = (n: number) => `
precision mediump float;
uniform float uTime; uniform vec2 uRes; uniform vec3 uBase; uniform float uAmp; uniform float uThick; uniform vec2 uMouse;
vec4 img(vec2 frag){
  vec2 uv = (2.0*frag - uRes) / min(uRes.x, uRes.y);
  for (float i = 1.0; i < 10.0; i++) {
    uv.x += uAmp / i * cos(i * 2.5 * uv.y + uTime + uMouse.x * 2.0);
    uv.y += uAmp / i * cos(i * 1.5 * uv.x + uTime + uMouse.y * 2.0);
  }
  return vec4(uBase / abs(sin(uTime - uv.y - uv.x) / uThick + 0.0001), 1.0);
}
void main(){
  vec4 c = vec4(0.0);
  for (int a = 0; a < ${n}; a++) for (int b = 0; b < ${n}; b++)
    c += img(gl_FragCoord.xy + (vec2(float(a), float(b)) + 0.5) / ${n}.0 - 0.5);
  gl_FragColor = vec4(min(c.rgb / ${n * n}.0, vec3(1.0)), 1.0);
}`;

export default function LiquidChrome({
  color = '#ffffff', speed = 0.2, amplitude = 0.3, detail = 4, thickness = 1, interactive = true, className,
}: LiquidChromeProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag(Math.max(1, Math.min(2, Math.round(detail / 2))))));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const hex = color.replace('#', '');
    const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    gl.uniform3f(u('uBase'), rgb[0], rgb[1], rgb[2]);
    gl.uniform1f(u('uAmp'), amplitude);
    gl.uniform1f(u('uThick'), thickness);

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t0 = performance.now();
    let mx = 0, my = 0, raf = 0, visible = false;
    const SCALE = 0.35; // resolução interna baixa: o brilho é suave e o custo cai bastante

    const resize = () => {
      const w = Math.max(2, Math.round(canvas.clientWidth * SCALE));
      const h = Math.max(2, Math.round(canvas.clientHeight * SCALE));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(u('uRes'), w, h);
    };
    const draw = (now: number) => {
      resize();
      gl.uniform1f(u('uTime'), ((now - t0) / 1000) * speed);
      gl.uniform2f(u('uMouse'), mx, my);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (visible && !reduce) raf = requestAnimationFrame(draw);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(draw);
    });
    io.observe(canvas);
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = canvas.getBoundingClientRect();
      mx = (e.clientX - r.left) / r.width - 0.5;
      my = 0.5 - (e.clientY - r.top) / r.height;
    };
    const parent = canvas.parentElement;
    if (interactive) parent?.addEventListener('pointermove', onMove);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      parent?.removeEventListener('pointermove', onMove);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [color, speed, amplitude, detail, thickness, interactive]);

  return <canvas ref={ref} aria-hidden="true" className={`absolute inset-0 size-full ${className ?? ''}`} />;
}
