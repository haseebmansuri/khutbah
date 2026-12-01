// The Islamic (Hijri) year for khutbahs: each month, its special days, why
// they matter, what imams usually speak about, and the Qur'an and hadith
// behind it. Dates follow the moon, so a day can fall one day later in India
// than the calculated date; the app always says so.

export type HadithRef = { text: string; source: string };

export type SpecialDay = {
  slug: string;
  title: string;
  /** Hijri month (1-12) and day. `days` > 1 for a period such as the first ten of Dhul Hijjah. */
  month: number;
  day: number;
  days?: number;
  why: string;
  practices: string[];
  topics: string[];
  ayat: string[][];
  hadith: HadithRef[];
  /** Where scholars differ about the date or how it is marked. */
  note?: string;
};

export type HijriMonth = {
  n: number;
  name: string;
  ar: string;
  meaning: string;
  sacred?: boolean;
  about: string;
  topics: string[];
};

export const HIJRI_MONTHS: HijriMonth[] = [
  { n: 1, name: 'Muharram', ar: 'مُحَرَّم', meaning: 'Forbidden', sacred: true,
    about: 'The first month of the Islamic year and one of the four sacred months. The Prophet ﷺ called it “the month of Allah” and said the best fasting after Ramadan is in it.',
    topics: ['A new year: taking account of ourselves', 'The Hijrah: leaving the comfortable for the right', 'Musa (AS) and Pharaoh: trust in Allah against the odds'] },
  { n: 2, name: 'Safar', ar: 'صَفَر', meaning: 'Empty / void',
    about: 'A month that some cultures treat as unlucky. Islam rejects bad omens: the Prophet ﷺ said there is no bad luck in Safar.',
    topics: ['No bad omens in Islam: trusting Allah, not superstition', 'Tawakkul with effort'] },
  { n: 3, name: 'Rabi‘ al-Awwal', ar: 'رَبِيع الأَوَّل', meaning: 'First spring',
    about: 'The month in which the Prophet Muhammad ﷺ was born, made the Hijrah to Madinah, and passed away. A time to learn his life and follow his Sunnah.',
    topics: ['Who was the Prophet ﷺ: his character', 'Following the Sunnah in daily life', 'Mercy to the worlds: how he treated people'] },
  { n: 4, name: 'Rabi‘ al-Akhir', ar: 'رَبِيع الآخِر', meaning: 'Second spring',
    about: 'Also called Rabi‘ ath-Thani. An ordinary month, good for steady habits.',
    topics: ['Small deeds done consistently', 'Rights of neighbours'] },
  { n: 5, name: 'Jumada al-Ula', ar: 'جُمَادَى الأُولَى', meaning: 'First dry month',
    about: 'The Battle of Mu’tah took place in this month (8 AH).',
    topics: ['Courage and sacrifice of the Sahabah', 'Honesty in trade and work'] },
  { n: 6, name: 'Jumada al-Akhirah', ar: 'جُمَادَى الآخِرَة', meaning: 'Second dry month',
    about: 'Abu Bakr as-Siddiq (RA), the first caliph, passed away in this month (13 AH).',
    topics: ['Abu Bakr (RA): friendship and truthfulness', 'Preparing for the sacred months'] },
  { n: 7, name: 'Rajab', ar: 'رَجَب', meaning: 'Respect', sacred: true,
    about: 'One of the four sacred months. Many mark the Isra and Mi‘raj, the Night Journey, in this month.',
    topics: ['Salah: the gift of the Mi‘raj', 'Getting ready for Ramadan, two months ahead', 'Al-Aqsa and its place in Islam'] },
  { n: 8, name: 'Sha‘ban', ar: 'شَعْبَان', meaning: 'Scattered',
    about: 'The Prophet ﷺ fasted more in Sha‘ban than in any month other than Ramadan. It is the month to prepare.',
    topics: ['Preparing for Ramadan', 'Clearing grudges and making up with people', 'Making up missed fasts'] },
  { n: 9, name: 'Ramadan', ar: 'رَمَضَان', meaning: 'Burning heat',
    about: 'The month of fasting, in which the Qur’an was revealed. It contains Laylat al-Qadr, better than a thousand months.',
    topics: ['Taqwa: the purpose of fasting', 'The Qur’an: reading, understanding, living it', 'Laylat al-Qadr and the last ten nights', 'Zakat and Sadaqat al-Fitr'] },
  { n: 10, name: 'Shawwal', ar: 'شَوَّال', meaning: 'Lifted',
    about: 'Begins with Eid al-Fitr. Fasting six days of Shawwal after Ramadan is like fasting the whole year.',
    topics: ['Keeping Ramadan habits alive', 'The six fasts of Shawwal', 'Eid: gratitude and joining family ties'] },
  { n: 11, name: 'Dhul Qa‘dah', ar: 'ذُو القَعْدَة', meaning: 'Month of rest', sacred: true,
    about: 'A sacred month in which pilgrims set out for Hajj. The Treaty of Hudaybiyah was signed in it.',
    topics: ['Hajj: the journey and its meaning', 'Hudaybiyah: patience that looks like loss but is victory'] },
  { n: 12, name: 'Dhul Hijjah', ar: 'ذُو الحِجَّة', meaning: 'Month of Hajj', sacred: true,
    about: 'The month of Hajj and Eid al-Adha. Its first ten days are the best days of the year for good deeds.',
    topics: ['The first ten days: the best days of the year', 'Ibrahim (AS): submission and sacrifice', 'Qurbani: meaning, rules and sharing', 'The Farewell Sermon'] },
];

