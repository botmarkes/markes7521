import { useState, useEffect, useRef } from "react";

interface SplashVideoProps {
  onFinished: () => void;
}

export default function SplashVideo({ onFinished }: SplashVideoProps) {
  const [fadeOut, setFadeOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data?.event === "ended" || data?.method === "ended") {
          setFadeOut(true);
          setTimeout(onFinished, 600);
        }
      } catch {}
    };

    window.addEventListener("message", handleMessage);

    // Fallback: skip after 60 seconds max
    const timeout = setTimeout(() => {
      setFadeOut(true);
      setTimeout(onFinished, 600);
    }, 60000);

    return () => {
      window.removeEventListener("message", handleMessage);
      clearTimeout(timeout);
    };
  }, [onFinished]);

  const handleSkip = () => {
    setFadeOut(true);
    setTimeout(onFinished, 600);
  };

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 z-[9999] bg-black flex items-center justify-center transition-opacity duration-500 ${
        fadeOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="w-full h-full relative overflow-hidden">
        {/* Scale iframe larger to crop out Vimeo end-screen UI */}
        <iframe
          src="https://player.vimeo.com/video/1104176304?badge=0&autopause=0&player_id=0&app_id=58479&autoplay=1&background=1&title=0&byline=0&portrait=0&controls=0&dnt=1"
          frameBorder="0"
          allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute top-1/2 left-1/2 w-[110%] h-[110%] -translate-x-1/2 -translate-y-1/2"
          style={{ pointerEvents: "none" }}
          title="CreativeBox Intro"
        />
        {/* Overlay to block any Vimeo click interactions */}
        <div className="absolute inset-0 z-10" />
      </div>
      <button
        onClick={handleSkip}
        className="absolute bottom-8 right-8 z-20 px-5 py-2 bg-white/20 hover:bg-white/30 text-white rounded-full text-sm font-medium backdrop-blur-sm transition-colors"
      >
        Pular ▸
      </button>
    </div>
  );
}
