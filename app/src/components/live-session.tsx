import { router } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text as Span,
  View,
} from "react-native";

import { Icon } from "@/components/icon";
import { FollowScroll } from "@/components/live-text";
import { Display, Text } from "@/components/text";
import { ArabicText, TranslationText } from "@/components/ui";
import { LANGUAGES, TEXT_SIZES, useSettings } from "@/lib/languages";
import { fonts, useTheme } from "@/lib/theme";

// The live khutbah screen in the design prototype's look (demo/index.html, "Live"): a header with the
// masjid, a LIVE tag and translation tabs; the khutbah sentence by sentence, each with its Arabic and
// its translation beneath, recited Qur'an marked in gold with its reference; a footer with pause, the
// clock and stop. Used by Listen with my phone (listen.tsx) and a mosque's broadcast (live/[code].tsx).
// Only the look lives here: each screen keeps its own listening, connection and translation logic.

const NATIVE = Platform.OS !== "web";

/** "#9A7428" at an alpha, for the verse tint and border (RN has no color-mix). */
export function alpha(hex: string, a: number) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Back from a live screen: to the previous screen, or home when it was opened from a link or a QR code. */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export type LiveTone = "live" | "quiet" | "warn";

/** The red LIVE tag with its breathing dot; other states (PAUSED, RECONNECTING…) are quieter. */
export function LiveTag({ label, tone }: { label: string; tone: LiveTone }) {
  const t = useTheme();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (tone !== "live") return;
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 2400,
        easing: Easing.out(Easing.quad),
        useNativeDriver: NATIVE,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [tone, pulse]);
  const color = tone === "live" ? t.live : tone === "warn" ? t.gold : t.muted;
  return (
    <View
      style={styles.tag}
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      <View style={[styles.tagDot, { backgroundColor: color }]}>
        {tone === "live" && (
          <Animated.View
            style={[
              styles.tagRing,
              {
                borderColor: color,
                opacity: pulse.interpolate({
                  inputRange: [0, 0.4, 1],
                  outputRange: [0, 0.7, 0],
                }),
                transform: [
                  {
                    scale: pulse.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.6, 1.9],
                    }),
                  },
                ],
              },
            ]}
          />
        )}
      </View>
      <Text
        style={{ color, fontSize: 11, fontWeight: "700", letterSpacing: 1.1 }}
      >
        {label}
      </Text>
    </View>
  );
}

