import { useEffect, useRef, useState } from 'react';

export default function VoicePlayer({ src, waveform }: { src: string; waveform?: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [prog, setProg] = useState(0);
  const bars = (waveform || '').split(',').map(Number).filter((n) => !Number.isNaN(n));
  const points = bars.length ? bars : Array.from({ length: 32 }, (_, i) => 20 + ((i * 17) % 60));

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    const on = () => setProg(el.duration ? el.currentTime / el.duration : 0);
    const end = () => setPlaying(false);
    el.addEventListener('timeupdate', on);
    el.addEventListener('ended', end);
    return () => { el.removeEventListener('timeupdate', on); el.removeEventListener('ended', end); };
  }, []);

  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (playing) { el.pause(); setPlaying(false); }
    else { el.playbackRate = rate; el.play(); setPlaying(true); }
  };

  const cycle = () => {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : rate === 2 ? 0.5 : 1;
    setRate(next);
    if (audio.current) audio.current.playbackRate = next;
  };

  return (
    <div className="flex items-center gap-2 min-w-[200px]">
      <audio ref={audio} src={src} preload="metadata" />
      <button type="button" onClick={toggle} className="w-8 h-8 rounded-full bg-white/20 grid place-items-center text-sm">{playing ? '❚❚' : '▶'}</button>
      <div className="flex items-end gap-[2px] h-8 flex-1">
        {points.slice(0, 40).map((v, i) => (
          <span key={i} className="w-[3px] rounded-full bg-current opacity-70" style={{ height: `${Math.max(12, Math.min(100, v))}%`, opacity: i / points.length < prog ? 1 : 0.35 }} />
        ))}
      </div>
      <button type="button" onClick={cycle} className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/20">{rate}x</button>
    </div>
  );
}
