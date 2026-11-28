# Khutbah App: What It Does, How to Improve It, and Why It Matters

*Review of the starter in `khutbah-app/app/` as of 24 Oct 2026. Live demo: https://claude.ai/artifact/13XpoQaHrX2j8shYATGzZu*

---

## 1. The problem

Every Friday, millions of Muslims sit through a khutbah they cannot fully understand.

- **The language gap.** Khutbahs are often delivered fully or partly in Arabic, and most of the world's Muslims do not speak it. In mixed communities (South Asian, African, convert, and student congregations in the UK, US, Gulf and Europe) the imam picks one language and part of the room is left out.
- **Jumu'ah is compulsory, and the khutbah is its core.** People attend every week but walk away with only fragments: a few Qur'an verses they recognise and little of the actual message.
- **It is gone once it ends.** Most mosques do not record, transcribe or archive khutbahs. If you missed a point, arrived late, or want to share it with family, there is nothing to go back to.
- **References get lost.** Imams quote Qur'an and Hadith constantly. Listeners rarely know which surah, which verse, or which hadith collection it came from, so they cannot study it further.
- **Mosques have no simple tool for this.** Live human interpreters are rare and costly. Generic captioning apps do not know classical Arabic, Qur'anic recitation, or Islamic terms, and do not mark what has been checked by a scholar.
- **Accessibility.** Deaf and hard-of-hearing worshippers, and people sitting far from a poor PA system, get little or nothing.

## 2. The solution

A mobile app (iOS and Android) plus a mosque-side screen that turns each khutbah into something everyone in the room can follow, and something anyone can come back to later.

| Problem | How the app solves it |
|---|---|
| I don't understand Arabic | Live Arabic captions with a translation in my language (English, Urdu, Roman Urdu, Hindi to start) on my phone, during the khutbah |
| The room speaks many languages | Each person picks their own language; the imam doesn't have to choose |
| Joining has to be instant | Scan the QR on the mosque TV/poster or type a short code. No signup |
| I missed part of it / want to revisit | Every khutbah is archived with audio and a transcript that highlights in sync; tap any line to jump there |
| Which verse / hadith was that? | Qur'an and Hadith references are shown on the exact line, with the source |
| Can I trust the translation? | Every reference and translation shows a review status (auto-suggested, scholar-reviewed, verified). Live captions are clearly labelled "automatic, may contain errors" |
| I want the main message | Summary and key lessons after each khutbah |
| Not everyone has a phone out | A TV caption screen for the mosque hall with big text and the join QR |
| Deaf / hard of hearing | Captions are the whole product, not an add-on |

**Why an app, and why this one:** generic tools (YouTube auto-captions, Google Translate, live interpreters) either don't run inside the mosque in real time, don't handle classical Arabic and Qur'an recitation, or give no signal of religious accuracy. This app is built specifically around the khutbah: it knows when a Qur'an verse is being recited and replaces machine translation with the canonical text and an established translation, it keeps scholars in the loop, and it gives the mosque a weekly archive it owns.

---

## 3. What the app does today (from the code)

This is a working starter: a React Native / Expo app (`app/src/`) and a small Node demo server (`app/server/index.mjs`) that stands in for the real speech pipeline.

**Mobile app (4 screens)**
- **Home** (`src/app/index.tsx`): "Join live khutbah" button, language picker (English, اردو, Roman Urdu, हिन्दी), and a list of recorded khutbahs from the server with speaker, mosque, date and length. Shows a clear error if the server can't be reached.
- **Join** (`src/app/join.tsx`): scans a mosque QR with the camera (`khutbah://live/CODE` or any link ending in the code), or lets you type the code. Checks the code exists before opening the live screen.
- **Live captions** (`src/app/live/[code].tsx` + `src/lib/use-live-captions.ts`): Arabic arrives word by word, then the finished line appears with its translation and any Qur'an/Hadith reference. Status pill (Connecting, LIVE, Reconnecting, Khutbah ended), late joiners receive everything already said, auto-reconnect every 2 seconds if the connection drops, older lines fade, "Automatic captions may contain errors" footer.
- **Recorded khutbah** (`src/app/khutbah/[id].tsx`): audio player with play/pause and progress bar, transcript that highlights and auto-scrolls with the audio like synced lyrics (stops following when you scroll yourself), tap a line to play from there, summary and key lessons, and a sample-content warning note.
- **Shared pieces:** line card with Arabic (right-to-left), translation (right-to-left for Urdu), and reference badges with review status (`src/components/segment-view.tsx`); light and dark theme in green and gold (`src/lib/theme.ts`).

**Demo server**
- REST API for the khutbah list, one khutbah, and live session lookup.
- A simulated live stream over WebSocket that loops one 90-second sample khutbah ("Sincerity of Intention") on a shared clock, so all listeners see the same moment. Messages: `hello`, `partial`, `final`, `ended`, `reset`. The real pipeline can replace it without changing the app.
- A **TV caption page** (`/tv/DEMO01`, `?lang=ur` for Urdu) with large captions and the join QR.
- Placeholder audio is silent; the sample translations, summary and references are demo data and need scholar review.

