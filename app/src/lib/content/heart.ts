// "How is your heart today?": name a feeling, then a verse, a dua, a word from the Sunnah,
// one small step, a breath. Verses quote the Qur'an text; duas and hadith carry their source.
// None of it has had a scholar's review yet, and the screen says so.

export type Family = 'restless' | 'heavy' | 'far' | 'light';

/** Each family of feelings has its own sky: deep, middle, glow. */
export const FAMILIES: Record<Family, { name: string; sky: [string, string, string] }> = {
  restless: { name: 'Restless', sky: ['#0F2430', '#24475A', '#6E9C93'] },
  heavy: { name: 'Heavy', sky: ['#111729', '#2C3557', '#737AA0'] },
  far: { name: 'Far', sky: ['#18122C', '#46315E', '#C08A8F'] },
  light: { name: 'Light', sky: ['#2E1C0C', '#80531F', '#E6BC6E'] },
};

export type Mood = {
  slug: string;
  label: string;
  family: Family;
  /** Show the "you don't have to carry this alone" card from medium strength up. */
  support?: boolean;
  title: string;
  verse: { ar: string; en: string; ref: string; key: string };
  dua: { ar: string; tl: string; en: string; src: string };
  hadith: { en: string; src: string };
  step: string;
  /** A dhikr to open in the tasbih, by its id. */
  action?: { label: string; dhikr: string };
};

