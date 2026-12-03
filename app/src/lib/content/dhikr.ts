import { toHijri } from './calendar';

// A library of dhikr by occasion. Each one carries its virtue and where it is narrated.
// Where a common practice rests on a weak narration, the note says so.
// Not yet reviewed by a scholar: the screen says so.

export type Line = { ar: string; tl: string; en: string; n: number };
export type Occasion = 'now' | 'salah' | 'morning' | 'evening' | 'friday' | 'sleep' | 'hard' | 'any' | 'ramadan' | 'dhulhijjah';

export type Dhikr = {
  id: string;
  occ: Exclude<Occasion, 'now'>[];
  name: string;
  /** One line said n times, or several in a fixed order (after salah, before sleep). */
  steps: Line[];
  when?: string;
  virtue: string;
  src: string;
};

const SUB = { ar: 'سُبْحَانَ ٱللَّهِ', tl: 'SubḥānAllāh', en: 'Glory be to Allah' };
const HAM = { ar: 'ٱلْحَمْدُ لِلَّهِ', tl: 'Alḥamdulillāh', en: 'All praise is for Allah' };
const KAB = { ar: 'ٱللَّهُ أَكْبَرُ', tl: 'Allāhu Akbar', en: 'Allah is the Greatest' };
const TAHLIL = {
  ar: 'لَا إِلَٰهَ إِلَّا ٱللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ ٱلْمُلْكُ وَلَهُ ٱلْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ',
  tl: 'Lā ilāha illallāhu waḥdahū lā sharīka lah, lahul-mulku wa lahul-ḥamdu wa huwa ʿalā kulli shayʾin qadīr',
  en: 'None has the right to be worshipped but Allah alone, without partner. His is the dominion and the praise, and He has power over all things.',
};
const one = (l: Omit<Line, 'n'>, n: number): Line[] => [{ ...l, n }];

