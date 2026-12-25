import React, { useEffect, useRef } from 'react';

interface AudioWaveformProps {
  levelRef: React.MutableRefObject<number>;
  active: boolean;
  mode: 'idle' | 'user' | 'agent';
}

export const AudioWaveform: React.FC<AudioWaveformProps> = ({ levelRef, active, mode }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<number[]>(new Array(48).fill(0.04));

  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const currentLevel = active ? Math.max(0.05, levelRef.current) : 0.035;
      const hist = historyRef.current;
      hist.shift();
      hist.push(currentLevel + (active ? Math.random() * currentLevel * 0.28 : 0));

      const barCount = hist.length;
      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);
      const midY = height / 2;

      const isDark = document.documentElement.classList.contains('dark');
      const color =
        mode === 'agent'
          ? isDark ? '#60A5FA' : '#2563EB'
          : mode === 'user'
            ? isDark ? '#34D399' : '#059669'
            : isDark ? '#475569' : '#CBD5E1';

      ctx.fillStyle = color;
      for (let i = 0; i < barCount; i++) {
        const amp = Math.min(1, hist[i]);
        const barH = Math.max(3, amp * (height - 8));
        const x = i * (barWidth + gap);
        const y = midY - barH / 2;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [active, mode, levelRef]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-14 block"
      aria-label="Live audio waveform visualizer"
    />
  );
};
