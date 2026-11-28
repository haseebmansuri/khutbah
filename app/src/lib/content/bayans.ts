// Bayans from well-known scholars, by topic. We link to YouTube searches
// rather than embedding videos: the app does not host or vouch for any
// specific upload, and links keep working when channels re-upload. Listed for
// discovery across schools of thought, not as an endorsement.

export type Scholar = { slug: string; name: string; lang: 'English' | 'Urdu' | 'Urdu / Hindi'; region: string; known: string };

export const SCHOLARS: Scholar[] = [
  { slug: 'taqi-usmani', name: 'Mufti Muhammad Taqi Usmani', lang: 'Urdu', region: 'Pakistan', known: 'Hadith, fiqh, Islamic finance; translator of the Qur’an used in this app' },
  { slug: 'tariq-jameel', name: 'Maulana Tariq Jameel', lang: 'Urdu', region: 'Pakistan', known: 'Soft-hearted bayans on Allah’s mercy, Jannah and the prophets' },
  { slug: 'sajjad-nomani', name: 'Maulana Khalil-ur-Rahman Sajjad Nomani', lang: 'Urdu / Hindi', region: 'India', known: 'Tazkiyah, family, Muslims in India today' },
  { slug: 'israr-ahmed', name: 'Dr Israr Ahmed', lang: 'Urdu', region: 'Pakistan', known: 'Bayan ul-Qur’an: full tafsir lectures' },
  { slug: 'tariq-masood', name: 'Mufti Tariq Masood', lang: 'Urdu', region: 'Pakistan', known: 'Everyday fiqh questions answered simply' },
  { slug: 'menk', name: 'Mufti Ismail Menk', lang: 'English', region: 'Zimbabwe', known: 'Short, uplifting reminders on hope and character' },
  { slug: 'nouman-ali-khan', name: 'Nouman Ali Khan', lang: 'English', region: 'USA', known: 'Language and deeper meaning of the Qur’an' },
  { slug: 'omar-suleiman', name: 'Dr Omar Suleiman', lang: 'English', region: 'USA', known: 'Seerah, the Sahabah, the Firsts and Jannah series' },
  { slug: 'yasir-qadhi', name: 'Dr Yasir Qadhi', lang: 'English', region: 'USA', known: 'The full Seerah series, aqeedah and history' },
];

export type BayanTopic = { slug: string; title: string; query: string; why: string };

export const BAYAN_TOPICS: BayanTopic[] = [
  { slug: 'sadness', title: 'When you are sad', query: 'sadness hope Allah', why: 'Hope and comfort from the Qur’an.' },
  { slug: 'anxiety', title: 'Anxiety and worry', query: 'anxiety tawakkul', why: 'Trusting Allah with what you cannot control.' },
  { slug: 'parents', title: 'Parents', query: 'rights of parents', why: 'Our door to Jannah.' },
  { slug: 'marriage', title: 'Marriage', query: 'marriage nikah husband wife', why: 'Mercy and love between spouses.' },
  { slug: 'youth', title: 'Youth', query: 'youth Muslim', why: 'Faith in a distracted world.' },
  { slug: 'death', title: 'Death and the grave', query: 'death grave akhirah', why: 'Preparing for what is certain.' },
  { slug: 'jannah', title: 'Jannah', query: 'Jannah paradise', why: 'What Allah has prepared.' },
  { slug: 'seerah', title: 'Life of the Prophet ﷺ', query: 'seerah Prophet Muhammad', why: 'Knowing the one we follow.' },
  { slug: 'prophets', title: 'Stories of the prophets', query: 'stories of the prophets', why: 'Lessons from Yusuf, Musa, Ibrahim and more.' },
  { slug: 'salah', title: 'Salah', query: 'importance of salah namaz', why: 'The first question on the Day of Judgement.' },
  { slug: 'ramadan', title: 'Ramadan', query: 'Ramadan', why: 'Making the most of the month.' },
  { slug: 'tawbah', title: 'Repentance', query: 'tawbah repentance', why: 'It is never too late.' },
  { slug: 'rizq', title: 'Rizq and halal income', query: 'rizq halal income', why: 'Barakah in what we earn.' },
  { slug: 'patience', title: 'Patience', query: 'sabr patience', why: 'Getting through hard times.' },
];

const YT = 'https://www.youtube.com/results?search_query=';

/** YouTube search for a scholar's bayans, optionally on one topic. */
export function bayanSearchUrl(scholar: Scholar, topic?: BayanTopic) {
  const q = [scholar.name, topic ? topic.query : 'bayan'].join(' ');
  return YT + encodeURIComponent(q);
}

/** YouTube search across scholars for a topic, in Urdu or English. */
export function topicSearchUrl(topic: BayanTopic, lang: 'Urdu' | 'English') {
  return YT + encodeURIComponent(`${topic.query} ${lang === 'Urdu' ? 'bayan urdu' : 'lecture'}`);
}