export const DHIKR: Dhikr[] = [
  {
    id: 'salah', occ: ['salah'], name: 'After every salah',
    steps: [{ ...SUB, n: 33 }, { ...HAM, n: 33 }, { ...KAB, n: 33 }, { ...TAHLIL, n: 1 }],
    virtue: 'Whoever says this after every prayer has his sins forgiven, even if they are like the foam of the sea.', src: 'Muslim 597',
  },
  {
    id: 'salah-34', occ: ['salah'], name: 'After salah, 33 · 33 · 34',
    steps: [{ ...SUB, n: 33 }, { ...HAM, n: 33 }, { ...KAB, n: 34 }],
    virtue: 'Words said after every obligatory prayer whose sayer is never disappointed.', src: 'Muslim 596',
  },
  {
    id: 'bedtime', occ: ['sleep'], name: 'Tasbih of Fāṭimah',
    steps: [{ ...SUB, n: 33 }, { ...HAM, n: 33 }, { ...KAB, n: 34 }],
    virtue: 'Taught to Fāṭimah and ʿAlī at bedtime as better for them than a servant.', src: 'Bukhari 3705',
  },
  {
    id: 'salawat-ummi', occ: ['friday'], name: 'Salawat on the Prophet ﷺ', when: 'Friday, after Asr',
    steps: one({ ar: 'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ النَّبِيِّ الْأُمِّيِّ وَعَلَىٰ آلِهِ وَسَلِّمْ تَسْلِيمًا', tl: 'Allāhumma ṣalli ʿalā Muḥammadin-in-nabiyyil-ummiyyi wa ʿalā ālihī wa sallim taslīmā', en: 'O Allah, send blessings upon Muhammad, the unlettered Prophet, and upon his family, and grant them abundant peace.' }, 80),
    virtue: '“Send abundant salawat upon me on Friday, for your salawat are shown to me.”',
    src: 'The virtue: Abu Dawud 1047. Reciting this wording 80 times after Asr is a common practice; the narration for it is graded weak by many scholars.',
  },
  {
    id: 'salawat-ibrahim', occ: ['friday', 'any'], name: 'Salawat Ibrāhīmiyyah',
    steps: one({
      ar: 'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ كَمَا صَلَّيْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ، اللَّهُمَّ بَارِكْ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ كَمَا بَارَكْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ',
      tl: 'Allāhumma ṣalli ʿalā Muḥammadin wa ʿalā āli Muḥammad, kamā ṣallayta ʿalā Ibrāhīma wa ʿalā āli Ibrāhīm, innaka Ḥamīdun Majīd. Allāhumma bārik ʿalā Muḥammadin wa ʿalā āli Muḥammad, kamā bārakta ʿalā Ibrāhīma wa ʿalā āli Ibrāhīm, innaka Ḥamīdun Majīd',
      en: 'O Allah, send blessings upon Muhammad and his family as You sent blessings upon Ibrāhīm and his family; You are Praiseworthy, Glorious. O Allah, bless Muhammad and his family as You blessed Ibrāhīm and his family; You are Praiseworthy, Glorious.',
    }, 10),
    virtue: 'Whoever sends one salawat upon me, Allah sends ten upon him.', src: 'Wording: Bukhari 3370. Virtue: Muslim 408.',
  },
  {
    id: 'salawat', occ: ['friday', 'any'], name: 'Short salawat',
    steps: one({ ar: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَىٰ نَبِيِّنَا مُحَمَّدٍ', tl: 'Allāhumma ṣalli wa sallim ʿalā nabiyyinā Muḥammad', en: 'O Allah, send blessings and peace upon our Prophet Muhammad.' }, 100),
    virtue: 'Whoever sends one salawat upon me, Allah sends ten upon him.', src: 'Muslim 408',
  },
  {
    id: 'sayyid', occ: ['morning', 'evening'], name: 'Sayyid al-Istighfār',
    steps: one({
      ar: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَىٰ عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
      tl: 'Allāhumma anta rabbī lā ilāha illā ant, khalaqtanī wa ana ʿabduk, wa ana ʿalā ʿahdika wa waʿdika mastaṭaʿt, aʿūdhu bika min sharri mā ṣanaʿt, abūʾu laka bi-niʿmatika ʿalayya, wa abūʾu bi-dhanbī faghfir lī, fa-innahū lā yaghfirudh-dhunūba illā ant',
      en: 'O Allah, You are my Lord; none has the right to be worshipped but You. You created me and I am Your servant, and I keep Your covenant as best I can. I seek refuge in You from the evil I have done. I acknowledge Your favour upon me and I acknowledge my sin, so forgive me, for none forgives sins but You.',
    }, 1),
    virtue: 'Whoever says it with conviction in the day and dies before evening is of the people of Paradise, and the same at night.', src: 'Bukhari 6306',
  },
  {
    id: 'protect', occ: ['morning', 'evening'], name: 'Protection, three times',
    steps: one({ ar: 'بِسْمِ ٱللَّهِ ٱلَّذِي لَا يَضُرُّ مَعَ ٱسْمِهِ شَيْءٌ فِي ٱلْأَرْضِ وَلَا فِي ٱلسَّمَاءِ وَهُوَ ٱلسَّمِيعُ ٱلْعَلِيمُ', tl: 'Bismillāhil-ladhī lā yaḍurru maʿasmihī shayʾun fil-arḍi wa lā fis-samāʾi wa huwas-samīʿul-ʿalīm', en: 'In the name of Allah, with whose name nothing on earth or in heaven can cause harm, and He is the All-Hearing, the All-Knowing.' }, 3),
    virtue: 'Whoever says it three times morning and evening, nothing will harm him.', src: 'Abu Dawud 5088, Tirmidhi 3388',
  },
  {
    id: 'subhan-bihamdihi', occ: ['morning', 'evening', 'any'], name: 'SubḥānAllāhi wa biḥamdihī',
    steps: one({ ar: 'سُبْحَانَ ٱللَّهِ وَبِحَمْدِهِ', tl: 'SubḥānAllāhi wa biḥamdihī', en: 'Glory be to Allah and praise be to Him.' }, 100),
    virtue: 'Whoever says it 100 times a day has his sins wiped away, even if they are like the foam of the sea.', src: 'Bukhari 6405, Muslim 2691',
  },
  {
    id: 'tahlil', occ: ['morning', 'any'], name: 'Lā ilāha illallāh, 100 times',
    steps: one(TAHLIL, 100),
    virtue: 'Like freeing ten slaves; 100 good deeds written, 100 sins erased, and protection from Shayṭān until evening.', src: 'Bukhari 3293, Muslim 2691',
  },
  {
    id: 'two-words', occ: ['any'], name: 'Two light words',
    steps: one({ ar: 'سُبْحَانَ ٱللَّهِ وَبِحَمْدِهِ، سُبْحَانَ ٱللَّهِ ٱلْعَظِيمِ', tl: 'SubḥānAllāhi wa biḥamdihī, SubḥānAllāhil-ʿAẓīm', en: 'Glory be to Allah and praise be to Him; glory be to Allah, the Magnificent.' }, 33),
    virtue: 'Light on the tongue, heavy on the scale, beloved to the Most Merciful.', src: 'Bukhari 6406, Muslim 2694',
  },
  {
    id: 'istighfar', occ: ['any', 'hard'], name: 'Astaghfirullāh',
    steps: one({ ar: 'أَسْتَغْفِرُ ٱللَّهَ وَأَتُوبُ إِلَيْهِ', tl: 'Astaghfirullāha wa atūbu ilayh', en: 'I seek Allah’s forgiveness and turn to Him.' }, 100),
    virtue: 'The Prophet ﷺ turned to Allah in repentance a hundred times a day.', src: 'Muslim 2702; Bukhari 6307',
  },
  {
    id: 'hawqala', occ: ['any', 'hard'], name: 'Lā ḥawla wa lā quwwata',
    steps: one({ ar: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِٱللَّهِ', tl: 'Lā ḥawla wa lā quwwata illā billāh', en: 'There is no power and no strength except with Allah.' }, 33),
    virtue: 'A treasure from the treasures of Paradise.', src: 'Bukhari 4205, Muslim 2704',
  },
  {
    id: 'yunus', occ: ['hard'], name: 'Dua of Yūnus',
    steps: one({ ar: 'لَا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ ٱلظَّالِمِينَ', tl: 'Lā ilāha illā anta subḥānaka innī kuntu minaẓ-ẓālimīn', en: 'There is no deity except You; exalted are You. Indeed, I have been of the wrongdoers.' }, 33),
    virtue: 'No Muslim calls upon Allah with it for anything except that He answers him. There is no fixed number.', src: 'Al-Anbiyāʾ 21:87; Tirmidhi 3505',
  },
  {
    id: 'hasbunallah', occ: ['hard'], name: 'Ḥasbunallāh',
    steps: one({ ar: 'حَسْبُنَا ٱللَّهُ وَنِعْمَ ٱلْوَكِيلُ', tl: 'Ḥasbunallāhu wa niʿmal-wakīl', en: 'Sufficient for us is Allah, and He is the best Disposer of affairs.' }, 33),
    virtue: 'Said by Ibrāhīm when he was thrown into the fire. There is no fixed number.', src: 'Āl ʿImrān 3:173; Bukhari 4563',
  },
  {
    id: 'afw', occ: ['ramadan'], name: 'The last ten nights',
    steps: one({ ar: 'اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ ٱلْعَفْوَ فَٱعْفُ عَنِّي', tl: 'Allāhumma innaka ʿafuwwun tuḥibbul-ʿafwa faʿfu ʿannī', en: 'O Allah, You are Pardoning and love to pardon, so pardon me.' }, 100),
    virtue: 'Taught to ʿĀʾishah for the night of Laylat al-Qadr.', src: 'Tirmidhi 3513',
  },
  {
    id: 'takbir', occ: ['dhulhijjah'], name: 'Takbīr of the ten days',
    steps: one({ ar: 'ٱللَّهُ أَكْبَرُ ٱللَّهُ أَكْبَرُ لَا إِلَٰهَ إِلَّا ٱللَّهُ وَٱللَّهُ أَكْبَرُ ٱللَّهُ أَكْبَرُ وَلِلَّهِ ٱلْحَمْدُ', tl: 'Allāhu akbar, Allāhu akbar, lā ilāha illallāh, wallāhu akbar, Allāhu akbar wa lillāhil-ḥamd', en: 'Allah is the Greatest, Allah is the Greatest; none has the right to be worshipped but Allah; Allah is the Greatest, Allah is the Greatest, and all praise is for Allah.' }, 33),
    virtue: 'No days are dearer to Allah for good deeds than these ten.', src: 'Virtue: Bukhari 969. Wording reported from Ibn Masʿūd (Ibn Abī Shaybah).',
  },
];

export const OCCASIONS: { id: Occasion; label: string }[] = [
  { id: 'now', label: 'For now' },
  { id: 'salah', label: 'After salah' },
  { id: 'morning', label: 'Morning' },
  { id: 'evening', label: 'Evening' },
  { id: 'friday', label: 'Jumuʿah' },
  { id: 'sleep', label: 'Before sleep' },
  { id: 'hard', label: 'Hard times' },
  { id: 'any', label: 'Any time' },
  { id: 'ramadan', label: 'Ramadan' },
  { id: 'dhulhijjah', label: 'Dhul-Ḥijjah' },
];

/** Counts to choose from; Infinity is "no limit". */
export const COUNTS = [7, 11, 33, 99, 100, 1000, Infinity];

export const dhikrById = (id?: string | null) => DHIKR.find((d) => d.id === id);

export const isFriday = (d = new Date()) => d.getDay() === 5;

/** What fits this moment: the time of day, Friday, and Ramadan or the ten days of Dhul-Ḥijjah. */
export function forNow(now = new Date()): { occ: Exclude<Occasion, 'now'>; why: string }[] {
  const h = now.getHours();
  const out: { occ: Exclude<Occasion, 'now'>; why: string }[] = [];
  const hijri = toHijri(now);
  if (hijri.m === 9) out.push({ occ: 'ramadan', why: 'It is Ramadan' });
  if (hijri.m === 12 && hijri.d <= 13) out.push({ occ: 'dhulhijjah', why: 'The ten days of Dhul-Ḥijjah' });
  if (isFriday(now)) out.push({ occ: 'friday', why: 'It is Jumuʿah' });
  if (h >= 4 && h < 11) out.push({ occ: 'morning', why: 'This morning' });
  else if (h >= 15 && h < 20) out.push({ occ: 'evening', why: 'This evening' });
  else if (h >= 21 || h < 4) out.push({ occ: 'sleep', why: 'Before you sleep' });
  out.push({ occ: 'salah', why: 'After your next salah' });
  return out;
}

export function dhikrFor(occ: Occasion, now = new Date()) {
  if (occ !== 'now') return DHIKR.filter((d) => d.occ.includes(occ)).map((d) => ({ d, why: '' }));
  const seen = new Set<string>();
  return forNow(now).flatMap(({ occ: o, why }) =>
    DHIKR.filter((d) => d.occ.includes(o) && !seen.has(d.id) && (seen.add(d.id), true)).map((d) => ({ d, why })),
  );
}