export const SPECIAL_DAYS: SpecialDay[] = [
  { slug: 'islamic-new-year', title: 'Islamic New Year', month: 1, day: 1,
    why: 'The Hijri calendar begins with the Hijrah of the Prophet ﷺ from Makkah to Madinah. Umar (RA) chose the Hijrah as its starting point because it marked the birth of the Muslim community.',
    practices: ['Reflect on the past year and set intentions', 'Begin the sacred month with good deeds and avoid wrongdoing'],
    topics: ['The Hijrah: sacrifice for faith', 'Taking account of ourselves before we are taken to account'],
    ayat: [['9:36'], ['9:40']],
    hadith: [{ text: 'The best fasting after Ramadan is in Allah’s month, Muharram.', source: 'Sahih Muslim 1163' }] },
  { slug: 'ashura', title: 'Day of Ashura', month: 1, day: 10,
    why: 'The day Allah saved Musa (AS) and the Children of Israel from Pharaoh. The Prophet ﷺ fasted it and encouraged fasting it. It is also the day Husayn (RA), the Prophet’s grandson, was martyred at Karbala in 61 AH.',
    practices: ['Fast on the 10th, with the 9th (or 11th) as well', 'Remember the patience of Musa (AS) and the sacrifice of Husayn (RA)'],
    topics: ['Musa (AS) and Pharaoh: Allah saves those who trust Him', 'Standing for truth: the lesson of Karbala'],
    ayat: [['26:61', '26:62', '26:63'], ['10:90']],
    hadith: [
      { text: 'Fasting the day of Ashura, I hope, will expiate the sins of the year before it.', source: 'Sahih Muslim 1162' },
      { text: 'If I live until next year, I will fast the ninth as well.', source: 'Sahih Muslim 1134' },
    ] },
  { slug: 'mawlid', title: '12 Rabi‘ al-Awwal', month: 3, day: 12,
    why: 'Widely remembered in India as the birth of the Prophet Muhammad ﷺ (Milad un-Nabi / Barawafat). It is also commonly given as the date of his passing.',
    practices: ['Learn and teach the Seerah', 'Send abundant salawat on the Prophet ﷺ', 'Follow one more Sunnah in your day'],
    topics: ['The character of the Prophet ﷺ', 'Loving the Prophet ﷺ means following him'],
    ayat: [['21:107'], ['33:21'], ['68:4'], ['33:56']],
    hadith: [{ text: 'Asked about fasting on Monday, he ﷺ said: “That is the day on which I was born.”', source: 'Sahih Muslim 1162' }],
    note: 'Historians differ on the exact date of birth (the 8th, 9th and 12th are all reported), and scholars differ on how the day should be marked.' },
  { slug: 'isra-miraj', title: 'Isra and Mi‘raj', month: 7, day: 27,
    why: 'The Night Journey of the Prophet ﷺ from Makkah to Al-Aqsa in Jerusalem and his ascension through the heavens, where the five daily prayers were given.',
    practices: ['Renew your commitment to the five prayers', 'Learn about Al-Aqsa'],
    topics: ['Salah: the meeting with Allah', 'After hardship comes ease: the Year of Sorrow and the Mi‘raj'],
    ayat: [['17:1'], ['53:13', '53:14', '53:15', '53:16', '53:17', '53:18']],
    hadith: [{ text: 'Fifty prayers were reduced to five, with the reward of fifty.', source: 'Sahih al-Bukhari 349' }],
    note: 'The 27th of Rajab is the commonly marked date; historians report other dates too.' },
  { slug: 'shab-e-barat', title: '15 Sha‘ban (Shab-e-Barat)', month: 8, day: 15,
    why: 'Known in India as Shab-e-Barat. A hadith says Allah looks at His creation on the night of the middle of Sha‘ban and forgives all except those who associate partners with Him and those who hold enmity.',
    practices: ['Make sincere tawbah and forgive others', 'Clear grudges before Ramadan'],
    topics: ['Forgiveness: from Allah and for each other', 'Preparing the heart for Ramadan'],
    ayat: [['39:53'], ['3:135']],
    hadith: [
      { text: 'Allah looks at His creation on the night of the middle of Sha‘ban and forgives all of them except an idolater or one who harbours enmity.', source: 'Sunan Ibn Majah 1390' },
      { text: 'Aisha (RA): I never saw him fast more in any month than in Sha‘ban.', source: 'Sahih al-Bukhari 1969' },
    ],
    note: 'Scholars differ on the grading of hadith about this night and on special acts of worship for it.' },
  { slug: 'ramadan', title: 'Ramadan begins', month: 9, day: 1, days: 30,
    why: 'Fasting Ramadan is one of the five pillars of Islam. The Qur’an was revealed in this month as guidance for mankind.',
    practices: ['Fast from dawn to sunset', 'Pray Tarawih', 'Read and understand the Qur’an', 'Give charity generously'],
    topics: ['Taqwa: why we fast', 'A month with the Qur’an', 'Guarding the tongue while fasting'],
    ayat: [['2:183'], ['2:185'], ['2:186']],
    hadith: [{ text: 'Whoever fasts Ramadan out of faith and hoping for reward, his previous sins are forgiven.', source: 'Sahih al-Bukhari 38, Sahih Muslim 760' }] },
  { slug: 'badr', title: 'Battle of Badr', month: 9, day: 17,
    why: 'The first major battle of Islam (2 AH), when 313 believers faced an army three times their size and Allah gave them victory.',
    practices: ['Remember that victory comes from Allah', 'Read the story of Badr in Surah Al-Anfal and Aal Imran'],
    topics: ['Few in number, strong in faith', 'Allah’s help comes with sincerity and effort'],
    ayat: [['3:123'], ['8:9']],
    hadith: [] },
  { slug: 'laylat-al-qadr', title: 'Last ten nights & Laylat al-Qadr', month: 9, day: 21, days: 10,
    why: 'Laylat al-Qadr, the Night of Decree, is better than a thousand months. The Prophet ﷺ told us to seek it in the odd nights of the last ten.',
    practices: ['Pray at night, especially the odd nights (21, 23, 25, 27, 29)', 'I‘tikaf in the mosque', 'Recite: Allahumma innaka ‘afuwwun tuhibbul-‘afwa fa‘fu ‘anni'],
    topics: ['A night better than a thousand months', 'I‘tikaf: time alone with Allah'],
    ayat: [['97:1', '97:2', '97:3', '97:4', '97:5'], ['44:3']],
    hadith: [
      { text: 'Seek Laylat al-Qadr in the odd nights of the last ten nights of Ramadan.', source: 'Sahih al-Bukhari 2017' },
      { text: 'Say: O Allah, You are Pardoning and love to pardon, so pardon me.', source: 'Jami at-Tirmidhi 3513' },
    ] },
  { slug: 'eid-al-fitr', title: 'Eid al-Fitr', month: 10, day: 1,
    why: 'The festival of breaking the fast, a day of thanks to Allah for completing Ramadan.',
    practices: ['Pay Sadaqat al-Fitr before the Eid prayer', 'Eat something sweet (dates) before going out', 'Say the takbir on the way', 'Pray Eid salah and listen to the khutbah', 'Visit family and the needy'],
    topics: ['After Ramadan: keeping the connection', 'Joy with gratitude'],
    ayat: [['2:185'], ['87:14', '87:15']],
    hadith: [{ text: 'He ﷺ ordered that Zakat al-Fitr be paid before people go out to the prayer.', source: 'Sahih al-Bukhari 1503' }] },
  { slug: 'six-shawwal', title: 'Six fasts of Shawwal', month: 10, day: 2, days: 6,
    why: 'Whoever fasts Ramadan and follows it with six days of Shawwal, it is as if he fasted the whole year.',
    practices: ['Fast any six days of Shawwal after Eid'],
    topics: ['Consistency after Ramadan'],
    ayat: [['94:7', '94:8']],
    hadith: [{ text: 'Whoever fasts Ramadan then follows it with six days of Shawwal, it is like fasting for a lifetime.', source: 'Sahih Muslim 1164' }] },
  { slug: 'first-ten-dhul-hijjah', title: 'First ten days of Dhul Hijjah', month: 12, day: 1, days: 10,
    why: 'Allah swears by these ten nights in Surah Al-Fajr. The Prophet ﷺ said there are no days in which good deeds are more beloved to Allah.',
    practices: ['Fast (especially the 9th)', 'Say takbir, tahlil and tahmid often', 'Give charity', 'If you will sacrifice, do not cut hair or nails until the Qurbani'],
    topics: ['The best ten days of the year', 'Ibrahim (AS): the father of the prophets'],
    ayat: [['89:1', '89:2'], ['22:28']],
    hadith: [{ text: 'There are no days in which righteous deeds are more beloved to Allah than these ten days.', source: 'Sahih al-Bukhari 969' }] },
  { slug: 'arafah', title: 'Day of Arafah', month: 12, day: 9,
    why: 'The greatest day of Hajj, when pilgrims stand at Arafah. Allah frees more people from the Fire on this day than any other. The verse completing the religion was revealed on this day.',
    practices: ['Fast if you are not on Hajj', 'Make lots of dua', 'Begin the takbir of tashriq after Fajr'],
    topics: ['The day the religion was completed', 'Dua: the weapon of the believer'],
    ayat: [['5:3'], ['2:198']],
    hadith: [
      { text: 'Fasting the day of Arafah, I hope, expiates the year before and the year after.', source: 'Sahih Muslim 1162' },
      { text: 'There is no day on which Allah frees more servants from the Fire than the day of Arafah.', source: 'Sahih Muslim 1348' },
    ] },
  { slug: 'eid-al-adha', title: 'Eid al-Adha', month: 12, day: 10,
    why: 'The festival of sacrifice, remembering Ibrahim (AS) and his willingness to sacrifice his son Isma‘il (AS) for Allah.',
    practices: ['Pray Eid salah, then offer the Qurbani', 'Share the meat with family, neighbours and the poor', 'Do not eat before the prayer (sunnah)'],
    topics: ['Ibrahim (AS): what are we willing to give for Allah?', 'Qurbani: it is our taqwa that reaches Allah'],
    ayat: [['37:102', '37:103', '37:104', '37:105', '37:106', '37:107'], ['22:37'], ['108:1', '108:2', '108:3']],
    hadith: [] },
  { slug: 'tashreeq', title: 'Days of Tashriq', month: 12, day: 11, days: 3,
    why: 'The three days after Eid al-Adha, days of eating, drinking and remembering Allah. Fasting on them is not allowed.',
    practices: ['Say the takbir after each fard prayer until Asr on the 13th', 'Continue the Qurbani'],
    topics: ['Remembering Allah in joy'],
    ayat: [['2:203']],
    hadith: [{ text: 'The days of Tashriq are days of eating, drinking and remembering Allah.', source: 'Sahih Muslim 1141' }] },
];

