# Khutbah App: Enhancement Plan (from the global research)

*24 Oct 2026. Based on [RESEARCH-GLOBAL.md](RESEARCH-GLOBAL.md). Defaults below are my recommendations until you change them.*

## Positioning
**"The khutbah app you can trust."** Not just live captions (KhutbaLive does that for free), but captions that are checked: verified Qur'an text, graded hadith, scholar-reviewed translations, the imam's own script, and a strict privacy promise.

## Defaults (change any)
| Decision | Default |
|---|---|
| First market | UK / US / Canada mosques with South Asian and mixed congregations, plus phone mode for South Asian expats in the Gulf |
| Business model | Free for worshippers always; free basic tier for mosques; paid mosque tier (review workflow, branded archive, analytics, multi-room, donations); ministry licences later |
| Spoken languages at launch | Arabic, English, Urdu |
| Translation languages at launch | English, Urdu, Roman Urdu, Hindi, Bengali, Arabic |
| Phone-listening mode | Yes, alongside the mosque feed |
| Reviewers | Each mosque appoints its own reviewer; app shows who approved |

## Phase 1: Upgrade the app we have (1–2 weeks, no backend services needed)
1. **Trust layer in the UI:** review badge on every line ("automatic", "reviewed by [mosque]", "verified"), tappable Qur'an cards (Arabic + licensed translation + surah:ayah), hadith cards (collection, number, grading).
2. **Khutbah mode:** full-screen, no notifications, nothing else reachable during the khutbah, dimmed screen. Answers the fiqh "fidgeting" concern.
3. **Any spoken language:** data model gets a `sourceLang` (ar, en, ur), so an English khutbah can be translated to Urdu/Bengali and an Urdu bayan to English.
4. **Add Bengali**, keep Roman Urdu and Hindi; remember the chosen language; default to the phone's language.
5. **Readability:** bundled Arabic font, text-size control, "Arabic only / translation only / both", follow-live with "Jump to live".
6. **Share to WhatsApp:** a line or the summary as an image card.
7. **Privacy screen:** no account to listen, no location, audio never used for training, mosque owns its archive.
8. Polish fixes from the earlier review (seekable player, speed, escaping on the TV page, tests).

## Phase 2: Build the real engine (6–8 weeks)
1. **Speech-to-text benchmark on real mosque audio:** Soniox, Speechmatics, Google, ElevenLabs, Azure. Pick on accuracy for classical Arabic and Urdu, then cost.
2. **Qur'an verse matcher:** detect recitation and snap to the canonical verse and translation.
3. **Imam script upload:** imam (or ministry) uploads the khutbah before Friday; it's translated and reviewed in advance; on Friday the live speech is aligned to the approved text. Falls back to live AI when the imam goes off-script.
4. **Two ways to listen:** mosque feed (best quality) and phone mode (your phone's mic, for mosques not signed up). Phone mode shows "Invite your mosque" to convert mosques.
5. **Mosque dashboard:** go live, QR poster, TV mode, review queue, archive, listener count per language.
6. **Translated audio in earbuds** (text-to-speech per language) for women's sections, overflow rooms and elders.
7. **AI summary and kids' version** after each khutbah, grounded in the transcript, sent to review.

## Phase 3: Pilot (6–8 weeks, 2–3 mosques)
Measure: weekly listeners, languages used, caption accuracy on reviewed lines, imam and committee feedback, retention after 4 Fridays.

## Phase 4: Grow
Mawaqit / Masjidbox screen integration, offline and local Wi-Fi mode, Q&A on the khutbah, search across khutbahs, donations, more languages (Somali, Swahili, Hausa, Indonesian, Turkish, French), ministry pitch (UAE, Qatar, Saudi, Malaysia).

## What we really need (not code)
1. **Real khutbah recordings** (10–20, Arabic, English and Urdu) to benchmark speech recognition. Most important single input.
2. **2–3 pilot mosques** and an imam willing to share scripts in advance.
3. **1–2 scholars or trusted reviewers** for the review workflow and to vouch for the app.
4. **Accounts and keys:** speech-to-text provider, Anthropic (Claude), Quran.com / Quran Foundation API, sunnah.com API, LiveKit, Supabase.
5. **Apple and Google developer accounts** ($99/yr and $25 one-time) to publish.
6. **Privacy policy and consent text** (GDPR in UK/EU) for recording and storing khutbahs.
7. **Running cost estimate:** speech-to-text is about $0.12–1.60 per hour of khutbah, so a mosque costs roughly $1–10 a month in speech recognition; translation and hosting add a little on top.
