import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Field } from '@/components/field';
import { SignInCard } from '@/components/sign-in-card';
import { Icon } from '@/components/icon';
import { LiveArabic, Panel } from '@/components/live-text';
import { QrCode } from '@/components/qr-code';
import { Text } from '@/components/text';
import { Button, Chip, column, confirmDestructive } from '@/components/ui';
import { accountLabel, signOut, useAccount } from '@/lib/account';
import { connectConsole, sentencePreparer, type ConsoleConnection, type ConsoleState } from '@/lib/broadcast';
import { API_URL, HAS_SERVER } from '@/lib/config';
import { LANGUAGES } from '@/lib/languages';
import { accurateSupported, recordPieces, splitSentences, transcribePiece, type Piece } from '@/lib/accurate';
import { listenWithMic, micSupported, type Stop, useServerRecognition } from '@/lib/listener';
import { appLink, joinLink } from '@/lib/links';
import { activeSessions, createLiveSession, loadProfile } from '@/lib/mosque';
import { formatClock } from '@/lib/sessions';
import { radius, useTheme } from '@/lib/theme';
import type { Segment } from '@/lib/types';
import { followScript, scriptSentences, type Follower } from '@/lib/script-follow';
import { warmVerses } from '@/lib/verse-match';

// The imam's (or the mosque's) console for a live khutbah. This computer's browser recognises the
// speech; the khutbah server sends it to every listener's phone (QR code, no app needed) and to
// the TV screen, and translates it into the mosque's languages.

type Phase = 'setup' | 'live' | 'ended';
type Mic = 'off' | 'listening' | 'reconnecting' | 'error';
/** One start of the microphone: accurate words on or off, and the browser's sentences still waiting for them. */
type Run = { accurate: boolean; draft: { at: number; text: string }[]; partial: string };
type Stored = { code: string; key: string; startedAt: number; mosque: string; title: string };
const RESUME_KEY = 'khutbah.console.v1';
/** The prepared khutbah text, kept on this computer so a reload or the next Friday still has it. */
const SCRIPT_KEY = 'khutbah.console.script.v1';