/** Topics an imam can choose for any Jumu‘ah, with why they matter and the ayat behind them. */
export type KhutbahTopic = { slug: string; title: string; why: string; points: string[]; ayat: string[][] };

export const JUMUAH_TOPICS: KhutbahTopic[] = [
  { slug: 'taqwa', title: 'Taqwa: being mindful of Allah', why: 'Every Jumu‘ah khutbah opens with the command to have taqwa. It is the root of every good deed.',
    points: ['What taqwa means in daily choices', 'Taqwa in private, when no one sees', 'The promise: a way out and provision from where you do not expect'], ayat: [['3:102'], ['65:2', '65:3']] },
  { slug: 'salah', title: 'Salah: protecting the five prayers', why: 'The first thing we will be asked about on the Day of Judgement.',
    points: ['Praying on time', 'Khushu: presence of heart', 'Bringing children to the mosque with love'], ayat: [['29:45'], ['23:1', '23:2']] },
  { slug: 'parents', title: 'Parents: our door to Jannah', why: 'Allah joins kindness to parents with His own worship.',
    points: ['Speaking gently to them', 'Caring for them in old age', 'Dua for them, living or passed away'], ayat: [['17:23', '17:24']] },
  { slug: 'honesty', title: 'Honest earning and trade', why: 'Halal income is a condition for accepted duas.',
    points: ['No cheating in weights or work', 'Avoiding riba (interest)', 'Paying workers on time'], ayat: [['83:1', '83:2', '83:3'], ['2:275']] },
  { slug: 'tongue', title: 'Guarding the tongue', why: 'Backbiting and lies destroy families and communities.',
    points: ['Backbiting and slander', 'Social media and forwarding rumours', 'Speak good or stay silent'], ayat: [['49:12'], ['49:6']] },
  { slug: 'youth', title: 'Youth: faith in a distracted world', why: 'Young people face pressures earlier generations never did.',
    points: ['Screens, time and attention', 'Good friends', 'The youth who grew up in worship is shaded on the Day of Judgement'], ayat: [['18:13'], ['103:1', '103:2', '103:3']] },
  { slug: 'sabr', title: 'Sabr and mental health', why: 'Tests are part of life; Islam gives both patience and permission to seek help.',
    points: ['Grief and anxiety are not weak faith', 'Sabr with action', 'Allah does not burden a soul beyond what it can bear'], ayat: [['2:155', '2:156', '2:157'], ['2:286']] },
  { slug: 'akhirah', title: 'Remembering death and the Akhirah', why: 'Remembering the end gives meaning to everything before it.',
    points: ['Every soul will taste death', 'What we send ahead', 'Living as a traveller'], ayat: [['3:185'], ['59:18']] },
  { slug: 'unity', title: 'Unity and brotherhood', why: 'Divisions over small matters weaken the Ummah.',
    points: ['Holding firmly to the rope of Allah', 'Making peace between people', 'Respecting differences of opinion'], ayat: [['3:103'], ['49:10']] },
  { slug: 'neighbours', title: 'Neighbours and society', why: 'In a diverse country like India, our character is our da‘wah.',
    points: ['Rights of neighbours of every faith', 'Justice even against ourselves', 'Serving the community'], ayat: [['4:36'], ['5:8']] },
  { slug: 'family', title: 'Marriage and family', why: 'Strong families are the foundation of a strong Ummah.',
    points: ['Mercy and love between spouses', 'Rights of wives and husbands', 'Simple nikah, no dowry pressure'], ayat: [['30:21'], ['4:19']] },
  { slug: 'gratitude', title: 'Gratitude (shukr)', why: 'Gratitude increases blessings.',
    points: ['Counting blessings', 'Gratitude with the heart, tongue and limbs', 'Using blessings in obedience'], ayat: [['14:7'], ['16:18']] },
  { slug: 'charity', title: 'Zakat and sadaqah', why: 'Wealth is a trust; charity purifies it.',
    points: ['Who must pay zakat and to whom', 'Hidden charity', 'Charity does not decrease wealth'], ayat: [['2:261'], ['9:60']] },
  { slug: 'knowledge', title: 'Seeking knowledge', why: 'The first word revealed was “Read”.',
    points: ['Knowledge of deen and dunya', 'Education for girls and boys', 'Acting on what we learn'], ayat: [['96:1', '96:2', '96:3', '96:4', '96:5'], ['58:11']] },
  { slug: 'tawbah', title: 'Tawbah: it is never too late', why: 'Allah’s mercy is greater than any sin.',
    points: ['Conditions of sincere repentance', 'Returning rights to people', 'Do not despair of Allah’s mercy'], ayat: [['39:53'], ['66:8']] },
  { slug: 'akhlaq', title: 'Good character', why: 'The heaviest thing on the scale is good character.',
    points: ['Smiling is charity', 'Controlling anger', 'Keeping promises'], ayat: [['68:4'], ['3:134']] },
  { slug: 'environment', title: 'Caring for Allah’s creation', why: 'We are stewards of the earth, not its owners.',
    points: ['Not wasting water, even at a river', 'Kindness to animals', 'Cleanliness is half of faith'], ayat: [['7:31'], ['30:41']] },
];

