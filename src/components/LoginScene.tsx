import { useEffect, useRef } from "react";
import logo from "@/assets/logo.png";

const LOGO_COUNT = 6;

interface FloatingLogo {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  rotSpeed: number;
  opacity: number;
}

export default function LoginScene() {
  const containerRef = useRef<HTMLDivElement>(null);
  const logosRef = useRef<FloatingLogo[]>([]);
  const animRef = useRef(0);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const img = new Image();
    img.src = logo;
    imgRef.current = img;

    const w = () => window.innerWidth;
    const h = () => window.innerHeight;

    logosRef.current = Array.from({ length: LOGO_COUNT }, () => ({
      x: Math.random() * w(),
      y: Math.random() * h(),
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.6,
      size: 40 + Math.random() * 50,
      rotation: Math.random() * 360,
      rotSpeed: (Math.random() - 0.5) * 0.3,
      opacity: 0.03 + Math.random() * 0.03,
    }));

    // Create canvas
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;";
    container.appendChild(canvas);
    const ctx = canvas.getContext("2d")!;

    function resize() {
      canvas.width = w();
      canvas.height = h();
    }
    resize();
    window.addEventListener("resize", resize);

    function draw() {
      const cw = canvas.width;
      const ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);

      if (!imgRef.current?.complete) {
        animRef.current = requestAnimationFrame(draw);
        return;
      }

      logosRef.current.forEach((l) => {
        l.x += l.vx;
        l.y += l.vy;
        l.rotation += l.rotSpeed;

        // Bounce off edges
        if (l.x < -l.size) l.x = cw + l.size;
        if (l.x > cw + l.size) l.x = -l.size;
        if (l.y < -l.size) l.y = ch + l.size;
        if (l.y > ch + l.size) l.y = -l.size;

        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate((l.rotation * Math.PI) / 180);
        ctx.globalAlpha = l.opacity;
        ctx.filter = "grayscale(100%) brightness(0.5)";
        ctx.drawImage(imgRef.current!, -l.size / 2, -l.size / 2, l.size, l.size);
        ctx.restore();
      });

      animRef.current = requestAnimationFrame(draw);
    }

    img.onload = () => draw();
    if (img.complete) draw();

    return () => {
      cancelAnimationFrame(animRef.current);
      window.removeEventListener("resize", resize);
      canvas.remove();
    };
  }, []);

  return (
    <div ref={containerRef} className="fixed inset-0 -z-10 bg-background" />
  );
}