export default function Console() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 960;

  const { status: auth, account, isSuper } = useAccount();
  const [mosque, setMosque] = useState('');
  const [masjidId, setMasjidId] = useState<string | undefined>();
  const [title, setTitle] = useState('Jumu‘ah khutbah');
  const [imam, setImam] = useState('');
  const [languages, setLanguages] = useState<string[]>(LANGUAGES.map((l) => l.code));
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [canTranslate, setCanTranslate] = useState<boolean | null>(null);
  // The server's free accurate recogniser (app/asr): on when it runs, unless the imam turns it off.
  const [asrReady, setAsrReady] = useState(false);
  // The khutbah server writes the words itself (a cloud recogniser made for Arabic): the console only streams its microphone.
  const [serverAsr, setServerAsr] = useState(false);
  const [accurate, setAccurate] = useState(true);
  // While live: is it in use (it falls back to the browser's words if recording fails), and how far behind.
  const [accurateOn, setAccurateOn] = useState(false);
  const [behind, setBehind] = useState(0);
  const [resumable, setResumable] = useState<Stored | null>(null);
  // The khutbah text prepared in advance: listeners get its exact words; the recogniser only finds the place.
  const [script, setScript] = useState('');
  const [scriptAt, setScriptAt] = useState({ sent: 0, at: 0, total: 0 });

  const [phase, setPhase] = useState<Phase>('setup');
  const [session, setSession] = useState<Stored | null>(null);
  const [conn, setConn] = useState<ConsoleState>('connecting');
  const [viewers, setViewers] = useState(0);
  const [mic, setMic] = useState<Mic>('off');
  const [micError, setMicError] = useState('');
  const [micNote, setMicNote] = useState('');
  const [onHold, setOnHold] = useState(false);
  // How it ended: this console's End (waiting for the server to confirm, then confirmed), or the server.
  const [ending, setEnding] = useState<'sending' | 'done' | 'by-server' | null>(null);
  const endingRef = useRef(false);
  const [finals, setFinals] = useState<Segment[]>([]);
  const [partial, setPartial] = useState('');
  const [now, setNow] = useState(Date.now());

  const connection = useRef<ConsoleConnection | null>(null);
  const stopMic = useRef<Stop | null>(null);
  const prepare = useRef(sentencePreparer());
  const chain = useRef(Promise.resolve());
  const lastWord = useRef(0);
  const nextId = useRef(1);
  const heldMs = useRef({ total: 0, since: 0 });
  const sessionRef = useRef<Stored | null>(null);
  // Accurate words: the browser's sentences wait here as a draft (shown live) until the recogniser's
  // words for the same stretch replace them; pieces are handled in order.
  const runRef = useRef<Run | null>(null);
  const pieces = useRef(Promise.resolve());
  const follower = useRef<Follower | null>(null);

  // Sign-in, the mosque's saved profile, a broadcast to resume, and whether the server can translate.
  useEffect(() => {
    warmVerses();
    (async () => {
      const p = await loadProfile();
      if (p?.name) {
        setMosque(p.name);
        setMasjidId(p.masjidId);
        setImam(p.imam);
        if (p.languages.length) setLanguages(p.languages);
      }
      AsyncStorage.getItem(SCRIPT_KEY).then((v) => v && setScript(v), () => {});
      try {
        const raw = await AsyncStorage.getItem(RESUME_KEY);
        const s = raw ? (JSON.parse(raw) as Stored) : null;
        if (s && (await activeSessions()).some((x) => x.code === s.code)) setResumable(s);
        else if (s) await AsyncStorage.removeItem(RESUME_KEY);
      } catch {
        /* nothing to resume */
      }
      if (HAS_SERVER)
        fetch(`${API_URL}/api/capabilities`)
          .then((r) => r.json())
          .then(
            (c: { translate?: boolean; asr?: boolean; asrStream?: boolean }) => {
              setCanTranslate(!!c.translate);
              setServerAsr(!!c.asrStream && accurateSupported());
              setAsrReady(!!c.asr && accurateSupported());
            },
            () => setCanTranslate(false),
          );
    })();
    return () => {
      stopMic.current?.();
      useServerRecognition(null);
      connection.current?.close();
    };
  }, []);

  // Broadcast for a masjid this account manages: the first one, unless one is already chosen.
  useEffect(() => {
    const list = (account?.masjids ?? []).filter((m) => m.status === 'active' && m.masjidStatus === 'listed');
    if (!list.length) return;
    setMasjidId((cur) => {
      if (cur && list.some((m) => m.id === cur)) return cur;
      setMosque(list[0].name);
      return list[0].id;
    });
  }, [account]);

  const live = phase === 'live';
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    activateKeepAwakeAsync('console').catch(() => {});
    return () => {
      clearInterval(timer);
      deactivateKeepAwake('console').catch(() => {});
    };
  }, [live]);

  /** Sentences go out in the order they were said, each prepared (verses, formulas) on this computer. */
  const send = (ar: string) => {
    chain.current = chain.current.then(async () => {
      const out = await prepare.current(ar);
      const id = nextId.current++;
      setFinals((f) => [...f, { id, start: 0, end: 0, ar, tr: out.tr ?? {}, pieces: out.pieces, verses: out.verses, recited: out.recited, done: true }]);
      connection.current?.final(out);
    });
  };

  /** Accurate words: the draft (browser sentences not yet replaced, then the words being heard), last 40 words. */
  const showDraft = (run: Run) => {
    if (run !== runRef.current) return;
    const words = [...run.draft.map((d) => d.text), run.partial].join(' ').split(/\s+/).filter(Boolean);
    const text = words.slice(-40).join(' ');
    setPartial(text);
    if (text) connection.current?.partial(text);
  };

  /** Recording failed: this run's draft goes out as it is, and the browser's words from now on. */
  const dropAccurate = (run: Run, message: string) => {
    if (!run.accurate) return;
    run.accurate = false;
    if (run === runRef.current) {
      setAccurateOn(false);
      setMicError(message);
    }
    pieces.current = pieces.current.then(() => {
      for (const d of run.draft.splice(0)) send(d.text);
    });
  };

  /**
   * One recorded piece: the recogniser's words replace the browser's draft for that stretch. If the
   * recogniser fails, is too far behind, or heard nothing, the browser's sentences go out instead.
   */
  const handlePiece = (run: Run, piece: Piece) => {
    pieces.current = pieces.current.then(async () => {
      const s = sessionRef.current;
      let text = '';
      if (s && Date.now() - piece.endedAt < 60_000) {
        try {
          text = await transcribePiece(s.code, s.key, piece.pcm);
        } catch {
          /* the browser's words below */
        }
      }
      const f = follower.current;
      if (f) {
        // Following a prepared text: the browser's words already went out; the accurate words only
        // bring out prepared sentences the browser missed (through a loudspeaker it misses many).
        for (const sentence of text ? splitSentences(text) : []) for (const out of f.catchUp(sentence, piece.endedAt)) send(out);
        setScriptAt({ ...f.progress(), total: f.total });
        if (run === runRef.current) setBehind(Math.round((Date.now() - piece.endedAt) / 1000 + piece.seconds));
        return;
      }
      // Browser sentences that ended by about a second after the piece (they arrive a little late).
      const cut = piece.endedAt + 1200;
      const mine = run.draft.filter((d) => d.at <= cut);
      run.draft = run.draft.filter((d) => d.at > cut);
      const sentences = text ? splitSentences(text) : mine.map((d) => d.text);
      for (const sentence of sentences) send(sentence);
      if (run === runRef.current) setBehind(Math.round((Date.now() - piece.endedAt) / 1000 + piece.seconds));
      await chain.current;
      showDraft(run);
    });
  };

  const startMic = () => {
    stopMic.current?.();
    setMicError('');
    setMicNote('');
    setMic('listening');
    // With the server's live recogniser its words are already the best: no half-minute pieces on top.
    const run: Run = { accurate: asrReady && accurate && !serverAsr, draft: [], partial: '' };
    const cur = sessionRef.current;
    useServerRecognition(serverAsr && cur ? { code: cur.code, key: cur.key } : null);
    runRef.current = run;
    setAccurateOn(run.accurate);
    setBehind(0);
    const stopRecording = run.accurate ? recordPieces((p) => handlePiece(run, p), (m) => dropAccurate(run, m)) : null;
    const stopListening = listenWithMic(
      {
        partial: (text) => {
          lastWord.current = Date.now();
          const f = follower.current;
          if (f) {
            // The prepared words the imam has reached, or what is heard while he is off the text.
            const shown = f.peek(text) || text;
            setPartial(shown);
            if (shown) connection.current?.partial(shown);
            return;
          }
          if (run.accurate) {
            run.partial = text;
            return showDraft(run);
          }
          setPartial(text);
          if (text) connection.current?.partial(text);
        },
        final: (text) => {
          lastWord.current = Date.now();
          const f = follower.current;
          if (f) {
            setPartial('');
            for (const out of f.follow(text).send) send(out);
            setScriptAt({ ...f.progress(), total: f.total });
            return;
          }
          if (run.accurate) {
            run.draft.push({ at: Date.now(), text });
            run.partial = '';
            return showDraft(run);
          }
          setPartial('');
          send(text);
        },
        error: (message) => {
          setMicError(message);
          setMic('error');
        },
        ended: () => setMic((m) => (m === 'error' ? m : 'off')),
        status: (s) => setMic(s === 'reconnecting' ? 'reconnecting' : 'listening'),
        issue: (why) => {
          if (why === 'using-device') setMicNote('The khutbah server’s recogniser isn’t answering, so this device’s own recogniser is writing the words. The server is tried again every minute.');
          else if (why === 'using-server') setMicNote('');
        },
      },
      'ar',
    );
    // Stopping (pause, end): the browser hands over its last sentence, then the recorder its last piece;
    // whatever draft is left after that piece (too short to send) goes out as the browser heard it.
    stopMic.current = () => {
      stopListening();
      stopRecording?.();
      const f = follower.current;
      if (f) {
        // Paused or ended: the prepared sentence the imam was well into goes out whole.
        pieces.current = pieces.current.then(() => {
          for (const out of f.flush()) send(out);
          setScriptAt({ ...f.progress(), total: f.total });
        });
        return;
      }
      if (!run.accurate) return;
      pieces.current = pieces.current.then(() => {
        for (const d of run.draft.splice(0)) send(d.text);
      });
    };
  };

  const goLive = (s: Stored) => {
    follower.current = script.trim() ? followScript(script) : null;
    setScriptAt({ sent: 0, at: 0, total: follower.current?.total ?? 0 });
    sessionRef.current = s;
    setSession(s);
    setPhase('live');
    endingRef.current = false;
    setEnding(null);
    connection.current = connectConsole(s.code, s.key, {
      state: setConn,
      viewers: setViewers,
      // Picked up again after a reload while paused: stay paused.
      welcome: (live) => {
        if (!live.onHold || endingRef.current) return;
        stopMic.current?.();
        stopMic.current = null;
        setPartial('');
        heldMs.current.since = Date.now();
        setOnHold(true);
      },
      ended: () => {
        stopMic.current?.();
        stopMic.current = null;
        useServerRecognition(null);
        setPartial('');
        // This console's End confirmed, or ended by the server (a newer broadcast at this masjid, or the 3-hour timer).
        setEnding(endingRef.current ? 'done' : 'by-server');
        setPhase('ended');
        void AsyncStorage.removeItem(RESUME_KEY).catch(() => {});
      },
    });
    startMic();
  };

  const start = async () => {
    setFormError('');
    if (!masjidId && !isSuper) return setFormError('Choose your masjid.');
    if (!mosque.trim()) return setFormError('Write the masjid’s name.');
    if (!languages.length) return setFormError('Choose at least one language.');
    if (!serverAsr && !micSupported()) return setFormError('This browser can’t recognise speech. Use Chrome or Edge on a computer, with the microphone connected to the mosque’s sound system.');
    setBusy(true);
    try {
      const r = await createLiveSession({ mosque: mosque.trim(), title: title.trim(), imam: imam.trim() || undefined, masjidId, languages });
      const s: Stored = { code: r.code, key: r.key, startedAt: Date.now(), mosque: r.session.mosque, title: r.session.title };
      await AsyncStorage.setItem(RESUME_KEY, JSON.stringify(s)).catch(() => {});
      await AsyncStorage.setItem(SCRIPT_KEY, script).catch(() => {});
      goLive(s);
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggleHold = () => {
    if (onHold) {
      heldMs.current.total += Date.now() - heldMs.current.since;
      connection.current?.hold(false);
      startMic();
    } else {
      heldMs.current.since = Date.now();
      stopMic.current?.();
      stopMic.current = null;
      setPartial('');
      connection.current?.hold(true);
    }
    setOnHold(!onHold);
  };

  const end = () =>
    confirmDestructive('End the khutbah?', 'Listeners see that it has ended and get their notes. This can’t be undone.', async () => {
      stopMic.current?.();
      stopMic.current = null;
      setPartial('');
      await pieces.current;
      await chain.current;
      endingRef.current = true;
      // The connection stays open (and reconnects if offline) until the server confirms the end,
      // so the last sentences and the end are never dropped. The resume key goes only then.
      if (!connection.current?.isEnded()) setEnding('sending');
      connection.current?.end();
      setPhase('ended');
    }, 'End khutbah');

  const toggleLang = (code: string) => setLanguages((ls) => (ls.includes(code) ? ls.filter((l) => l !== code) : [...ls, code]));
  const openLink = (route: string) => {
    const url = appLink(route);
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(url, '_blank', 'noopener');
    else void Linking.openURL(url);
  };

  // ---- no server: the console needs one -------------------------------------------------
  if (!HAS_SERVER || auth === 'offline') {
    return (
      <Shell title="Imam console">
        <Card>
          <Icon name="alert" size={24} color={t.gold} />
          <Text style={[styles.h2, { color: t.text }]}>The khutbah server isn’t reachable</Text>
          <Text style={{ color: t.muted, lineHeight: 22 }}>
            Broadcasting a khutbah needs the khutbah server running next to this app (in the project: <Text style={{ fontWeight: '700' }}>npm run server</Text> in the app folder). Listeners can still follow a khutbah with “Listen with my phone”.
          </Text>
          <Button label="Listen with my phone instead" icon="mic" kind="secondary" onPress={() => router.push('/listen')} />
        </Card>
      </Shell>
    );
  }

  if (auth === 'checking' && !account) return <Shell title="Imam console"><Text style={{ color: t.muted, padding: 24 }}>Checking the khutbah server…</Text></Shell>;

  // ---- sign in ---------------------------------------------------------------------------
  if (auth === 'signed-out') {
    return (
      <Shell title="Imam console">
        <Text style={[styles.h2, { color: t.text }]}>Sign in for your masjid</Text>
        <SignInCard intro="Starting a broadcast needs a member of the masjid’s committee. Listeners never need an account." />
      </Shell>
    );
  }

  // Masjids this account can broadcast for (approved committee membership, listed in the directory).
  const managed = (account?.masjids ?? []).filter((m) => m.status === 'active' && m.masjidStatus === 'listed');
  const pending = (account?.masjids ?? []).filter((m) => m.status === 'pending');
  const signedInAs = (
    <Text style={{ color: t.faint, fontSize: 13 }}>
      Signed in as {accountLabel(account)}
      {isSuper ? ' (super-admin)' : ''} ·{' '}
      <Text style={{ color: t.accent, fontWeight: '700' }} accessibilityRole="button" onPress={() => void signOut()}>
        Sign out
      </Text>
    </Text>
  );

  // ---- the broadcast has ended -------------------------------------------------------------
  if (phase === 'ended' && session) {
    return (
      <Shell title="Imam console">
        <Card>
          <Icon name={ending === 'sending' ? 'alert' : 'check'} size={26} color={ending === 'sending' ? t.gold : t.ok} />
          <Text style={[styles.h2, { color: t.text }]}>Khutbah ended · {formatClock(Date.now() - session.startedAt - heldMs.current.total)}</Text>
          {ending === 'sending' ? (
            <Text style={{ color: t.muted, lineHeight: 22 }}>
              {conn === 'denied'
                ? 'The server no longer has this broadcast, so the last sentences could not be sent.'
                : `Sending the last sentences and the end to the server${conn === 'online' ? '…' : ' (no network yet, it keeps trying)…'} Keep this page open until it says they arrived.`}
            </Text>
          ) : ending === 'by-server' ? (
            <Text style={{ color: t.muted, lineHeight: 22 }}>
              The server ended this broadcast: another broadcast was started for this masjid, or this one had no console for 3 hours. Listeners see that it has ended. {finals.length} sentences were sent.
            </Text>
          ) : (
            <Text style={{ color: t.muted, lineHeight: 22 }}>{finals.length} sentences arrived. Each listener’s phone saved the khutbah with its notes.</Text>
          )}
          <View style={styles.row}>
            <Button label="Start another khutbah" icon="mic" onPress={() => { connection.current?.close(); setEnding(null); setFinals([]); setSession(null); setViewers(0); setOnHold(false); heldMs.current = { total: 0, since: 0 }; prepare.current = sentencePreparer(); follower.current = null; setScriptAt({ sent: 0, at: 0, total: 0 }); setPhase('setup'); }} />
            <Button label="Mosque dashboard" icon="mosque" kind="secondary" onPress={() => router.push('/mosque')} />
          </View>
        </Card>
      </Shell>
    );
  }

  // ---- live -------------------------------------------------------------------------------
  if (phase === 'live' && session) {
    const hearing = mic === 'listening' && now - lastWord.current < 2500;
    const elapsed = formatClock(now - session.startedAt - heldMs.current.total - (onHold ? now - heldMs.current.since : 0));
    const micText = onHold ? 'Microphone off (paused)' : mic === 'error' ? 'Microphone stopped' : mic === 'reconnecting' ? 'Reconnecting the microphone…' : hearing ? 'Hearing words' : mic === 'listening' ? 'Listening · waiting for words' : 'Microphone off';
    const netText = conn === 'online' ? 'Connected' : conn === 'denied' ? 'This broadcast was closed by the server' : conn === 'offline' ? 'Network lost · reconnecting (nothing is lost)' : 'Connecting…';
    const status = (
      <Card>
        <View style={styles.row}>
          <View style={[styles.pill, { backgroundColor: onHold ? t.border : t.live }]}>
            {!onHold && <View style={styles.dot} />}
            <Text style={{ color: onHold ? t.text : '#fff', fontWeight: '700', fontSize: 12, letterSpacing: 1 }}>{onHold ? 'PAUSED' : 'LIVE'}</Text>
          </View>
          <Text style={{ color: t.text, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{elapsed}</Text>
          <Text style={{ color: t.muted, flex: 1, textAlign: 'right' }} accessibilityLiveRegion="polite">
            {viewers} {viewers === 1 ? 'listener' : 'listeners'}
          </Text>
        </View>
        <StatusLine icon="mic" ok={hearing && !onHold} warn={mic === 'error' || mic === 'reconnecting'} text={micText} />
        <StatusLine icon="globe" ok={conn === 'online'} warn={conn !== 'online'} text={netText} />
        {scriptAt.total ? (
          <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19 }}>
            Following the prepared text: {scriptAt.at < scriptAt.total ? `sentence ${scriptAt.at + 1} of ${scriptAt.total}` : 'all of it said'} · {scriptAt.sent} sent. Listeners get its exact words; what the imam adds goes out as heard.
          </Text>
        ) : null}
        {accurateOn && !onHold && !scriptAt.total ? (
          <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19 }}>
            Accurate words on: listeners see the browser’s quick draft at once, then the accurate words{behind ? ` about ${behind} s later` : ' about half a minute later'}.
          </Text>
        ) : null}
        {micError ? <Text style={{ color: t.live, lineHeight: 20 }}>{micError}</Text> : null}
        {micNote && !micError ? <Text style={{ color: t.faint, fontSize: 13, lineHeight: 19 }}>{micNote}</Text> : null}
        {mic === 'error' && !onHold && <Button label="Restart microphone" icon="repeat" kind="secondary" onPress={startMic} />}
        <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>Uses this computer’s default microphone; choose it in the computer’s sound settings. Best: a cable from the mosque’s sound mixer.</Text>
        <View style={styles.row}>
          <Button label={onHold ? 'Resume' : 'Pause'} icon={onHold ? 'play' : 'pause'} kind="secondary" onPress={toggleHold} />
          <Button label="End khutbah" icon="stop" kind="danger" onPress={end} />
        </View>
      </Card>
    );
    const share = (
      <Card>
        <Text style={[styles.label, { color: t.gold }]}>LISTENERS JOIN WITH</Text>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <QrCode value={joinLink(session.code)} size={148} label={`QR code to join khutbah ${session.code}`} />
          <View style={{ gap: 6, flex: 1, minWidth: 160 }}>
            <Text style={{ color: t.muted }}>Code</Text>
            <Text style={{ color: t.text, fontSize: 34, fontWeight: '700', letterSpacing: 4 }} selectable>
              {session.code}
            </Text>
            <Text style={{ color: t.muted, fontSize: 12 }} selectable>
              {joinLink(session.code)}
            </Text>
          </View>
        </View>
        {Platform.OS === 'web' && typeof location !== 'undefined' && /^(localhost|127\.)/.test(location.hostname) && (
          <Text style={{ color: t.warn, fontSize: 13, lineHeight: 19 }}>
            Phones can’t open “localhost”. For the QR code to work, open this console with the computer’s network address instead (the “Network” address Expo prints, e.g. http://192.168.1.20:8081/console).
          </Text>
        )}
        <View style={styles.row}>
          <Button label="Open TV screen" icon="external" kind="secondary" onPress={() => openLink(`/tv/${session.code}`)} />
          <Button label="Print QR poster" icon="external" kind="secondary" onPress={() => openLink(`/poster/${session.code}`)} />
        </View>
      </Card>
    );
    const preview = (
      <Panel label="What listeners see · Arabic" live>
        {finals.length || partial ? <LiveArabic finals={finals} partial={partial} waiting={!partial && !onHold} /> : <Text style={{ color: t.muted, lineHeight: 22 }}>{onHold ? 'Paused.' : 'Start speaking. The words appear here and on every listener’s phone.'}</Text>}
      </Panel>
    );
    const note =
      canTranslate === false ? (
        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19 }}>The server has no translation model, so listeners get the Arabic, the verified translations of Qur’an verses and of known khutbah formulas. Other sentences stay in Arabic.</Text>
      ) : null;
    // Wide: the words on the left, controls and QR on the right. Narrow: one scrolling column.
    return (
      <View style={{ flex: 1, backgroundColor: t.background }}>
        <Stack.Screen options={{ title: `${session.mosque} · ${session.code}` }} />
        {wide ? (
          <View style={[styles.liveWrap, { flexDirection: 'row', paddingBottom: insets.bottom + 12 }]}>
            <View style={{ flex: 1.4 }}>{preview}</View>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 12 }}>
              {status}
              {share}
              {note}
            </ScrollView>
          </View>
        ) : (
          <ScrollView contentContainerStyle={[styles.liveWrap, { paddingBottom: insets.bottom + 24 }]}>
            {status}
            <View style={{ height: 320 }}>{preview}</View>
            {share}
            {note}
          </ScrollView>
        )}
      </View>
    );
  }

  // ---- set up a new broadcast -------------------------------------------------------------
  return (
    <Shell title="Imam console">
      {resumable && (
        <Card>
          <Text style={[styles.h2, { color: t.text }]}>Broadcast {resumable.code} is still live</Text>
          <Text style={{ color: t.muted, lineHeight: 20 }}>{resumable.mosque} · {resumable.title}. Pick it up where it stopped (for example after the browser closed).</Text>
          <Button label={`Resume ${resumable.code}`} icon="play" onPress={() => goLive(resumable)} />
        </Card>
      )}
      <Card>
        <Text style={[styles.h2, { color: t.text }]}>Start a live khutbah</Text>
        <Text style={{ color: t.muted, lineHeight: 22 }}>Connect this computer to the mosque’s sound system (or put it near the imam), then start. Listeners scan the QR code and follow in their language, with no app or account.</Text>
        {signedInAs}
        {managed.length === 0 && !isSuper ? (
          <View style={{ gap: 8 }}>
            <Text style={{ color: t.gold, lineHeight: 20 }}>
              {pending.length
                ? `Your request to manage ${pending.map((m) => m.name).join(', ')} is waiting for approval. You can broadcast once it is approved.`
                : 'Your account doesn’t manage a masjid yet. In the mosque dashboard, find your masjid and ask to manage it, or add it to the directory.'}
            </Text>
          </View>
        ) : (
          <>
            <Text style={{ color: t.text, fontWeight: '700' }}>Masjid</Text>
            <View style={styles.chips}>
              {managed.map((m) => (
                <Chip key={m.id} label={`${m.name} · ${m.city}`} on={masjidId === m.id} onPress={() => (setMasjidId(m.id), setMosque(m.name))} />
              ))}
              {isSuper && masjidId && !managed.some((m) => m.id === masjidId) ? <Chip label={mosque || masjidId} on onPress={() => {}} /> : null}
              {isSuper && <Chip label="Not in the directory (test)" on={!masjidId} onPress={() => setMasjidId(undefined)} />}
            </View>
            <View style={styles.formRow}>
              {isSuper && !masjidId ? <Field label="Masjid name" value={mosque} onChangeText={setMosque} placeholder="e.g. Test masjid" /> : null}
              <Field label="Imam / khateeb (optional)" value={imam} onChangeText={setImam} />
            </View>
          </>
        )}
        <Field label="Title" value={title} onChangeText={setTitle} />
        <Text style={{ color: t.text, fontWeight: '700', marginTop: 6 }}>Translate into</Text>
        <View style={styles.chips}>
          {LANGUAGES.map((l) => (
            <Chip key={l.code} label={l.native === l.label ? l.label : `${l.label} · ${l.native}`} on={languages.includes(l.code)} onPress={() => toggleLang(l.code)} />
          ))}
        </View>
        <Field
          label="Prepared khutbah text (optional, most accurate)"
          value={script}
          onChangeText={setScript}
          multiline
          numberOfLines={8}
          placeholder="Paste the Arabic khutbah the imam will read…"
          style={{ minHeight: 160, paddingVertical: 10, textAlignVertical: 'top', writingDirection: 'rtl', textAlign: 'right' }}
          hint={
            script.trim()
              ? `${scriptSentences(script).length} sentences. Listeners get these exact words as the imam reaches each one; words he adds go out as recognised, and parts he skips are never shown.`
              : 'With the text, every word listeners see is the written one, at once; the recogniser only finds where the imam is. Without it, they see what the recogniser hears.'
          }
        />
        {script.trim() ? (
          <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13 }} accessibilityRole="button" onPress={() => (setScript(''), void AsyncStorage.removeItem(SCRIPT_KEY).catch(() => {}))}>
            Clear the text
          </Text>
        ) : null}
        {serverAsr ? (
          <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>
            Words: written live by the khutbah server’s Arabic recogniser, from this device’s microphone. Put it close to the imam’s microphone or the mixer.
          </Text>
        ) : asrReady ? (
          <>
            <Text style={{ color: t.text, fontWeight: '700', marginTop: 6 }}>Words</Text>
            <View style={styles.chips}>
              <Chip label="Accurate (half a minute behind)" on={accurate} onPress={() => setAccurate(true)} />
              <Chip label="Instant only" on={!accurate} onPress={() => setAccurate(false)} />
            </View>
            <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>
              Accurate: the khutbah server’s own recogniser rewrites each half minute much better than the browser, also through a loudspeaker. Listeners see the browser’s draft until then.
            </Text>
          </>
        ) : null}
        {formError ? <Text style={{ color: t.live }}>{formError}</Text> : null}
        <View style={styles.row}>
          <Button label={busy ? 'Starting…' : 'Start live khutbah'} icon="mic" onPress={start} />
          <Button label="Mosque dashboard" icon="mosque" kind="secondary" onPress={() => router.push('/mosque')} />
        </View>
        <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>
          {serverAsr
            ? 'The microphone’s sound streams to the khutbah server, which has it written out live by a speech recognition service. The khutbah server keeps no recording.'
            : asrReady && accurate
            ? 'Speech is recognised by this browser (Chrome or Edge) and, for accurate words, by the khutbah server, which gets the audio half a minute at a time. No recording is kept.'
            : 'Speech is recognised by this browser (Chrome or Edge). The words, not the audio, go to the khutbah server; no recording is kept.'}
        </Text>
      </Card>
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.background }} contentContainerStyle={[column, { padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }]}>
      <Stack.Screen options={{ title }} />
      {children}
    </ScrollView>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>{children}</View>;
}

function StatusLine({ icon, ok, warn, text }: { icon: 'mic' | 'globe'; ok: boolean; warn: boolean; text: string }) {
  const t = useTheme();
  const color = ok ? t.ok : warn ? t.warn : t.muted;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityLiveRegion="polite">
      <Icon name={icon} size={18} color={color} />
      <Text style={{ color, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: 18, gap: 12 },
  h2: { fontSize: 19, fontWeight: '700' },
  label: { fontWeight: '700', fontSize: 12, letterSpacing: 1 },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' },
  formRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  liveWrap: { flex: 1, width: '100%', maxWidth: 1280, alignSelf: 'center', gap: 12, padding: 14 },
});
