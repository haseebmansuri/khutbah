# Khutbah App: Global Research (problem, competitors, gaps, opportunities)

*Research date: 24 Oct 2026. Web research only; no app changes made. Figures come from the linked sources; anything marked "unverified" is general knowledge I could not confirm with a source in this pass.*

---

## 1. Headline findings

1. **The problem is real and large, but the idea is no longer new.** Since 2025 at least 14 products and government programmes have launched live khutbah translation. "First khutbah translation app" can no longer be the pitch.
2. **One competitor is free and already does most of our MVP.** KhutbaLive (Europe) gives mosques live transcription and translation in 50+ languages, Qur'an verse detection, an automatic archive, a mobile app and a TV app, all free and donation-funded.
3. **Governments are moving in.** Makkah's Grand Mosque translates the Friday sermon into 35 languages; Qatar (Minbar app, June 2026) and Sharjah (Minbar app, 40 languages, Feb 2025) launched AI sermon apps; UAE Awqaf has offered English and Urdu since 2018.
4. **Nobody owns trust yet.** No competitor shows a visible scholar-review status per line, per verse and per hadith. Our plan already has this. It is the clearest way to stand out.
5. **The source language is not always Arabic.** In the UK, US and South Asia, many khutbahs and the bayan before them are in English or Urdu. People left out are elders (who need Urdu, Bengali, Somali) or youth (who need English). Every competitor is built Arabic-first.
6. **Speech-to-text is cheap now** ($0.12 to $1.60 per hour), so cost is not a moat. Accuracy on classical Arabic and Qur'an recitation still is.
7. **Distribution belongs to the mosque-screen platforms.** Mawaqit runs 25,000+ mosque installations and 4M+ app users, free. Partnering with a platform like this beats competing with it.

---

## 2. The problem and who has it

### Size of the Muslim world
- About **2.0 billion Muslims (2020)**, 26% of the world. **59% live in Asia-Pacific**, only **about 1 in 5 in the Middle East and North Africa**. Indonesia, Pakistan and India alone hold a third of all Muslims. North America's Muslim population grew 52% in 2010 to 2020, the fastest of any region. ([Pew 2025](https://www.pewresearch.org/religion/2025/06/09/muslim-population-change/))
- So roughly 4 in 5 Muslims are not native Arabic speakers, while the khutbah is often fully or partly in Arabic.

