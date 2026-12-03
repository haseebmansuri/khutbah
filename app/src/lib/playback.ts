import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

/** What the khutbah player needs, whether it plays real audio or follows a clock. */
export type Playback = {
  playing: boolean;
  currentTime: number;
  duration: number;
  rate: number;
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setRate: (rate: number) => void;
};

/** The khutbah's stated length (the end of its last line, as its card shows) unless the file is shorter. */
function khutbahLength(file: number, stated: number) {
  return file > 0 && stated > 0 ? Math.min(file, stated) : file || stated || 0;
}

export function useAudioPlayback(url: string, statedDuration: number): Playback {
  const player = useAudioPlayer(url, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const [rate, setRateState] = useState(1);
  // The file can run on past the last line (trailing silence), so the player ends where the card says.
  const duration = khutbahLength(status.duration, statedDuration);

  useEffect(() => {
    if (status.playing && duration > 0 && status.currentTime >= duration) player.pause();
  }, [status.playing, status.currentTime, duration, player]);

  return {
    playing: status.playing,
    currentTime: Math.min(status.currentTime, duration),
    duration,
    rate,
    play: () => {
      if (status.currentTime >= duration) player.seekTo(0);
      player.play();
    },
    pause: () => player.pause(),
    // A seek with no real position (NaN) throws on web, so it is ignored.
    seekTo: (s) => {
      if (Number.isFinite(s)) player.seekTo(Math.max(0, Math.min(duration, s)));
    },
    setRate: (r) => {
      player.setPlaybackRate(r);
      setRateState(r);
    },
  };
}

/** Used when there is no audio file (web preview): time moves on a timer so the transcript still follows. */
export function useClockPlayback(duration: number): Playback {
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [rate, setRate] = useState(1);
  const last = useRef(0);

  useEffect(() => {
    if (!playing) return;
    last.current = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const step = ((now - last.current) / 1000) * rate;
      last.current = now;
      setCurrentTime((c) => {
        const next = c + step;
        if (next >= duration) {
          setPlaying(false);
          return duration;
        }
        return next;
      });
    }, 200);
    return () => clearInterval(timer);
  }, [playing, rate, duration]);

  return {
    playing,
    currentTime,
    duration,
    rate,
    play: () => {
      if (currentTime >= duration) setCurrentTime(0);
      setPlaying(true);
    },
    pause: () => setPlaying(false),
    seekTo: (s) => {
      if (Number.isFinite(s)) setCurrentTime(Math.max(0, Math.min(duration, s)));
    },
    setRate,
  };
}

/** Plays a surah ayah by ayah and moves on to the next one. `stop` resets to the start. */
export function useRecitation(urlFor: (ayah: number) => string, count: number, repeat = 1) {
  const player = useAudioPlayer(null, { updateInterval: 300 });
  const status = useAudioPlayerStatus(player);
  const [ayah, setAyah] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const wantPlay = useRef(false);
  /** How many times the current ayah has played through. */
  const plays = useRef(0);

  const start = (n: number) => {
    plays.current = 0;
    setFailed(false);
    setAyah(n);
    wantPlay.current = true;
    player.replace({ uri: urlFor(n) });
    player.play();
  };

  useEffect(() => {
    if (status.didJustFinish && ayah !== null) {
      plays.current += 1;
      if (plays.current < repeat) {
        player
          .seekTo(0)
          .then(() => player.play())
          .catch(() => {});
      } else if (ayah < count) start(ayah + 1);
      else {
        wantPlay.current = false;
        setAyah(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.didJustFinish]);

  // If nothing plays within a few seconds the audio host is unreachable (offline or blocked).
  useEffect(() => {
    if (ayah === null || status.playing) return;
    const timer = setTimeout(() => wantPlay.current && !status.playing && setFailed(true), 7000);
    return () => clearTimeout(timer);
  }, [ayah, status.playing]);

  return {
    ayah,
    playing: status.playing,
    failed,
    play: (n: number) => start(n),
    toggle: () => {
      if (ayah === null) return start(1);
      if (status.playing) {
        wantPlay.current = false;
        player.pause();
      } else {
        wantPlay.current = true;
        player.play();
      }
    },
    stop: () => {
      wantPlay.current = false;
      player.pause();
      setAyah(null);
      setFailed(false);
    },
  };
}
