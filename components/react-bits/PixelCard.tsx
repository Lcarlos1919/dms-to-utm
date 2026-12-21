"use client";

/**
 * Pixel Card (React Bits), recriado fielmente: grade de pixels em canvas que surge no hover/foco
 * e some ao sair. As cores vêm por props para seguir a paleta GeoMarkBR.
 */
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

class Pixel {
  width: number;
  height: number;
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  color: string;
  speed: number;
  size = 0;
  sizeStep = Math.random() * 0.4;
  minSize = 0.5;
  maxSizeInteger = 2;
  maxSize: number;
  delay: number;
  counter = 0;
  counterStep: number;
  isIdle = false;
  isReverse = false;
  isShimmer = false;

  constructor(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    speed: number,
    delay: number,
  ) {
    this.width = canvas.width;
    this.height = canvas.height;
    this.ctx = ctx;
    this.x = x;
    this.y = y;
    this.color = color;
    this.speed = (0.1 + Math.random() * 0.8) * speed;
    this.maxSize =
      this.minSize + Math.random() * (this.maxSizeInteger - this.minSize);
    this.delay = delay;
    this.counterStep = Math.random() * 4 + (this.width + this.height) * 0.01;
  }

  draw() {
    const offset = this.maxSizeInteger * 0.5 - this.size * 0.5;
    this.ctx.fillStyle = this.color;
    this.ctx.fillRect(this.x + offset, this.y + offset, this.size, this.size);
  }

  appear() {
    this.isIdle = false;
    if (this.counter <= this.delay) {
      this.counter += this.counterStep;
      return;
    }
    if (this.size >= this.maxSize) this.isShimmer = true;
    if (this.isShimmer) this.shimmer();
    else this.size += this.sizeStep;
    this.draw();
  }

  disappear() {
    this.isShimmer = false;
    this.counter = 0;
    if (this.size <= 0) {
      this.isIdle = true;
      return;
    }
    this.size -= 0.1;
    this.draw();
  }

  shimmer() {
    if (this.size >= this.maxSize) this.isReverse = true;
    else if (this.size <= this.minSize) this.isReverse = false;
    this.size += this.isReverse ? -this.speed : this.speed;
  }
}

export type PixelCardProps = {
  /** Cores dos pixels separadas por vírgula (hex). */
  colors?: string;
  gap?: number;
  speed?: number;
  className?: string;
  children?: ReactNode;
};

export default function PixelCard({
  colors = "#4fb35f,#86efac,#4f7cff",
  gap = 6,
  speed = 35,
  className,
  children,
}: PixelCardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pixelsRef = useRef<Pixel[]>([]);
  const rafRef = useRef(0);
  const reducedRef = useRef(false);

  const init = useCallback(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const rect = container.getBoundingClientRect();
    const width = Math.floor(rect.width);
    const height = Math.floor(rect.height);
    const ctx = canvas.getContext("2d");
    if (!ctx || !width || !height) return;
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const palette = colors.split(",");
    const pxSpeed = reducedRef.current ? 0 : speed * 0.001;
    const pixels: Pixel[] = [];
    for (let x = 0; x < width; x += gap) {
      for (let y = 0; y < height; y += gap) {
        const color = palette[Math.floor(Math.random() * palette.length)];
        const dx = x - width / 2;
        const dy = y - height / 2;
        const delay = reducedRef.current ? 0 : Math.sqrt(dx * dx + dy * dy);
        pixels.push(new Pixel(canvas, ctx, x, y, color, pxSpeed, delay));
      }
    }
    pixelsRef.current = pixels;
  }, [colors, gap, speed]);

  const animate = useCallback((mode: "appear" | "disappear") => {
    cancelAnimationFrame(rafRef.current);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const step = () => {
      rafRef.current = requestAnimationFrame(step);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let allIdle = true;
      for (const pixel of pixelsRef.current) {
        pixel[mode]();
        if (!pixel.isIdle) allIdle = false;
      }
      if (allIdle) cancelAnimationFrame(rafRef.current);
    };
    rafRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    reducedRef.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    init();
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(init);
    observer.observe(container);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafRef.current);
    };
  }, [init]);

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => animate("appear")}
      onMouseLeave={() => animate("disappear")}
      onFocus={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) animate("appear");
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) animate("disappear");
      }}
      className={cn("relative isolate overflow-hidden", className)}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 block h-full w-full"
      />
      {children}
    </div>
  );
}
