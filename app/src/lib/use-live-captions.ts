import { useEffect, useRef, useState } from 'react';

import { isOffline } from './api';
import { HAS_SERVER, WS_URL } from './config';
import { startDemoLive, type DemoControl } from './demo-live';
import type { LiveMessage, LiveSession, Segment } from './types';

export type LiveState = {
  /** 'waiting': joined after the khutbah ended, so nothing to show until the next one starts. */
  status: 'connecting' | 'waiting' | 'live' | 'ended' | 'reconnecting' | 'error';
  session?: LiveSession;
  finals: Segment[];
  partial: string;
  error?: string;
  /** The listener was here while it was live, so its end (and its notes) are theirs. */
  joined?: boolean;
};

export type LiveControl = LiveState & { paused: boolean; pause: () => void; resume: () => void; stop: () => void };

export function reduceLive(s: LiveState, msg: LiveMessage): LiveState {
  // An ended khutbah stays ended until the listener leaves. The server may loop the sample or
  // start the next khutbah on the same code, and that must not wipe the notes they're reading.
  // (A translation of the last sentence can still arrive after the end.)
  if (s.status === 'ended' && msg.type !== 'tr') return s;
  switch (msg.type) {
    case 'hello':
      // Joining after the end: they heard none of it, so wait for the next one rather than end (and save) it.
      if (msg.ended && !s.joined) return { status: 'waiting', session: msg.session, finals: [], partial: '' };
      return { status: msg.ended ? 'ended' : 'live', session: msg.session, finals: msg.finals, partial: '', joined: true };
    case 'partial':
      return { ...s, status: 'live', partial: msg.ar, joined: true };
    case 'final':
      return s.status === 'waiting' ? s : { ...s, finals: [...s.finals, msg.segment], partial: '' };
    case 'ended':
      return s.joined ? { ...s, status: 'ended', partial: '' } : s;
    case 'reset':
      // The next khutbah begins on this code (only reached while waiting or before the end).
      return { ...s, status: 'live', finals: [], partial: '', joined: true };
    case 'tr':
      // A translation arrives after its Arabic (mosque broadcast).
      return { ...s, finals: s.finals.map((f) => (f.id === msg.id ? { ...f, tr: { ...f.tr, ...msg.tr }, done: msg.done ?? f.done } : f)) };
    case 'hold':
      return s.session ? { ...s, session: { ...s.session, onHold: msg.on } } : s;
    default:
      return s;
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
        setState((s) => (s.status === 'ended' ? s : { ...s, status: 'reconnecting' }));
        retry = setTimeout(connect, 2000);
      };
    };

    // With a server, always connect: the socket retries every 2 s, so a slow or lost first answer
    // shows "Reconnecting…" and recovers, instead of a wrong "No live khutbah with that code".
    if (HAS_SERVER) {
      connect();
      return () => ctl.current.close?.();
    }
    isOffline().then((off) => {
      if (closed) return;
      if (!off) return connect();
      if (code === 'DEMO01') ctl.current.demo = startDemoLive(onMessage);
      else setState((s) => ({ ...s, status: 'error', error: 'No live khutbah with that code. Try DEMO01.' }));
    });

    return () => ctl.current.close?.();
  }, [code]);

  // Once it has ended there is nothing more for this listener on this code; stop listening, but
  // only after the last sentences' translations have arrived (they follow the Arabic), or 90 s.
  const translating = state.finals.some((f) => f.done === false);
  useEffect(() => {
    if (state.status !== 'ended') return;
    if (!translating) {
      ctl.current.close?.();
      return;
    }
    const timer = setTimeout(() => ctl.current.close?.(), 90_000);
    return () => clearTimeout(timer);
  }, [state.status, translating]);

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
