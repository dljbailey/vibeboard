'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { supabase, type Message } from '@/lib/supabase';
import {
  GRID_COLS,
  GRID_ROWS,
  STAGGER_DELAY,
  TOTAL_TRANSITION,
  MESSAGE_INTERVAL,
  CHARSET,
  SCRAMBLE_COLORS,
  ACCENT_COLORS,
  FLIP_DURATION,
} from '@/lib/constants';
import { FLAP_AUDIO_BASE64 } from '@/lib/flapAudio';

// ─── Tile Component ───
function Tile({
  targetChar,
  delay,
  trigger,
}: {
  targetChar: string;
  delay: number;
  trigger: number;
}) {
  const frontRef = useRef<HTMLSpanElement>(null);
  const frontElRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const tileRef = useRef<HTMLDivElement>(null);
  const currentCharRef = useRef(' ');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (trigger === 0) return;
    if (targetChar === currentCharRef.current) return;

    if (timerRef.current) clearInterval(timerRef.current);

    const timeout = setTimeout(() => {
      tileRef.current?.classList.add('scrambling');
      let count = 0;
      const max = 10 + Math.floor(Math.random() * 4);

      timerRef.current = setInterval(() => {
        const randChar = CHARSET[Math.floor(Math.random() * CHARSET.length)];
        if (frontRef.current) {
          frontRef.current.textContent = randChar === ' ' ? '' : randChar;
        }

        const color = SCRAMBLE_COLORS[count % SCRAMBLE_COLORS.length];
        if (frontElRef.current) {
          frontElRef.current.style.backgroundColor = color;
        }
        if (frontRef.current) {
          frontRef.current.style.color =
            color === '#FFFFFF' || color === '#FFCC00' ? '#111' : '';
        }

        count++;

        if (count >= max) {
          clearInterval(timerRef.current!);
          timerRef.current = null;

          if (frontElRef.current) frontElRef.current.style.backgroundColor = '';
          if (frontRef.current) {
            frontRef.current.style.color = '';
            frontRef.current.textContent =
              targetChar === ' ' ? '' : targetChar;
          }

          if (innerRef.current) {
            innerRef.current.style.transition = `transform ${FLIP_DURATION}ms ease-in-out`;
            innerRef.current.style.transform =
              'perspective(400px) rotateX(-8deg)';
          }

          setTimeout(() => {
            if (innerRef.current) innerRef.current.style.transform = '';
            setTimeout(() => {
              if (innerRef.current) innerRef.current.style.transition = '';
              tileRef.current?.classList.remove('scrambling');
              currentCharRef.current = targetChar;
            }, FLIP_DURATION);
          }, FLIP_DURATION / 2);
        }
      }, 70);
    }, delay);

    return () => clearTimeout(timeout);
  }, [trigger, targetChar, delay]);

  return (
    <div className="tile" ref={tileRef}>
      <div className="tile-inner" ref={innerRef}>
        <div className="tile-front" ref={frontElRef}>
          <span ref={frontRef}></span>
        </div>
      </div>
    </div>
  );
}

// ─── Board ───
function formatToGrid(lines: string[]): string[][] {
  const grid: string[][] = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    const line = (lines[r] || '').toUpperCase();
    const padTotal = GRID_COLS - line.length;
    const padLeft = Math.max(0, Math.floor(padTotal / 2));
    const padded =
      ' '.repeat(padLeft) +
      line +
      ' '.repeat(Math.max(0, GRID_COLS - padLeft - line.length));
    grid.push(padded.split(''));
  }
  return grid;
}