export const JUMUAH_SUNNAHS: { title: string; detail: string; source: string }[] = [
  { title: 'Take a bath (ghusl)', detail: 'Bathe, wear clean clothes and use perfume.', source: 'Sahih al-Bukhari 877, 883' },
  { title: 'Go early', detail: 'The earlier you arrive, the greater the reward: like offering a camel, then a cow, then a ram.', source: 'Sahih al-Bukhari 881' },
  { title: 'Listen in silence', detail: 'Do not talk during the khutbah, not even to tell someone to be quiet.', source: 'Sahih al-Bukhari 934' },
  { title: 'Read Surah Al-Kahf', detail: 'Whoever reads Surah Al-Kahf on Friday will have light between the two Fridays.', source: 'Al-Hakim, Al-Bayhaqi' },
  { title: 'Send salawat on the Prophet ﷺ', detail: 'Send abundant blessings on him on Friday, for they are presented to him.', source: 'Sunan Abi Dawud 1047' },
  { title: 'Make dua in the last hour', detail: 'There is an hour on Friday in which a Muslim’s dua is answered; many scholars say it is the last hour before Maghrib.', source: 'Sahih al-Bukhari 935, Sunan Abi Dawud 1048' },
];

// ---------------------------------------------------------------------------
// Hijri dates. Uses the Umm al-Qura calendar from Intl when the platform has
// it, else the standard tabular (Kuwaiti) calculation.

