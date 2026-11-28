import { useEffect, useRef, useState } from 'react';

import { isOffline } from './api';
import { WS_URL } from './config';
import { startDemoLive, type DemoControl } from './demo-live';
import type { LiveMessage, LiveSession, Segment } from './types';

export type LiveState = {
  status: 'connecting' | 'live' | 'ended' | 'reconnecting' | 'error';
  session?: LiveSession;
  finals: Segment[];
  partial: string;
  error?: string;
};

export type LiveControl = LiveState & { paused: boolean; pause: () => void; resume: () => void; stop: () => void };

export function reduceLive(s: LiveState, msg: LiveMessage): LiveState {
  switch (msg.type) {
    case 'hello':
      return { status: msg.ended ? 'ended' : 'live', session: msg.session, finals: msg.finals, partial: '' };
    case 'partial':
      return { ...s, status: 'live', partial: msg.ar };
    case 'final':
      return { ...s, finals: [...s.finals, msg.segment], partial: '' };
    case 'ended':
      return { ...s, status: 'ended', partial: '' };
    case 'reset':
      return { ...s, status: 'live', finals: [], partial: '' };
  }
}

// Subscribes to a live khutbah's caption stream and reconnects on drop.
// Without a server it plays the built-in demo stream instead. Pausing holds
// new lines back (the demo stream itself waits) until the listener resumes;
// stop disconnects for good.
export function useLiveCaptions(code: string): LiveControl {
  const [state, setState] = useState<LiveState>({ status: 'connecting', finals: [], partial: '' });
  const [paused, setPaused] = useState(false);
  const ctl = useRef<{ paused: boolean; held: LiveMessage[]; demo?: DemoControl; close?: () => void }>({ paused: false, held: [] });

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const apply = (msg: LiveMessage) => setState((s) => reduceLive(s, msg));
    const onMessage = (msg: LiveMessage) => {
      if (ctl.current.paused && msg.type !== 'partial') ctl.current.held.push(msg);
      else if (!ctl.current.paused) apply(msg);
    };
    ctl.current.close = () => {
      closed = true;
      clearTimeout(retry);
      ctl.current.demo?.stop();
      ws?.close();
    };

    const connect = () => {
      ws = new WebSocket(`${WS_URL}/live/${encodeURIComponent(code)}`);
      ws.onmessage = (e) => onMessage(JSON.parse(String(e.data)));
      ws.onclose = (e) => {
        if (closed) return;
        if (e.code === 4404) {
          setState((s) => ({ ...s, status: 'error', error: 'No live khutbah with that code.' }));
          return;
        }
        setState((s) => ({ ...s, status: 'reconnecting' }));
        retry = setTimeout(connect, 2000);
      };
    };

    isOffline().then((off) => {
      if (closed) return;
      if (!off) return connect();
      if (code === 'DEMO01') ctl.current.demo = startDemoLive(onMessage);
      else setState((s) => ({ ...s, status: 'error', error: 'No live khutbah with that code. Try DEMO01.' }));
    });

    return () => ctl.current.close?.();
  }, [code]);

  return {
    ...state,
    paused,
    pause: () => {
      ctl.current.paused = true;
      ctl.current.demo?.pause();
      setPaused(true);
      setState((s) => ({ ...s, partial: '' }));
    },
    resume: () => {
      ctl.current.paused = false;
      ctl.current.demo?.resume();
      const held = ctl.current.held.splice(0);
      held.forEach((m) => setState((s) => reduceLive(s, m)));
      setPaused(false);
    },
    stop: () => {
      ctl.current.close?.();
      setState((s) => ({ ...s, status: 'ended', partial: '' }));
    },
  };
}