export default function DisplayPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [grid, setGrid] = useState<string[][]>(() =>
    Array.from({ length: GRID_ROWS }, () =>
      Array.from({ length: GRID_COLS }, () => ' ')
    )
  );
  const [trigger, setTrigger] = useState(0);
  const [accentColor, setAccentColor] = useState(ACCENT_COLORS[0]);
  const indexRef = useRef(-1);
  const accentIndexRef = useRef(0);
  const isTransitioningRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [spotifyUrl, setSpotifyUrl] = useState('');

  // Fetch messages + settings from Supabase, poll every 30s
  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('active', true)
        .order('sort_order');
      if (data && data.length > 0) setMessages(data);

      const { data: settings } = await supabase
        .from('settings')
        .select('*')
        .eq('key', 'spotify_playlist')
        .single();
      if (settings?.value) setSpotifyUrl(settings.value);
    }
    load();
    const poll = setInterval(load, 30000);
    return () => clearInterval(poll);
  }, []);

  // Init audio on first click
  useEffect(() => {
    let initialized = false;
    const init = async () => {
      if (initialized) return;
      initialized = true;
      const ctx = new (window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext)();
      audioCtxRef.current = ctx;
      try {
        const bin = atob(FLAP_AUDIO_BASE64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        audioBufferRef.current = await ctx.decodeAudioData(bytes.buffer);
      } catch {
        /* ignore */
      }
      document.removeEventListener('click', init);
      document.removeEventListener('keydown', init);
    };
    document.addEventListener('click', init);
    document.addEventListener('keydown', init);
    return () => {
      document.removeEventListener('click', init);
      document.removeEventListener('keydown', init);
    };
  }, []);

  const playSound = useCallback(() => {
    const ctx = audioCtxRef.current;
    const buf = audioBufferRef.current;
    if (!ctx || !buf || mutedRef.current) return;
    if (ctx.state === 'suspended') ctx.resume();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    // Lower the flap volume when Spotify is playing so it doesn't compete
    gain.gain.value = spotifyUrl ? 0.15 : 0.8;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0);
  }, [spotifyUrl]);

  // Show next message
  const showMessage = useCallback(
    (msgs: Message[], direction: 1 | -1 = 1) => {
      if (isTransitioningRef.current || msgs.length === 0) return;
      isTransitioningRef.current = true;

      indexRef.current =
        (indexRef.current + direction + msgs.length) % msgs.length;
      const newGrid = formatToGrid(msgs[indexRef.current].lines);
      setGrid(newGrid);
      setTrigger((t) => t + 1);
      playSound();

      accentIndexRef.current++;
      setAccentColor(
        ACCENT_COLORS[accentIndexRef.current % ACCENT_COLORS.length]
      );

      setTimeout(() => {
        isTransitioningRef.current = false;
      }, TOTAL_TRANSITION + 200);
    },
    [playSound]
  );

  // Auto-rotate
  useEffect(() => {
    if (messages.length === 0) return;
    // Show first message
    showMessage(messages);
    const interval = setInterval(() => {
      showMessage(messages);
    }, MESSAGE_INTERVAL + TOTAL_TRANSITION);
    return () => clearInterval(interval);
  }, [messages, showMessage]);

  // Keyboard controls
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Enter':
        case ' ':
        case 'ArrowRight':
          e.preventDefault();
          showMessage(messages);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          showMessage(messages, -1);
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          if (document.fullscreenElement) document.exitFullscreen();
          else document.documentElement.requestFullscreen().catch(() => {});
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          mutedRef.current = !mutedRef.current;
          setMuted(mutedRef.current);
          break;
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [messages, showMessage]);

  return (
    <div className="board" style={{ '--grid-cols': GRID_COLS, '--grid-rows': GRID_ROWS } as React.CSSProperties}>
      {/* Left accent */}
      <div className="accent-bar">
        <div className="accent-segment" style={{ backgroundColor: accentColor }} />
        <div className="accent-segment" style={{ backgroundColor: accentColor }} />
      </div>

      {/* Tile grid */}
      <div className="tile-grid">
        {grid.flatMap((row, r) =>
          row.map((char, c) => (
            <Tile
              key={`${r}-${c}`}
              targetChar={char}
              delay={(r * GRID_COLS + c) * STAGGER_DELAY}
              trigger={trigger}
            />
          ))
        )}
      </div>

      {/* Right accent */}
      <div className="accent-bar">
        <div className="accent-segment" style={{ backgroundColor: accentColor }} />
        <div className="accent-segment" style={{ backgroundColor: accentColor }} />
      </div>

      {/* Keyboard hint */}
      <div className="keyboard-hint">N</div>

      {/* Spotify player — compact, bottom-right */}
      {spotifyUrl && (
        <div className="spotify-player">
          <iframe
            key={spotifyUrl}
            src={spotifyUrl}
            width="300"
            height="80"
            frameBorder="0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            style={{ borderRadius: 12 }}
          />
        </div>
      )}

      {/* Mute indicator */}
      {muted && (
        <div style={{
          position: 'fixed', top: 16, right: 16,
          color: 'rgba(255,255,255,0.3)', fontSize: 13,
        }}>
          🔇
        </div>
      )}
    </div>
  );
}
