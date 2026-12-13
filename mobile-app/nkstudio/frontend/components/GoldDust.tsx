"use client";

import { useEffect, useRef } from "react";

/** Slow drifting gold dust / bokeh over the hero. Pauses off-screen and respects reduced motion. */
export default function GoldDust() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = true;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    type P = { x: number; y: number; r: number; vx: number; vy: number; a: number; tw: number; bokeh: boolean };
    let parts: P[] = [];

    const make = (): P => {
      const bokeh = Math.random() < 0.14;
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        r: bokeh ? 8 + Math.random() * 22 : 0.6 + Math.random() * 1.8,
        vx: (Math.random() - 0.5) * 0.15,
        vy: -0.08 - Math.random() * 0.25,
        a: bokeh ? 0.05 + Math.random() * 0.08 : 0.25 + Math.random() * 0.55,
        tw: Math.random() * Math.PI * 2,
        bokeh,
      };
    };

    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(110, (w * h) / 14000));
      parts = Array.from({ length: count }, make);
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.x += p.vx;
        p.y += p.vy;
        p.tw += 0.02;
        if (p.y < -40) {
          p.y = h + 20;
          p.x = Math.random() * w;
        }
        if (p.x < -40) p.x = w + 20;
        if (p.x > w + 40) p.x = -20;
        const alpha = p.a * (0.65 + Math.sin(p.tw) * 0.35);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * (p.bokeh ? 1 : 3));
        g.addColorStop(0, `rgba(243, 208, 107, ${alpha})`);
        g.addColorStop(p.bokeh ? 0.7 : 0.35, `rgba(212, 175, 55, ${alpha * (p.bokeh ? 0.6 : 0.4)})`);
        g.addColorStop(1, "rgba(212, 175, 55, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (p.bokeh ? 1 : 3), 0, Math.PI * 2);
        ctx.fill();
      }
      if (visible) raf = requestAnimationFrame(draw);
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(draw);
    });

    resize();
    io.observe(canvas);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={ref} className="hero__dust" aria-hidden />;
}