export type HijriDate = { y: number; m: number; d: number };

function intlHijri(date: Date): HijriDate | null {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const h = { y: get('year'), m: get('month'), d: get('day') };
    return h.y > 1300 && h.m >= 1 && h.m <= 12 ? h : null;
  } catch {
    return null;
  }
}

function gregorianToJd(y: number, m: number, d: number) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

function islamicToJd(y: number, m: number, d: number) {
  return d + Math.ceil(29.5 * (m - 1)) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + 1948440 - 1;
}

function tabularHijri(date: Date): HijriDate {
  const jd = gregorianToJd(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const y = Math.floor((30 * (jd - 1948440) + 10646) / 10631);
  const m = Math.min(12, Math.ceil((jd - (29 + islamicToJd(y, 1, 1))) / 29.5) + 1);
  const d = jd - islamicToJd(y, m, 1) + 1;
  return { y, m, d };
}

export function toHijri(date: Date): HijriDate {
  return intlHijri(date) ?? tabularHijri(date);
}

export function formatHijri(h: HijriDate) {
  return `${h.d} ${HIJRI_MONTHS[h.m - 1].name} ${h.y} AH`;
}

const DAY = 86400000;

export type Upcoming = { day: SpecialDay; date: Date; inDays: number; ongoing: boolean };

/** Special days from today over the next year, nearest first; a period in progress counts as today. */
export function upcomingDays(from = new Date(), horizon = 370): Upcoming[] {
  const today = toHijri(from);
  const found = new Map<string, Upcoming>();
  // Look back up to 30 days so a period that has already started (Ramadan) shows as ongoing.
  for (let i = -30; i <= horizon; i++) {
    // Step by calendar day, not 24 hours, so a clock change can't skip or repeat a date.
    const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    const h = toHijri(date);
    for (const sd of SPECIAL_DAYS) {
      if (found.has(sd.slug) || sd.month !== h.m || sd.day !== h.d) continue;
      // A started period counts only while today's Hijri date is still inside it.
      // Counting `days` from the start would not do: Ramadan can have 29 days, so
      // its "30th day" is Eid. No period runs past the end of its month.
      const ongoing = i <= 0 && today.m === sd.month && today.d < sd.day + (sd.days ?? 1);
      if (i < 0 && !ongoing) continue;
      found.set(sd.slug, { day: sd, date, inDays: Math.max(0, i), ongoing });
    }
  }
  return [...found.values()].sort((a, b) => a.inDays - b.inDays);
}

/**
 * When an upcoming day is, in English (the calendar pages): "Now" only inside a
 * period of several days, so a one-day Eid reads "Today", and tomorrow is never "In 1 days".
 * Home and the Jumu‘ah tab use the same rule in the listener's language.
 */
export function whenLabel(u: Upcoming) {
  if (u.ongoing && (u.day.days ?? 1) > 1) return 'Now';
  return u.inDays === 0 ? 'Today' : u.inDays === 1 ? 'Tomorrow' : `In ${u.inDays} days`;
}

/**
 * The coming Jumu‘ah. On Friday it is today until about an hour after the
 * jama‘at (`jumuahTime`, "HH:MM"; 15:00 if it can't be read), then next week.
 */
export function nextFriday(from = new Date(), jumuahTime = '13:30') {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  // '' or a typo is not midnight: only a real "HH:MM" counts.
  const t = /^(\d{1,2}):(\d{2})$/.exec((jumuahTime ?? '').trim());
  const over = t ? Number(t[1]) * 60 + Number(t[2]) + 60 : 15 * 60;
  const passed = from.getHours() * 60 + from.getMinutes() >= over;
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || (passed ? 7 : 0)));
  return d;
}

/** A suggested topic for the coming Jumu‘ah: the season if one is near, else a rotating general topic. */
export function fridayTopic(from = new Date(), jumuahTime?: string): { title: string; why: string; season?: SpecialDay; topic?: KhutbahTopic } {
  const friday = nextFriday(from, jumuahTime);
  const season = upcomingDays(friday, 7)[0];
  if (season) return { title: season.day.topics[0], why: season.day.why, season: season.day };
  const week = Math.floor(friday.getTime() / (7 * DAY));
  const topic = JUMUAH_TOPICS[week % JUMUAH_TOPICS.length];
  return { title: topic.title, why: topic.why, topic };
}

export const MOON_NOTE =
  'Islamic dates begin with the sighting of the new moon. In India, local Ruet-e-Hilal committees announce the month, so a date can fall a day after the calculated one. Check with your local masjid.';

export function allCalendarVerseKeys() {
  const keys = new Set<string>();
  for (const d of SPECIAL_DAYS) d.ayat.flat().forEach((k) => keys.add(k));
  for (const t of JUMUAH_TOPICS) t.ayat.flat().forEach((k) => keys.add(k));
  return [...keys];
}