export const MOODS: Mood[] = [
  {
    slug: 'anxious', label: 'Anxious', family: 'restless', title: 'For an anxious heart',
    verse: { ar: 'أَلَا بِذِكْرِ ٱللَّهِ تَطْمَئِنُّ ٱلْقُلُوبُ', en: 'Unquestionably, by the remembrance of Allah hearts are assured.', ref: 'Ar-Raʿd 13:28', key: '13:28' },
    dua: { ar: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ', tl: 'Allāhumma innī aʿūdhu bika minal-hammi wal-ḥazan', en: 'O Allah, I seek refuge in You from worry and grief.', src: 'Opening of a longer dua · Bukhari 6369' },
    hadith: { en: 'Tie your camel, then put your trust in Allah.', src: 'Tirmidhi 2517' },
    step: 'Write down the one thing you can do today. Leave the rest with Allah.',
    action: { label: 'Count ḥasbunallāh', dhikr: 'hasbunallah' },
  },
  {
    slug: 'afraid', label: 'Afraid', family: 'restless', title: 'For a frightened heart',
    verse: { ar: 'حَسْبُنَا ٱللَّهُ وَنِعْمَ ٱلْوَكِيلُ', en: 'Sufficient for us is Allah, and [He is] the best Disposer of affairs.', ref: 'Āl ʿImrān 3:173', key: '3:173' },
    dua: { ar: 'اللَّهُمَّ اسْتُرْ عَوْرَاتِي وَآمِنْ رَوْعَاتِي', tl: 'Allāhumma-stur ʿawrātī wa āmin rawʿātī', en: 'O Allah, cover my faults and calm my fears.', src: 'From the morning dua · Abu Dawud 5074' },
    hadith: { en: 'Ibrāhīm said “Ḥasbunallāhu wa niʿmal-wakīl” when he was thrown into the fire.', src: 'Bukhari 4563' },
    step: 'Say Ḥasbunallāh slowly, then take the next small right step.',
    action: { label: 'Say the protection dua', dhikr: 'protect' },
  },
  {
    slug: 'overwhelmed', label: 'Overwhelmed', family: 'restless', support: true, title: 'For a heart with too much on it',
    verse: { ar: 'وَمَن يَتَوَكَّلْ عَلَى ٱللَّهِ فَهُوَ حَسْبُهُۥٓ', en: 'And whoever relies upon Allah, then He is sufficient for him.', ref: 'Aṭ-Ṭalāq 65:3', key: '65:3' },
    dua: { ar: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ', tl: 'Yā Ḥayyu yā Qayyūm, bi-raḥmatika astaghīth', en: 'O Ever-Living, O Sustainer of all, by Your mercy I call for help.', src: 'Tirmidhi 3524' },
    hadith: { en: 'Strive for what benefits you, seek Allah’s help, and do not give up.', src: 'Muslim 2664' },
    step: 'Write down three things on your mind. Choose one. Just one.',
    action: { label: 'Count lā ḥawla wa lā quwwata', dhikr: 'hawqala' },
  },
  {
    slug: 'angry', label: 'Angry', family: 'restless', title: 'For an angry heart',
    verse: { ar: 'وَٱلْكَٰظِمِينَ ٱلْغَيْظَ وَٱلْعَافِينَ عَنِ ٱلنَّاسِ', en: '…who restrain anger and who pardon the people.', ref: 'Āl ʿImrān 3:134', key: '3:134' },
    dua: { ar: 'أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ', tl: 'Aʿūdhu billāhi minash-shayṭānir-rajīm', en: 'I seek refuge in Allah from Satan, the outcast.', src: 'Taught for anger · Bukhari 3282' },
    hadith: { en: 'The strong one is not the one who overpowers others, but the one who controls himself when angry.', src: 'Bukhari 6114' },
    step: 'If you are standing, sit down. If you are sitting, lie down. Stay quiet for a minute.',
  },
  {
    slug: 'sad', label: 'Sad', family: 'heavy', title: 'For a sad heart',
    verse: { ar: 'لَا تَحْزَنْ إِنَّ ٱللَّهَ مَعَنَا', en: 'Do not grieve; indeed Allah is with us.', ref: 'At-Tawbah 9:40', key: '9:40' },
    dua: { ar: 'إِنَّمَآ أَشْكُوا۟ بَثِّى وَحُزْنِىٓ إِلَى ٱللَّهِ', tl: 'Innamā ashkū baththī wa ḥuznī ilallāh', en: 'I only complain of my suffering and my grief to Allah.', src: 'Words of Yaʿqūb · Yūsuf 12:86' },
    hadith: { en: 'No worry, grief or hurt befalls a Muslim, even a thorn’s prick, except that Allah wipes away some of his sins by it.', src: 'Bukhari 5641' },
    step: 'It is okay to cry. Tell Allah everything, in your own words.',
    action: { label: 'Say the dua of Yūnus', dhikr: 'yunus' },
  },
  {
    slug: 'grieving', label: 'Grieving', family: 'heavy', support: true, title: 'For a grieving heart',
    verse: { ar: 'إِنَّا لِلَّهِ وَإِنَّآ إِلَيْهِ رَٰجِعُونَ', en: 'Indeed we belong to Allah, and indeed to Him we will return.', ref: 'Al-Baqarah 2:156', key: '2:156' },
    dua: { ar: 'اللَّهُمَّ أْجُرْنِي فِي مُصِيبَتِي وَأَخْلِفْ لِي خَيْرًا مِنْهَا', tl: 'Allāhumma’jurnī fī muṣībatī wa akhlif lī khayran minhā', en: 'O Allah, reward me in my loss and replace it for me with something better.', src: 'Muslim 918' },
    hadith: { en: 'The eyes shed tears and the heart grieves, but we say only what pleases our Lord.', src: 'Said when his son Ibrāhīm died · Bukhari 1303' },
    step: 'Make dua for the one you miss, by name.',
  },
  {
    slug: 'lonely', label: 'Lonely', family: 'heavy', support: true, title: 'For a lonely heart',
    verse: { ar: 'وَإِذَا سَأَلَكَ عِبَادِى عَنِّى فَإِنِّى قَرِيبٌ', en: 'And when My servants ask you concerning Me, indeed I am near.', ref: 'Al-Baqarah 2:186', key: '2:186' },
    dua: { ar: 'رَبِّ لَا تَذَرْنِى فَرْدًا وَأَنتَ خَيْرُ ٱلْوَٰرِثِينَ', tl: 'Rabbi lā tadharnī fardan wa anta khayrul-wārithīn', en: 'My Lord, do not leave me alone, and You are the best of inheritors.', src: 'Dua of Zakariyyā · Al-Anbiyāʾ 21:89' },
    hadith: { en: 'Your smile for your brother is charity.', src: 'Tirmidhi 1956' },
    step: 'Message one person you have not spoken to in a while. Pray your next salah in the masjid if you can.',
  },
  {
    slug: 'tired', label: 'Tired', family: 'heavy', title: 'For a tired heart',
    verse: { ar: 'لَا يُكَلِّفُ ٱللَّهُ نَفْسًا إِلَّا وُسْعَهَا', en: 'Allah does not charge a soul except [with that within] its capacity.', ref: 'Al-Baqarah 2:286', key: '2:286' },
    dua: { ar: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا', tl: 'Bismika Allāhumma amūtu wa aḥyā', en: 'In Your name, O Allah, I die and I live.', src: 'Before sleep · Bukhari 6324' },
    hadith: { en: 'When Fāṭimah asked for help with her hard work, he taught her 33 SubḥānAllāh, 33 Alḥamdulillāh and 34 Allāhu Akbar at bedtime, and said it is better for her than a servant.', src: 'Bukhari 3705' },
    step: 'Rest is not weakness. Try the bedtime tasbih tonight.',
    action: { label: 'Open the bedtime tasbih', dhikr: 'bedtime' },
  },
  {
    slug: 'guilty', label: 'Guilty', family: 'far', title: 'For a heart that regrets',
    verse: { ar: 'لَا تَقْنَطُوا۟ مِن رَّحْمَةِ ٱللَّهِ ۚ إِنَّ ٱللَّهَ يَغْفِرُ ٱلذُّنُوبَ جَمِيعًا', en: 'Do not despair of the mercy of Allah. Indeed, Allah forgives all sins.', ref: 'Az-Zumar 39:53', key: '39:53' },
    dua: { ar: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ', tl: 'Astaghfirullāha wa atūbu ilayh', en: 'I seek Allah’s forgiveness and turn to Him.', src: 'Said more than seventy times a day · Bukhari 6307' },
    hadith: { en: 'Follow a bad deed with a good one and it will wipe it out.', src: 'Tirmidhi 1987' },
    step: 'Make wudu and pray two rakʿahs asking forgiveness. Then do one good deed.',
    action: { label: 'Count istighfār', dhikr: 'istighfar' },
  },
  {
    slug: 'far', label: 'Far from Allah', family: 'far', title: 'For a heart that feels far',
    verse: { ar: 'فَٱذْكُرُونِىٓ أَذْكُرْكُمْ', en: 'So remember Me; I will remember you.', ref: 'Al-Baqarah 2:152', key: '2:152' },
    dua: { ar: 'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ', tl: 'Yā Muqallibal-qulūb, thabbit qalbī ʿalā dīnik', en: 'O Turner of hearts, keep my heart firm on Your religion.', src: 'Tirmidhi 2140' },
    hadith: { en: 'Allah says: if he comes to Me walking, I go to him running.', src: 'Hadith qudsī · Bukhari 7405' },
    step: 'Pray your next salah on time. Just that one.',
    action: { label: 'Two light words', dhikr: 'two-words' },
  },
  {
    slug: 'unsure', label: 'Unsure', family: 'far', title: 'For a heart that cannot decide',
    verse: { ar: 'وَعَسَىٰٓ أَن تَكْرَهُوا۟ شَيْـًٔا وَهُوَ خَيْرٌ لَّكُمْ', en: 'But perhaps you hate a thing and it is good for you.', ref: 'Al-Baqarah 2:216', key: '2:216' },
    dua: { ar: 'رَّبِّ زِدْنِى عِلْمًا', tl: 'Rabbi zidnī ʿilmā', en: 'My Lord, increase me in knowledge.', src: 'Ṭā-Hā 20:114' },
    hadith: { en: 'When you are unsure about a matter, pray two rakʿahs and then make the dua of istikhārah.', src: 'Bukhari 1162' },
    step: 'Pray istikhārah tonight, and ask someone wise whom you trust.',
  },
  {
    slug: 'grateful', label: 'Grateful', family: 'light', title: 'For a grateful heart',
    verse: { ar: 'لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ', en: 'If you are grateful, I will surely increase you [in favor].', ref: 'Ibrāhīm 14:7', key: '14:7' },
    dua: { ar: 'اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ', tl: 'Allāhumma aʿinnī ʿalā dhikrika wa shukrika wa ḥusni ʿibādatik', en: 'O Allah, help me to remember You, to thank You and to worship You well.', src: 'Abu Dawud 1522' },
    hadith: { en: 'Whoever does not thank people has not thanked Allah.', src: 'Abu Dawud 4811' },
    step: 'Thank one person today for something they did for you.',
    action: { label: 'Count SubḥānAllāhi wa biḥamdihī', dhikr: 'subhan-bihamdihi' },
  },
  {
    slug: 'hopeful', label: 'Hopeful', family: 'light', title: 'For a hopeful heart',
    verse: { ar: 'وَمَن يَتَّقِ ٱللَّهَ يَجْعَل لَّهُۥ مَخْرَجًا', en: 'And whoever fears Allah, He will make for him a way out.', ref: 'Aṭ-Ṭalāq 65:2', key: '65:2' },
    dua: { ar: 'رَبَّنَآ ءَاتِنَا فِى ٱلدُّنْيَا حَسَنَةً وَفِى ٱلْءَاخِرَةِ حَسَنَةً وَقِنَا عَذَابَ ٱلنَّارِ', tl: 'Rabbanā ātinā fid-dunyā ḥasanatan wa fil-ākhirati ḥasanatan wa qinā ʿadhāban-nār', en: 'Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire.', src: 'Al-Baqarah 2:201' },
    hadith: { en: 'There is an hour on Friday in which no Muslim asks Allah for good except that He gives it to him.', src: 'Bukhari 935, Muslim 852' },
    step: 'Write your hope down. Ask Allah for it on Friday, between Asr and Maghrib.',
  },
  {
    slug: 'peaceful', label: 'At peace', family: 'light', title: 'For a heart at peace',
    verse: { ar: 'يَٰٓأَيَّتُهَا ٱلنَّفْسُ ٱلْمُطْمَئِنَّةُ ٱرْجِعِىٓ إِلَىٰ رَبِّكِ رَاضِيَةً مَّرْضِيَّةً', en: 'O reassured soul, return to your Lord, well-pleased and pleasing [to Him].', ref: 'Al-Fajr 89:27–28', key: '89:27' },
    dua: { ar: 'الْحَمْدُ لِلَّهِ الَّذِي بِنِعْمَتِهِ تَتِمُّ الصَّالِحَاتُ', tl: 'Alḥamdu lillāhil-ladhī bi-niʿmatihī tatimmuṣ-ṣāliḥāt', en: 'All praise is for Allah, by whose favour good things are completed.', src: 'On seeing something he liked · Ibn Mājah 3803' },
    hadith: { en: 'The deeds most loved by Allah are the most consistent, even if small.', src: 'Bukhari 6464' },
    step: 'Use this calm: make dua for someone who is struggling today. The angels say, “And for you the same.”',
  },
];

export const moodBySlug = (slug?: string | null) => MOODS.find((m) => m.slug === slug);

export const FAMILY_ORDER: Family[] = ['restless', 'heavy', 'far', 'light'];

/** The feelings shown on Home; the rest are one tap away. */
export const QUICK_MOODS = ['anxious', 'sad', 'tired', 'angry', 'grateful', 'far'];

export type Strength = 1 | 2 | 3;

export const STRENGTHS: { value: Strength; label: string; sub: string }[] = [
  { value: 1, label: 'A little', sub: 'It is there, in the background' },
  { value: 2, label: 'Quite a lot', sub: 'It is on my mind today' },
  { value: 3, label: 'It feels like too much', sub: 'It is hard to carry right now' },
];

export type CardKind = 'support' | 'breathe' | 'dua' | 'hadith' | 'step' | 'write';

/** What the moment shows, in order. Too much: slow down, support and breathing come first. */
export function cardsFor(m: Mood, strength: Strength): CardKind[] {
  if (strength === 3) return ['support', 'breathe', 'dua', 'hadith', 'step', 'write'];
  const base: CardKind[] = ['dua', 'hadith', 'step', 'breathe', 'write'];
  return m.support && strength >= 2 ? [...base, 'support'] : base;
}

export const INTRO: Record<Strength, string> = {
  1: 'A little is still worth tending to.',
  2: '',
  3: 'Let’s slow down first. Nothing needs solving right now.',
};

export const AFTER = {
  lighter: 'Alḥamdulillāh. Come back whenever you need this.',
  same: 'That is okay. Feelings take time. Try the breathing again, or talk to someone you trust.',
  heavier: 'Thank you for being honest. Please reach out to someone today. In India, Tele MANAS: 14416, free, any hour.',
} as const;

/** India's free government mental-health line (Tele MANAS), any hour. */
export const HELPLINE = { name: 'Tele MANAS', number: '14416' };