/** Translation languages as the prototype's four equal tabs (English, اردو, हिंदी, Roman) with a sliding highlight; the listener's own language is added when it is another. */
export function LanguageTabs({ available }: { available?: string[] }) {
  const t = useTheme();
  const { language, setLanguage } = useSettings();
  const order = ["en", "ur", "hi", "ur-Latn"];
  const four = order.filter((c) => !available?.length || available.includes(c));
  const options = four
    .map((c) => LANGUAGES.find((l) => l.code === c)!)
    .filter(Boolean);
  if (!options.some((l) => l.code === language.code)) options.push(language);
  const index = Math.max(
    0,
    options.findIndex((l) => l.code === language.code),
  );
  const [width, setWidth] = useState(0);
  const tabW = width ? (width - 6) / options.length : 0;
  const x = useRef(new Animated.Value(index * tabW)).current;
  useEffect(() => {
    if (!tabW) return;
    if (reduceMotion) x.setValue(index * tabW);
    else
      Animated.spring(x, {
        toValue: index * tabW,
        useNativeDriver: NATIVE,
        damping: 16,
        stiffness: 180,
        mass: 0.9,
      }).start();
  }, [index, tabW, x]);
  const label = (l: (typeof LANGUAGES)[number]) =>
    l.code === "ur-Latn" ? "Roman" : l.code === "en" ? "English" : l.native;
  return (
    <View
      style={[
        styles.langBox,
        { backgroundColor: t.cardAlt, borderColor: t.border },
      ]}
      accessibilityRole="tablist"
      accessibilityLabel="Translation language"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {tabW > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.langInd,
            {
              width: tabW,
              backgroundColor: t.accent,
              transform: [{ translateX: x }],
            },
          ]}
        />
      )}
      {options.map((l) => {
        const on = l.code === language.code;
        return (
          <Pressable
            key={l.code}
            accessibilityRole="tab"
            accessibilityLabel={l.label}
            {...(Platform.OS === "web"
              ? { "aria-selected": on }
              : { accessibilityState: { selected: on } })}
            onPress={() => setLanguage(l.code)}
            style={[
              styles.langTab,
              { flex: 1 },
              !tabW && on && { backgroundColor: t.accent },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                {
                  color: on ? t.accentText : t.muted,
                  fontSize: 13,
                  fontWeight: "600",
                },
                l.rtl && {
                  fontFamily: l.code === "ur" ? fonts.urdu : fonts.arabic,
                  fontSize: 12,
                  lineHeight: 22,
                  fontWeight: "normal",
                },
              ]}
            >
              {label(l)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export type ListenView = "both" | "spoken" | "translation";

/** What to show: both, the spoken language only, or the translation only. */
function ViewChips({
  view,
  onView,
  spokenName,
}: {
  view: ListenView;
  onView: (v: ListenView) => void;
  spokenName: string;
}) {
  const t = useTheme();
  const views: { v: ListenView; label: string; a11y: string }[] = [
    { v: "both", label: "Both", a11y: "Show both paragraphs" },
    { v: "spoken", label: spokenName, a11y: `Show ${spokenName}` },
    { v: "translation", label: "Translation", a11y: "Show Translation" },
  ];
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {views.map((x) => {
        const on = view === x.v;
        return (
          <Pressable
            key={x.v}
            onPress={() => onView(x.v)}
            accessibilityRole="button"
            accessibilityLabel={x.a11y}
            {...(Platform.OS === "web"
              ? { "aria-pressed": on }
              : { accessibilityState: { selected: on } })}
            style={[
              styles.viewChip,
              {
                flex: 1,
                borderColor: on ? t.accent : t.border,
                backgroundColor: on ? alpha(t.accent, 0.1) : "transparent",
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{
                color: on ? t.accent : t.muted,
                fontSize: 12.5,
                fontWeight: "700",
              }}
            >
              {x.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The prototype's A / A text size buttons. */
function SizeButtons() {
  const t = useTheme();
  const { settings, update } = useSettings();
  const i = TEXT_SIZES.indexOf(settings.textSize);
  const size = (d: number) =>
    update({
      textSize: TEXT_SIZES[Math.min(TEXT_SIZES.length - 1, Math.max(0, i + d))],
    });
  return (
    <View style={{ flexDirection: "row", gap: 4 }}>
      <Pressable
        onPress={() => size(-1)}
        disabled={i <= 0}
        accessibilityRole="button"
        accessibilityLabel="Smaller text"
        style={[
          styles.sizeBtn,
          { borderColor: t.border },
          i <= 0 && { opacity: 0.4 },
        ]}
      >
        <Display style={{ color: t.text, fontSize: 13 }}>A</Display>
      </Pressable>
      <Pressable
        onPress={() => size(1)}
        disabled={i >= TEXT_SIZES.length - 1}
        accessibilityRole="button"
        accessibilityLabel="Bigger text"
        style={[
          styles.sizeBtn,
          { borderColor: t.border },
          i >= TEXT_SIZES.length - 1 && { opacity: 0.4 },
        ]}
      >
        <Display style={{ color: t.text, fontSize: 19 }}>A</Display>
      </Pressable>
    </View>
  );
}

// Bar heights of the sound wave: a fixed, natural-looking spread (low, high) per bar.
const WAVE = Array.from({ length: 30 }, (_, i) => {
  const r = (n: number) =>
    (((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1) + 1) % 1;
  return {
    lo: 0.22 + 0.3 * r(1),
    hi: 0.45 + 0.55 * r(2),
    o: 0.55 + 0.45 * r(3),
  };
});

/** The prototype's sound wave: bars that move while the khutbah is heard, flat and quiet otherwise. */
function Wave({
  active,
  label,
  hint,
}: {
  active: boolean;
  label: string;
  hint?: string;
}) {
  const t = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active || reduceMotion) {
      v.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(v, {
        toValue: 1,
        duration: 1100,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: NATIVE,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [active, v]);
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }} accessibilityLabel={label}>
      <View style={styles.wave}>
        {WAVE.map((b, k) => (
          <Animated.View
            key={k}
            style={[
              styles.waveBar,
              {
                backgroundColor: active ? t.accent : t.border,
                opacity: active ? b.o : 1,
                transform: [
                  {
                    scaleY: active
                      ? v.interpolate({
                          inputRange: [0, 0.5, 1],
                          outputRange:
                            k % 2 ? [b.lo, b.hi, b.lo] : [b.hi, b.lo, b.hi],
                        })
                      : 0.16,
                  },
                ],
              },
            ]}
          />
        ))}
      </View>
      {!!hint && (
        <Text numberOfLines={1} style={{ color: t.muted, fontSize: 11 }}>
          {hint}
        </Text>
      )}
    </View>
  );
}

/** The top of a live screen: back, the masjid (or source) and what it is, the status tag, then the tabs and tools. */
export function LiveHeader({
  title,
  subtitle,
  tag,
  top,
  children,
}: {
  title: string;
  subtitle?: string;
  tag?: { label: string; tone: LiveTone };
  top: number;
  children?: ReactNode;
}) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.head,
        { paddingTop: top + 8, backgroundColor: t.background },
      ]}
    >
      <View style={styles.titleRow}>
        <Pressable
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          style={styles.back}
        >
          <Icon name="back" size={22} color={t.text} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Display
            numberOfLines={1}
            style={{ color: t.text, fontSize: 20, lineHeight: 25 }}
          >
            {title}
          </Display>
          {!!subtitle && (
            <Text numberOfLines={1} style={{ color: t.muted, fontSize: 12 }}>
              {subtitle}
            </Text>
          )}
        </View>
        {tag && <LiveTag label={tag.label} tone={tag.tone} />}
        <ThemeButton />
      </View>
      {children}
    </View>
  );
}

/** Light or dark in one tap, for a bright courtyard or a dim prayer hall (saved in Settings › Appearance). */
export function ThemeButton() {
  const t = useTheme();
  const { update } = useSettings();
  return (
    <Pressable
      onPress={() => update({ appearance: t.night ? "day" : "night" })}
      accessibilityRole="button"
      accessibilityLabel={
        t.night ? "Switch to light theme" : "Switch to dark theme"
      }
      hitSlop={6}
      style={({ pressed }) => [
        styles.theme,
        { borderColor: t.border, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Icon
        name={t.night ? "sun" : "moon"}
        size={18}
        color={t.night ? t.gold : t.text}
      />
    </Pressable>
  );
}

/** A short notice under the header: an error, the mosque pausing, the sample. */
export function LiveNote({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "warn";
}) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.note,
        {
          backgroundColor: tone === "warn" ? t.goldSoft : t.cardAlt,
          borderColor: t.border,
        },
      ]}
    >
      <Icon
        name={tone === "warn" ? "alert" : "info"}
        size={16}
        color={t.gold}
      />
      <Text style={{ color: t.text, flex: 1, fontSize: 13, lineHeight: 19 }}>
        {children}
      </Text>
    </View>
  );
}

/** Three soft dots: words or a translation are on their way. */
export function Dots({ color, end }: { color?: string; end?: boolean }) {
  const t = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: NATIVE,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  const c = color ?? t.accent;
  return (
    <View
      style={[styles.dots, { alignSelf: end ? "flex-end" : "flex-start" }]}
      accessibilityLabel="More words are coming"
    >
      {[0, 1, 2].map((k) => (
        <Animated.View
          key={k}
          style={[
            styles.dot,
            {
              backgroundColor: c,
              opacity: v.interpolate({
                inputRange: [0, (k + 1) / 4, (k + 2) / 4, 1],
                outputRange: [0.3, 1, 0.3, 0.3],
              }),
            },
          ]}
        />
      ))}
    </View>
  );
}

// Reduce motion (system setting): new words and translations appear without the fade.
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((r) => (reduceMotion = r))
  .catch(() => {});

/** Fades in and rises 4 px when it first appears, like new words in the prototype (400 ms, soft ease-out). */
function FadeIn({ children, style }: { children: ReactNode; style?: object }) {
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 400,
      easing: Easing.bezier(0.05, 0.7, 0.1, 1),
      useNativeDriver: NATIVE,
    }).start();
  }, [v]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [
            {
              translateY: v.interpolate({
                inputRange: [0, 1],
                outputRange: [4, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export type LinePiece = { text: string; quran?: boolean };
export type LineTranslation = {
  key: string;
  text: string;
  quran?: boolean;
  ref?: string;
};

/** One sentence of the khutbah: its words (Qur'an in the verified text) and, beneath, its translation. */
export function LiveLine({
  spoken,
  spokenLang,
  partial,
  verseRefs,
  translations,
  lang,
  pending,
  stop,
}: {
  /** Closes the sentence (".", "۔") unless it ends in a verse or already ends with a mark: the imam paused here. */
  stop?: string;
  /** The words as shown; null hides them (Show: Translation). */
  spoken: LinePiece[] | null;
  spokenLang: string;
  /** Words still arriving: shown softer, with dots. */
  partial?: boolean;
  /** References of the Qur'an recited or quoted here ("Āl ʿImrān 3:102"); the line is marked as a verse. */
  verseRefs?: string[];
  /** Null hides the translation (Show: Arabic). */
  translations: LineTranslation[] | null;
  lang: string;
  /** The translation is still on its way. */
  pending?: boolean;
}) {
  const t = useTheme();
  const verse = !!verseRefs?.length;
  const quran = { fontFamily: fonts.quran, color: t.quran };
  const arabic = spokenLang === "ar";
  const last = spoken?.[spoken.length - 1];
  const close =
    stop &&
    last &&
    !last.quran &&
    !partial &&
    !/[.!?؟۔।"”’)\]﴾﴿:;,،…]$/.test(last.text.trim())
      ? stop
      : "";
  const words = spoken?.length ? (
    <>
      {spoken.map((p, k) => (
        <Span key={k} style={p.quran ? quran : undefined}>
          {(k ? " " : "") +
            (partial && !p.quran && k === spoken.length - 1
              ? p.text.replace(/\S+\s*$/, "")
              : p.text)}
          {partial && !p.quran && k === spoken.length - 1 ? (
            <Span style={{ color: t.gold }}>
              {/\S+\s*$/.exec(p.text)?.[0] ?? ""}
            </Span>
          ) : null}
        </Span>
      ))}
      {close}
    </>
  ) : null;
  const shownTr = translations?.filter((x) => x.text) ?? [];
  if (!words && !shownTr.length && !(translations && pending) && !partial)
    return null;
  const Box = partial ? FadeIn : View;
  return (
    <Box
      style={[
        styles.line,
        verse && {
          backgroundColor: alpha(t.gold, t.night ? 0.12 : 0.08),
          borderColor: alpha(t.gold, 0.45),
        },
      ]}
    >
      {verse && (
        <View style={styles.vtag}>
          <Icon name="check" size={13} color={t.gold} />
          <Text
            numberOfLines={1}
            style={{
              color: t.gold,
              fontSize: 11.5,
              fontWeight: "700",
              letterSpacing: 0.4,
              flexShrink: 1,
            }}
          >
            Qur’an · {verseRefs!.join(", ")}
          </Text>
          <Text style={{ color: t.muted, fontSize: 11, marginLeft: "auto" }}>
            Verified text
          </Text>
        </View>
      )}
      {(words || partial) &&
        (arabic ? (
          <ArabicText size={23}>
            {words}
            {partial ? " " : null}
          </ArabicText>
        ) : (
          <TranslationText lang={spokenLang} size={17}>
            {words}
          </TranslationText>
        ))}
      {partial && <Dots end={arabic || spokenLang === "ur"} />}
      {translations && (shownTr.length > 0 || pending) && (
        <View style={{ marginTop: words ? 4 : 0 }}>
          {shownTr.length > 0 && (
            <FadeIn>
              <TranslationText lang={lang} size={16}>
                {shownTr.map((x, k) => (
                  <Span key={x.key}>
                    {k ? " " : ""}
                    <Span style={x.quran ? { color: t.quran } : undefined}>
                      {x.text}
                    </Span>
                    {x.ref ? (
                      <Span
                        style={{ color: t.faint, fontSize: 12 }}
                      >{` (${x.ref})`}</Span>
                    ) : null}
                  </Span>
                ))}
              </TranslationText>
            </FadeIn>
          )}
          {pending && <Dots color={t.faint} end={lang === "ur"} />}
        </View>
      )}
    </Box>
  );
}

/**
 * The prototype's footer: pause, the sound wave and A / A. The rest (what is happening and the clock,
 * what to show, read aloud, stop and save) sits behind "More", so the screen stays as calm as the design.
 */
export function LiveFooter({
  paused,
  onPause,
  status,
  indicator,
  active,
  activeLabel,
  hint,
  view,
  onView,
  spokenName,
  readAloud,
  onToggleRead,
  onStop,
  onFullScreen,
  bottom,
}: {
  paused: boolean;
  onPause: () => void;
  /** "Following live · 04:12" */
  status: string;
  /** Connection or microphone state, shown with the status under More. */
  indicator?: ReactNode;
  /** The khutbah is being heard (or received) right now: the wave moves. */
  active: boolean;
  /** What the wave means for a screen reader ("Hearing words"). */
  activeLabel: string;
  /** A short line under the wave when something needs the listener (point the phone at the speaker). */
  hint?: string;
  view: ListenView;
  onView: (v: ListenView) => void;
  spokenName: string;
  readAloud: boolean;
  onToggleRead: () => void;
  onStop: () => void;
  /** Shows only the khutbah and its translation, in big text (a TV or projector). */
  onFullScreen?: () => void;
  bottom: number;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View
      style={[
        styles.foot,
        {
          borderTopColor: t.border,
          backgroundColor: t.background,
          paddingBottom: bottom + 12,
        },
      ]}
    >
      {open && (
        <FadeIn
          style={[
            styles.more,
            { backgroundColor: t.card, borderColor: t.border },
          ]}
        >
          <View style={{ gap: 3 }}>
            <Text
              numberOfLines={1}
              style={{
                color: t.text,
                fontWeight: "700",
                fontSize: 13,
                fontVariant: ["tabular-nums"],
              }}
            >
              {status}
            </Text>
            {indicator}
          </View>
          <ViewChips view={view} onView={onView} spokenName={spokenName} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={onToggleRead}
              accessibilityRole="switch"
              accessibilityState={{ checked: readAloud }}
              aria-checked={readAloud}
              accessibilityLabel="Read the translation aloud"
              style={[
                styles.moreBtn,
                {
                  borderColor: readAloud ? t.gold : t.border,
                  backgroundColor: readAloud ? t.goldSoft : "transparent",
                },
              ]}
            >
              <Icon
                name="volume"
                size={18}
                color={readAloud ? t.gold : t.text}
              />
              <Text
                numberOfLines={1}
                style={{
                  color: readAloud ? t.gold : t.text,
                  fontWeight: "600",
                  fontSize: 13,
                  flexShrink: 1,
                }}
              >
                {readAloud ? "Reading aloud" : "Read aloud"}
              </Text>
            </Pressable>
            <Pressable
              onPress={onStop}
              accessibilityRole="button"
              accessibilityLabel="Stop and save"
              style={[styles.moreBtn, { borderColor: t.border }]}
            >
              <Icon name="stop" size={16} color={t.text} />
              <Text
                numberOfLines={1}
                style={{
                  color: t.text,
                  fontWeight: "600",
                  fontSize: 13,
                  flexShrink: 1,
                }}
              >
                Stop & save
              </Text>
            </Pressable>
          </View>
          {onFullScreen && (
            <Pressable
              onPress={() => {
                setOpen(false);
                onFullScreen();
              }}
              accessibilityRole="button"
              accessibilityLabel="Full screen: only the khutbah and translation, for a TV or projector"
              style={[styles.moreBtn, { borderColor: t.border }]}
            >
              <Icon name="focus" size={18} color={t.text} />
              <Text numberOfLines={1} style={{ color: t.text, fontWeight: "600", fontSize: 13, flexShrink: 1 }}>
                Full screen (TV)
              </Text>
            </Pressable>
          )}
        </FadeIn>
      )}
      <View style={styles.footRow}>
        <Pressable
          onPress={onPause}
          accessibilityRole="button"
          accessibilityLabel={paused ? "Resume" : "Pause"}
          style={({ pressed }) => [
            styles.round,
            {
              backgroundColor: t.accent,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            },
          ]}
        >
          <Icon
            name={paused ? "play" : "pause"}
            size={22}
            color={t.accentText}
          />
        </Pressable>
        <Wave
          active={active && !paused}
          label={paused ? "Paused" : activeLabel}
          hint={hint}
        />
        <SizeButtons />
        <Pressable
          onPress={() => setOpen(!open)}
          accessibilityRole="button"
          accessibilityLabel="More options"
          aria-expanded={open}
          style={[
            styles.sizeBtn,
            {
              borderColor: open ? t.accent : t.border,
              backgroundColor: open ? alpha(t.accent, 0.1) : "transparent",
            },
          ]}
        >
          <View style={{ flexDirection: "row", gap: 3 }}>
            {[0, 1, 2].map((k) => (
              <View
                key={k}
                style={{
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: open ? t.accent : t.text,
                }}
              />
            ))}
          </View>
        </Pressable>
      </View>
    </View>
  );
}

/** Phones: lights up while words arrive (a second microphone stream for a level meter can silence the recogniser). */
export function HearingWords({ on }: { on: boolean }) {
  const t = useTheme();
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
      accessibilityLabel={on ? "Hearing words" : "Waiting for words"}
    >
      <View
        style={{
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: on ? t.ok : t.border,
        }}
      />
      <Text
        numberOfLines={1}
        style={{ color: t.muted, fontSize: 11.5, flexShrink: 1 }}
      >
        {on
          ? "Hearing words"
          : "Waiting for words · point the phone at the speaker"}
      </Text>
    </View>
  );
}

/** Computers: a small loudness meter. */
export function LevelMeter({ level }: { level: number }) {
  const t = useTheme();
  const bars = 12;
  const on = level > 0.08;
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
      accessibilityLabel={on ? "Hearing sound" : "Quiet"}
    >
      <View
        style={{
          flexDirection: "row",
          gap: 2,
          alignItems: "center",
          height: 14,
        }}
      >
        {Array.from({ length: bars }, (_, i) => (
          <View
            key={i}
            style={{
              width: 3,
              borderRadius: 2,
              height: 3 + 11 * level * Math.sin((Math.PI * (i + 0.5)) / bars),
              backgroundColor: on ? t.accent : t.border,
            }}
          />
        ))}
      </View>
      <Text
        numberOfLines={1}
        style={{ color: t.muted, fontSize: 11.5, flexShrink: 1 }}
      >
        {on ? "Hearing sound" : "Quiet · point it at the speaker"}
      </Text>
    </View>
  );
}

/** Newest text scrolls in from below; the line half out of view at the top fades instead of being cut. */
export function TopFade({ color }: { color: string }) {
  return (
    <View pointerEvents="none" style={styles.fade}>
      {[0.92, 0.7, 0.45, 0.22, 0.08].map((o) => (
        <View key={o} style={{ flex: 1, backgroundColor: color, opacity: o }} />
      ))}
    </View>
  );
}

/**
 * Full screen for a TV or projector: only the khutbah and its translation, in big text, Arabic above.
 * On the web it also asks the browser for full screen; Esc, the browser's own exit or the faint
 * close button come back to the normal screen.
 */
export function BigKhutbah({ spoken, translation, onExit }: { spoken: ReactNode | null; translation: ReactNode | null; onExit: () => void }) {
  const t = useTheme();
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const el = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
    let entered = false;
    let closed = false;
    el.requestFullscreen?.().then(() => {
      entered = true;
      if (closed) document.exitFullscreen?.().catch(() => {});
    }, () => {});
    const onChange = () => {
      if (entered && !document.fullscreenElement) exitRef.current();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && exitRef.current();
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      closed = true;
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("keydown", onKey);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <View style={styles.big}>
        {spoken != null && (
          <View style={{ flex: translation != null ? 1.15 : 1 }}>
            <FollowScroll>{spoken}</FollowScroll>
            <TopFade color={t.background} />
          </View>
        )}
        {spoken != null && translation != null && <View style={{ height: 1, backgroundColor: t.border }} />}
        {translation != null && (
          <View style={{ flex: 1 }}>
            <FollowScroll>{translation}</FollowScroll>
            <TopFade color={t.background} />
          </View>
        )}
      </View>
      <Pressable onPress={onExit} accessibilityRole="button" accessibilityLabel="Exit full screen" style={[styles.bigExit, { borderColor: t.border }]}>
        <Icon name="close" size={18} color={t.muted} />
      </Pressable>
    </View>
  );
}

/** How much bigger the khutbah text is: a laptop gets a little more, full screen a lot (readable across a hall). */
export function liveTextScale(width: number, big: boolean) {
  if (big) return Math.min(3, Math.max(1.2, width / 700));
  return width >= 1100 ? 1.25 : 1;
}

const styles = StyleSheet.create({
  fade: { position: "absolute", top: 0, left: 0, right: 0, height: 36 },
  big: { flex: 1, width: "100%", maxWidth: 1800, alignSelf: "center", paddingHorizontal: 28, paddingVertical: 20, gap: 14 },
  bigExit: { position: "absolute", top: 10, right: 10, width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center", opacity: 0.6 },
  head: { paddingHorizontal: 14, paddingBottom: 8, gap: 10, zIndex: 2, width: "100%", maxWidth: 1240, alignSelf: "center" },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
  },
  back: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -6,
  },
  tag: { flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 4 },
  theme: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
  tagDot: { width: 9, height: 9, borderRadius: 5 },
  tagRing: {
    position: "absolute",
    left: -5,
    top: -5,
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 2,
  },
  langBox: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: 14,
    padding: 3,
    gap: 2,
  },
  langInd: {
    position: "absolute",
    top: 3,
    bottom: 3,
    left: 3,
    borderRadius: 11,
  },
  langTab: {
    minHeight: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  reading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  viewChip: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 1,
  },
  sizeBtn: {
    width: 36,
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  note: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginHorizontal: 12,
    marginBottom: 6,
  },
  line: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "transparent",
  },
  vtag: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  dots: { flexDirection: "row", gap: 4, paddingVertical: 6 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  foot: { paddingTop: 12, paddingHorizontal: 16, borderTopWidth: 1, gap: 10 },
  footRow: { flexDirection: "row", alignItems: "center", gap: 10, width: "100%", maxWidth: 1240, alignSelf: "center" },
  wave: {
    height: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    overflow: "hidden",
  },
  waveBar: { width: 3, height: 30, borderRadius: 2 },
  more: { borderWidth: 1, borderRadius: 18, padding: 12, gap: 12, width: "100%", maxWidth: 1240, alignSelf: "center" },
  moreBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 10,
  },
  round: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  side: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