### Why the khutbah stays in Arabic
- Most schools of fiqh require or strongly prefer the Friday khutbah in Arabic (Maliki and Shafi'i treat Arabic as a condition; Hanafi scholars split). Mufti Taqi Usmani argues for an Arabic khutbah with a local-language talk *before* it, not interpretation during it. ([IslamQA / Mufti Taqi](https://islamqa.org/hanafi/qibla-hanafi/35612/mufti-taqi-language-of-the-khutbah-a-detailed-answer/))
- Result: in many mosques the congregation hears an Arabic khutbah it doesn't understand, or a local-language bayan followed by a short formulaic Arabic khutbah.

### Is following a translation on a phone allowed?
- **Yes, with conditions.** Shaykh al-Barraak (IslamQA): permissible when the listener needs it to understand, and not used for anything else. ([IslamQA 233591](https://islamqa.info/en/answers/233591/ruling-on-following-the-translation-of-the-friday-khutbah-on-ones-cell-phone-whilst-listening-to-it))
- **AMJA** (Assembly of Muslim Jurists of America): no harm in screens, monitors or devices that translate the khutbah instantly, or listening to a translation on earbuds, for those who don't understand Arabic; sign-language interpreters may even be obligatory where possible. ([AMJA](https://www.amjaonline.org/?p=17860))
- Product implication: a strict "khutbah mode" (no notifications, no other features reachable, dimmed screen) answers the "it's fidgeting with your phone" objection.

### Who feels the problem most
| Group | Why | Evidence |
|---|---|---|
| **Gulf expats** | ~35M foreigners in the GCC (88% of UAE and Qatar). Largest groups: India 9.1M, Bangladesh 5M, Pakistan 4.9M. Khutbahs are in Arabic. | [Al Jazeera, Mar 2026](https://aljazeera.com/news/2026/3/9/where-do-the-35-million-foreigners-living-in-the-gcc-come-from) |
| UAE survey of khutbah listeners | **Urdu was the top requested language (55%)**; 92% had smartphones. | [Khaleej Times, 2018](https://www.khaleejtimes.com/uae/government/friday-sermon-to-be-translated-into-english-urdu-languages-in-uae) |
| **Western diaspora mosques** | Arab imam with a South Asian or African congregation, or an Urdu/Arabic khutbah that American-born youth and converts don't follow. | [MEF on US mosques](https://www.meforum.org/islamist-watch/in-us-mosques-a-debate-over-english) |
| **Europe** (NL, BE, DE, FR, UK) | Turkish, Moroccan, Arab, South Asian and convert congregations mixed. Most new startups target here. | [Bayaan](https://www.bayaan.ai/), [Fahm](https://fahm-al-khutbah.com/) |
| **Deaf and hard of hearing** | A deaf man at the UK's first BSL khutbah (2009) cried: "after 45 years, it was the first time he understood what the imam said." | [Islam Channel](https://islamchannel.tv/?p=16530), [East London Mosque](https://www.eastlondonmosque.org.uk/news/enhanced-provision-bsl-interpretation-friday-sermon) |
| **Pilgrims** | 2M+ Hajj pilgrims from 180 nations; Arafat sermon translated live into 35 languages. | [Dawn, 2025](https://www.dawn.com/news/1915413) |
| **Converts / new Muslims** | Usually neither Arabic nor the congregation's heritage language. | [MEF](https://www.meforum.org/islamist-watch/in-us-mosques-a-debate-over-english) |

**Where the need is low (unverified):** Turkey, Indonesia, Iran and much of Malaysia usually deliver the khutbah (or most of it) in the local language, so Arabic-to-local translation matters less there. They are a later market for archive, summaries and translation into other languages, not a launch market.

---

## 3. What exists today: competitors and what mosques use

### A. Mosque-fed live translation (mosque connects its microphone)
| Product | Where | Languages | Price | Notable |
|---|---|---|---|---|
| **KhutbaLive** | Europe (likely Switzerland) | 50+ | **Free** for mosques (donations) | Qur'an verse detection with a proper reference, Islamic terms kept, auto archive, mobile app, Android TV app, prayer times on TV, no worshipper signup. **Closest to our plan.** [site](https://khutbalive.com/en) |
| **Bayaan.ai** | Eindhoven, NL | 50+ | Custom | ~2.5s delay, QR join, hall displays, Studio for recorded uploads with SRT export, **donation campaigns and kiosk**. Rotterdam case: 1,200 listeners. [site](https://www.bayaan.ai/) |
| **Fahm** | Dresden, DE | 5 (EN, DE, UR, TR, RU) | Not listed | Deepgram STT + Claude Haiku translation, ~2.5s, QR, TV display. [site](https://fahm-al-khutbah.com/) |
| **TarjamAI** | Unknown | Unknown | Unknown | "Live Arabic translation for masjids", web app. [site](https://tarjam.ai/) |
| **Qudwah** | KeySol subsidiary | 40 to 80+ | Not listed | Live captions *and audio*, offline saved sermons, prayer tools, mosque locator; users can request their mosque be added. [site](https://www.qudwah.ai/) |
| **BAYAAN (open source)** | GitHub | 12 | Free / MIT | Mixer input, **runs on local mosque Wi-Fi**, uploads of **prepared sermon scripts** with reviewer approval, provider failover, optional TTS. [repo](https://github.com/GONTIME/BAYAAN-Real-time-khutbah-transaltion-STT-TTS) |
| **KUDO AI** (generic) | US | 70+ | Annual licence per room | Built for all houses of worship; glossary, QR, headphones or captions. [site](https://kudo.ai/solutions/live-speech-translation-for-houses-of-worship/) |

### B. Personal-phone apps (the user's own phone listens; no mosque setup)
| Product | Languages | Price | Notable |
|---|---|---|---|
| **Clear Khutbah** | Arabic to English only | Free 30 min/month; Premium $4.99/mo | Speechmatics + GPT-4o mini; 50+ Islamic terms kept; summaries; no ratings yet. [site](https://clearkhutbah.com/), [App Store](https://apps.apple.com/us/app/clear-khutbah-ai-translator/id6756271069) |
| **RecitID** | 52 | Paid after first khutbah | Recognises Qur'an recitation and reciter, verified Qur'an cards, can translate Makkah/Madinah livestreams. [site](https://recitid.ai/khutbah-translation) |
| **Baian** | AR, EN, UR, TR, FR, ID + | Subscription | Qur'an reference detection, share as image, Friday reminder; 100+ downloads. [Play](https://play.google.com/store/apps/details?id=ai.baian.app&hl=en) |

Weakness of this model: accuracy depends on where you sit and the PA system (RecitID itself tells users to sit closer).

### C. Governments and the Two Holy Mosques
- **Makkah and Madinah:** Friday sermon in **35 languages** via audio systems and digital platforms; FM radio channels; human translators in 21 languages; sign language; Manarat al-Haramain platform. ([APP](https://www.app.com.pk/?p=1022400), [Saudipedia](https://saudipedia.com/en/article/1508/religion/how-are-sermons-translated-in-the-two-holy-mosques))
- **Qatar Awqaf "Minbar" (June 2026):** AI translation to English, summaries, **simplified children's version**, Q&A on the sermon, live stream, archive; audio translation planned. ([QNA](https://qna.org.qa/en/News-Area/News/2026-6/8/ministry-of-awqaf-launches-minbar-app-to-expand-impact-of-friday-sermons))
- **Sharjah "Minbar" (Feb 2025):** instant translation in 40 languages, text or audio, during or after. ([Sharjah24](https://sharjah24.ae/en/Articles/2025/02/07/DIA-launches-Sharjah-Minbars-initiative))
- **UAE Awqaf (since 2018):** English and Urdu in the AWQAF app (~500k users). ([Khaleej Times](https://www.khaleejtimes.com/uae/government/friday-sermon-to-be-translated-into-english-urdu-languages-in-uae))

### D. What mosques already run (not translation, but they own the screens and the relationship)
- **Mawaqit:** 25K+ installations, 4M+ app users, 160+ countries, TV prayer-time screens, free non-profit waqf. No khutbah translation. ([Mawaqit](https://www.mawaqit.net/))
- **Masjidbox:** worshipper app (350k+ mosques listed), branded mosque apps, screens, donations, live streaming. No translation. ([Masjidbox](https://masjidbox.com/blog/mosque-management-software-the-complete-guide))
- Others: Masjidal, ConnectMazjid, Mohid (prayer times, donations, events).
- **Human options:** BSL interpreters (East London Mosque since 2009), occasional bilingual imams, printed translations.

### E. Lessons from the church market
- About **200 US congregations** use Wordly; a small church pays **under $5,000/year**. OneAccord from **$150/month** for 5 hours; Polyglossia **$105/month** for 10 hours of one language. ([Religion News, 2025](https://religionnews.com/2025/03/18/live-ai-translation-comes-to-church/))
- Concerns raised there apply to us too: theological term accuracy (they fix it with glossaries and bilingual testers), and worry that it keeps language groups apart.

---

## 4. Technology reality check
- **Real-time STT price per hour (est.):** Soniox $0.12, ElevenLabs $0.39, Speechmatics $0.54, Google $0.54, AssemblyAI $0.62, Deepgram $0.75, OpenAI $1.02, **Azure $1.60** (the most expensive; our plan currently picks Azure). ([Soniox comparison](https://soniox.com/compare/stt/pricing), vendor-published, treat with care)
- **Classical Arabic is still hard.** On Qur'an audio, Whisper-Large-v3 scores ~17% word error and SeamlessM4T ~12%; a model trained on Qur'an data reached ~6.7%. Diacritics make it much worse. ([arXiv 2507.13977](https://arxiv.org/html/2507.13977v1))
- **So the winning trick is not better STT alone, it's matching.** Detect a Qur'an recitation and snap to the canonical verse; and when an imam has a written script (or a ministry publishes the unified khutbah in advance, as in UAE, Qatar, Egypt), align live speech to a translation that was reviewed *before* Friday.

## 5. Trust and privacy
- Muslim Pro was reported in 2020 to have had user location data sold via a broker to US military contractors, and French users sued. Muslim users remember this. ([Vice](https://vice.com/en/article/muslim-apps-location-data-military-xmode), [Dhaka Tribune](https://www.dhakatribune.com/world/europe/231188/french-users-sue-muslim-prayer-app-over-alleged-us))
- "No account to listen, no location tracking, audio never used for AI training, mosque owns its archive" should be a headline promise, not a footnote. In Europe, recording and storing sermons also needs a GDPR basis and imam consent.

---

## 6. Gaps nobody fills well (our opportunities)

| # | Gap | Who's closest | Our move |
|---|---|---|---|
| 1 | **Visible religious trust**: per-line review status, verified Qur'an text, hadith with grading | KhutbaLive (mentions reviewers vaguely), RecitID (verified Qur'an cards) | Make the review badges, scholar sign-off and "approved by [mosque]" the core brand |
| 2 | **Pre-approved script alignment**: imam or ministry uploads the khutbah before Friday, it's translated and reviewed, then live speech is aligned to it | BAYAAN open source (prepared sermons) | Near-perfect accuracy on Friday; a strong pitch to ministries with unified khutbahs |
| 3 | **Any source language**, not only Arabic (English khutbah to Urdu/Bengali/Somali for elders; Urdu bayan to English for youth) | Nobody | Covers UK/US/South Asian mosques where the khutbah is in English or the bayan in Urdu |
| 4 | **South Asian language depth**: Urdu, **Roman Urdu**, Hindi, Bengali, done well | Fahm and Baian have Urdu; nobody lists Roman Urdu | Target the Gulf's biggest expat groups and the UK/US South Asian majority |
| 5 | **Works with or without the mosque**: personal-phone mode where the mosque isn't signed up, mosque feed where it is | Competitors pick one model | Users bring demand ("62 people used this at your mosque last Friday"), which converts mosques |
| 6 | **Audio in earbuds** for women's sections, overflow rooms, elders who can't read small text | Qudwah, Sharjah | Translated voice (TTS) channel per language |
| 7 | **Works on bad internet**: local Wi-Fi mode, offline archive | BAYAAN open source | Matters in Africa, South Asia and basements |
| 8 | **Khutbah mode / adab**: no notifications, nothing else reachable during the khutbah | Nobody | Answers the fiqh objection; good for imam buy-in |
| 9 | **After Friday**: kids' version, summary in every language, WhatsApp share cards, Q&A grounded in the transcript | Qatar Minbar (kids, Q&A), Baian (share images) | Turn a 20-minute event into a weekly habit |
| 10 | **Plug into existing screens** (Mawaqit, Masjidbox) instead of a new TV app | Nobody | Instant reach to tens of thousands of mosques |
| 11 | **Deaf access** beyond captions | Human BSL only | Large-text caption mode now; partner with groups like Al Isharah later (sign-language avatars are not yet trustworthy) |
| 12 | **Mosque value beyond translation**: listener counts per language, donations | Bayaan (donations) | Analytics and optional donations are what a mosque committee pays for |

---

## 7. What this means for our plan

**Keep (already strong):** QR join without signup, Qur'an/Hadith references with review status, synced recorded archive, summaries, TV screen, Urdu/Roman Urdu/Hindi.

**Change or add:**
1. Lead with **trust** (review workflow, verified sources, privacy promise), not with "live captions".
2. Add **prepared-script upload and alignment** to the pilot.
3. Make the pipeline **source-language-agnostic** (Arabic, English, Urdu first).
4. Add a **personal-phone listening mode** alongside the mosque feed.
5. Re-benchmark STT: add **Soniox, Speechmatics, Google, ElevenLabs** next to Azure, on real mosque audio, because Azure is the priciest.
6. Add **khutbah mode**, **audio translation**, and **WhatsApp share**.
7. Explore a **partnership with Mawaqit or Masjidbox** for screens and reach.

**Business model options (a free competitor exists, so pick carefully):**
- Free for worshippers always.
- Free basic tier for mosques; paid tier for review workflow, branded archive, multiple rooms, analytics, donations.
- Government / ministry licences (UAE, Qatar, Saudi, Malaysia, Egypt): the largest contracts and they already publish unified khutbahs.
- Sponsorship / waqf funding, as Mawaqit and KhutbaLive do.

**Suggested beachhead (for you to confirm):** UK and North American mosques with South Asian and mixed congregations (English or Arabic khutbah, Urdu/Bengali/English needs), plus personal-phone mode for South Asian expats in the Gulf, where mosques are government-run and harder to sign up directly.

---

## 8. Questions to finalise before we build
1. **First market:** UK/US South Asian mosques, Gulf expats, or Europe (where Bayaan, Fahm and KhutbaLive are already active)?
2. **Business model:** free plus paid mosque tier, ministry licences, or donation/waqf?
3. **Source languages at launch:** Arabic only, or Arabic + English + Urdu?
4. **Personal-phone mode:** include it (faster growth, lower accuracy) or mosque-feed only?
5. **Scholar review:** do you have scholars or partner mosques who can review, or should the app let each mosque appoint its own reviewer?

---

## Sources
- Pew Research, Muslim population change (2025): https://www.pewresearch.org/religion/2025/06/09/muslim-population-change/
- Al Jazeera, foreigners in the GCC (2026): https://aljazeera.com/news/2026/3/9/where-do-the-35-million-foreigners-living-in-the-gcc-come-from
- Khaleej Times, UAE sermon translation (2018): https://www.khaleejtimes.com/uae/government/friday-sermon-to-be-translated-into-english-urdu-languages-in-uae
- IslamQA (Mufti Taqi Usmani), language of the khutbah: https://islamqa.org/hanafi/qibla-hanafi/35612/mufti-taqi-language-of-the-khutbah-a-detailed-answer/
- IslamQA 233591, translation on phone during khutbah: https://islamqa.info/en/answers/233591/ruling-on-following-the-translation-of-the-friday-khutbah-on-ones-cell-phone-whilst-listening-to-it
- AMJA, technology and the khutbah: https://www.amjaonline.org/?p=17860
- Middle East Forum, English in US mosques: https://www.meforum.org/islamist-watch/in-us-mosques-a-debate-over-english
- CREST, British mosques: https://crestresearch.ac.uk/resources/british-muslims-mosques
- East London Mosque, BSL khutbah: https://www.eastlondonmosque.org.uk/news/enhanced-provision-bsl-interpretation-friday-sermon
- Islam Channel, Al Isharah: https://islamchannel.tv/?p=16530
- Dawn, AI at Hajj (2025): https://www.dawn.com/news/1915413
- APP, Grand Mosque sermon in 35 languages: https://www.app.com.pk/?p=1022400
- Saudipedia, translation in the Two Holy Mosques: https://saudipedia.com/en/article/1508/religion/how-are-sermons-translated-in-the-two-holy-mosques
- QNA, Qatar Minbar app (2026): https://qna.org.qa/en/News-Area/News/2026-6/8/ministry-of-awqaf-launches-minbar-app-to-expand-impact-of-friday-sermons
- Sharjah24, Sharjah Minbars (2025): https://sharjah24.ae/en/Articles/2025/02/07/DIA-launches-Sharjah-Minbars-initiative
- KhutbaLive: https://khutbalive.com/en
- Bayaan.ai: https://www.bayaan.ai/
- Fahm: https://fahm-al-khutbah.com/
- TarjamAI: https://tarjam.ai/
- Qudwah: https://www.qudwah.ai/
- BAYAAN open source: https://github.com/GONTIME/BAYAAN-Real-time-khutbah-transaltion-STT-TTS
- KUDO for houses of worship: https://kudo.ai/solutions/live-speech-translation-for-houses-of-worship/
- Clear Khutbah: https://clearkhutbah.com/ and https://apps.apple.com/us/app/clear-khutbah-ai-translator/id6756271069
- RecitID: https://recitid.ai/khutbah-translation and https://recitid.ai/blog/choosing-a-khutbah-translation-app
- Baian (Google Play): https://play.google.com/store/apps/details?id=ai.baian.app&hl=en
- Mawaqit: https://www.mawaqit.net/
- Masjidbox guide: https://masjidbox.com/blog/mosque-management-software-the-complete-guide
- Religion News Service, AI translation in churches (2025): https://religionnews.com/2025/03/18/live-ai-translation-comes-to-church/
- Soniox STT pricing comparison: https://soniox.com/compare/stt/pricing
- arXiv 2507.13977, Classical/MSA Arabic ASR: https://arxiv.org/html/2507.13977v1
- Vice, Muslim apps location data (2020): https://vice.com/en/article/muslim-apps-location-data-military-xmode
- Dhaka Tribune, French users sue Muslim Pro: https://www.dhakatribune.com/world/europe/231188/french-users-sue-muslim-prayer-app-over-alleged-us