**Not built yet:** real speech recognition and translation, live audio, mosque accounts or a broadcaster mode, user accounts and saved khutbahs, notifications, search, AI-generated summaries, offline use, and store builds.

---

## 4. How to improve it

### A. Fixes and polish in the current code (small, do first)
1. **Remember the chosen language.** It resets to English on every launch (`src/lib/languages.tsx` keeps it in memory only). Save it on the device and default to the phone's language.
2. **Bundle an Arabic font** (Amiri or Noto Naskh Arabic). The app uses the system font; the TV page names Amiri but doesn't load it, so diacritics can look poor.
3. **Text size control and "Arabic only / translation only" toggle** on the live and recorded screens. Older worshippers and the TV both need bigger text.
4. **Tappable references.** Badges are labels only; tapping should open the full verse (Arabic + translation) or the hadith with collection, number and grading.
5. **Live screen auto-scroll** always jumps to the bottom, even if the user scrolled up to reread. Pause following on manual scroll, like the recorded screen already does, with a "Jump to live" button.
6. **Seekable progress bar** and 10-second back/forward on the recorded player; playback speed (0.75x to 1.5x); background audio and lock-screen controls.
7. **Summaries in every language.** Only English exists in the sample; other languages show "not yet available".
8. **Escape caption text on the TV page.** It inserts text with `innerHTML`; fine for sample data, but real speech-to-text output must be escaped.
9. **Tests and CI** for the session-code parser, live-caption reducer and API client, plus a typecheck in CI.

### B. Pilot features (to run in 2 or 3 real mosques)
1. **Real caption pipeline:** mosque audio into LiveKit, streaming Arabic speech-to-text (benchmark Azure, Speechmatics and Google on real mosque audio), a Qur'an verse matcher, then translation. Keep the same WebSocket messages so the app doesn't change.
2. **Listen to live audio in the app** with headphones, useful in overflow rooms, at the back of the hall, or for women's sections with weak speakers.
3. **Broadcaster mode for the mosque:** start/stop a session from a phone, print a QR poster, open TV mode, see listener count.
4. **Mosque dashboard and review queue:** after each khutbah the transcript, translations and references go to the imam or an appointed reviewer, who approves before it becomes public.
5. **Accounts and favourites:** follow your mosques, save khutbahs, bookmark lines.
6. **Jumu'ah reminders:** push notification before the khutbah at the mosques you follow, with a one-tap join.
7. **AI summary, key lessons and Roman Urdu** generated with Claude after each khutbah, grounded only in the transcript, then reviewed.

### C. Growth features (make it a weekly habit, not a one-off)
1. **Search across all khutbahs** by topic, verse or phrase ("khutbahs about patience", "Surah Al-Asr").
2. **Ask about this khutbah:** Q&A grounded in the transcript with line citations, which refuses to issue rulings and points to the imam.
3. **Topic pages and learning paths** built from the archive, plus related khutbahs and bayans.
4. **Share a line or a summary** as an image to WhatsApp, the main channel these communities use.
5. **Offline downloads** for travel and poor signal.
6. **More languages** (Bengali, Indonesian, Malay, Turkish, French, Somali, Swahili, Pashto). The data model already accepts any language code, so this is mostly config and translation quality testing.
7. **Multi-speaker bayans, dars and Ramadan taraweeh summaries**, not only Friday khutbahs.
8. **Mosque analytics:** listeners per language, which helps a mosque understand its community and plan bilingual khutbahs.
9. **Accessibility:** screen reader labels throughout, high-contrast mode, haptic cue when a new line arrives.

### D. Trust and safety (needed from day one)
- Clear labels on anything automatic, and review status on every reference.
- Qur'an recitation always shown with the canonical text and a licensed translation, never machine-translated.
- Hadith always shown with collection, number and grading.
- The mosque owns and approves its archive; nothing becomes public without its review.
- Privacy: no account needed to listen live; minimal data collected.

---

## 5. Suggested order

1. **Now (1–2 weeks):** the polish items in 4A, plus EAS builds to put the app on test phones.
2. **Pilot (6–10 weeks):** real speech pipeline, broadcaster mode, review queue, accounts and reminders with 2–3 mosques. Measure caption accuracy and how many worshippers join each week.
3. **After the pilot:** search, Q&A, sharing, more languages and offline, based on what pilot users actually use.

## 6. One-paragraph pitch

> Every Friday, millions of Muslims listen to a khutbah they can't fully understand. Khutbah gives every worshipper live captions and a translation in their own language, right on their phone, by scanning a QR at the mosque. Qur'an and Hadith are identified on the spot, with scholar review shown clearly, and every khutbah is saved with a synced transcript, summary and key lessons to revisit and share. Mosques get a simple way to reach their whole community, in every language, every week.
