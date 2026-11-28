// Islamic knowledge: the basics every Muslim learns, written plainly with
// their sources. Rulings follow the broad agreement of the four schools;
// where they differ the text says so and points to a local scholar.

export type KnowledgeItem = { title: string; ar?: string; detail: string; source?: string };
export type KnowledgeSection = { slug: string; title: string; icon: string; intro: string; items: KnowledgeItem[]; ayat?: string[][] };

const i = (title: string, detail: string, source?: string, ar?: string): KnowledgeItem => ({ title, detail, source, ar });

const NAMES: [string, string, string][] = [
  ['Ar-Rahman', 'الرَّحْمَٰن', 'The Most Merciful'], ['Ar-Rahim', 'الرَّحِيم', 'The Especially Merciful'], ['Al-Malik', 'الْمَلِك', 'The King'],
  ['Al-Quddus', 'الْقُدُّوس', 'The Most Holy'], ['As-Salam', 'السَّلَام', 'The Source of Peace'], ['Al-Mu’min', 'الْمُؤْمِن', 'The Giver of Security'],
  ['Al-Muhaymin', 'الْمُهَيْمِن', 'The Guardian'], ['Al-‘Aziz', 'الْعَزِيز', 'The Almighty'], ['Al-Jabbar', 'الْجَبَّار', 'The Compeller'],
  ['Al-Mutakabbir', 'الْمُتَكَبِّر', 'The Supreme'], ['Al-Khaliq', 'الْخَالِق', 'The Creator'], ['Al-Bari’', 'الْبَارِئ', 'The Maker'],
  ['Al-Musawwir', 'الْمُصَوِّر', 'The Fashioner'], ['Al-Ghaffar', 'الْغَفَّار', 'The Ever-Forgiving'], ['Al-Qahhar', 'الْقَهَّار', 'The Subduer'],
  ['Al-Wahhab', 'الْوَهَّاب', 'The Bestower'], ['Ar-Razzaq', 'الرَّزَّاق', 'The Provider'], ['Al-Fattah', 'الْفَتَّاح', 'The Opener'],
  ['Al-‘Alim', 'الْعَلِيم', 'The All-Knowing'], ['Al-Qabid', 'الْقَابِض', 'The Withholder'], ['Al-Basit', 'الْبَاسِط', 'The Extender'],
  ['Al-Khafid', 'الْخَافِض', 'The Abaser'], ['Ar-Rafi‘', 'الرَّافِع', 'The Exalter'], ['Al-Mu‘izz', 'الْمُعِزّ', 'The Giver of Honour'],
  ['Al-Mudhill', 'الْمُذِلّ', 'The Giver of Dishonour'], ['As-Sami‘', 'السَّمِيع', 'The All-Hearing'], ['Al-Basir', 'الْبَصِير', 'The All-Seeing'],
  ['Al-Hakam', 'الْحَكَم', 'The Judge'], ['Al-‘Adl', 'الْعَدْل', 'The Just'], ['Al-Latif', 'اللَّطِيف', 'The Subtle, the Kind'],
  ['Al-Khabir', 'الْخَبِير', 'The All-Aware'], ['Al-Halim', 'الْحَلِيم', 'The Forbearing'], ['Al-‘Azim', 'الْعَظِيم', 'The Magnificent'],
  ['Al-Ghafur', 'الْغَفُور', 'The All-Forgiving'], ['Ash-Shakur', 'الشَّكُور', 'The Appreciative'], ['Al-‘Aliyy', 'الْعَلِيّ', 'The Most High'],
  ['Al-Kabir', 'الْكَبِير', 'The Most Great'], ['Al-Hafiz', 'الْحَفِيظ', 'The Preserver'], ['Al-Muqit', 'الْمُقِيت', 'The Sustainer'],
  ['Al-Hasib', 'الْحَسِيب', 'The Reckoner'], ['Al-Jalil', 'الْجَلِيل', 'The Majestic'], ['Al-Karim', 'الْكَرِيم', 'The Generous'],
  ['Ar-Raqib', 'الرَّقِيب', 'The Watchful'], ['Al-Mujib', 'الْمُجِيب', 'The Responsive'], ['Al-Wasi‘', 'الْوَاسِع', 'The All-Encompassing'],
  ['Al-Hakim', 'الْحَكِيم', 'The Wise'], ['Al-Wadud', 'الْوَدُود', 'The Loving'], ['Al-Majid', 'الْمَجِيد', 'The Glorious'],
  ['Al-Ba‘ith', 'الْبَاعِث', 'The Resurrector'], ['Ash-Shahid', 'الشَّهِيد', 'The Witness'], ['Al-Haqq', 'الْحَقّ', 'The Truth'],
  ['Al-Wakil', 'الْوَكِيل', 'The Trustee'], ['Al-Qawiyy', 'الْقَوِيّ', 'The Strong'], ['Al-Matin', 'الْمَتِين', 'The Firm'],
  ['Al-Waliyy', 'الْوَلِيّ', 'The Protecting Friend'], ['Al-Hamid', 'الْحَمِيد', 'The Praiseworthy'], ['Al-Muhsi', 'الْمُحْصِي', 'The Counter'],
  ['Al-Mubdi’', 'الْمُبْدِئ', 'The Originator'], ['Al-Mu‘id', 'الْمُعِيد', 'The Restorer'], ['Al-Muhyi', 'الْمُحْيِي', 'The Giver of Life'],
  ['Al-Mumit', 'الْمُمِيت', 'The Taker of Life'], ['Al-Hayy', 'الْحَيّ', 'The Ever-Living'], ['Al-Qayyum', 'الْقَيُّوم', 'The Self-Sustaining'],
  ['Al-Wajid', 'الْوَاجِد', 'The Finder'], ['Al-Majid', 'الْمَاجِد', 'The Noble'], ['Al-Wahid', 'الْوَاحِد', 'The One'],
  ['Al-Ahad', 'الْأَحَد', 'The Unique'], ['As-Samad', 'الصَّمَد', 'The Eternal Refuge'], ['Al-Qadir', 'الْقَادِر', 'The All-Powerful'],
  ['Al-Muqtadir', 'الْمُقْتَدِر', 'The Determiner'], ['Al-Muqaddim', 'الْمُقَدِّم', 'The Expediter'], ['Al-Mu’akhkhir', 'الْمُؤَخِّر', 'The Delayer'],
  ['Al-Awwal', 'الْأَوَّل', 'The First'], ['Al-Akhir', 'الْآخِر', 'The Last'], ['Az-Zahir', 'الظَّاهِر', 'The Manifest'],
  ['Al-Batin', 'الْبَاطِن', 'The Hidden'], ['Al-Wali', 'الْوَالِي', 'The Governor'], ['Al-Muta‘ali', 'الْمُتَعَالِي', 'The Most Exalted'],
  ['Al-Barr', 'الْبَرّ', 'The Source of Goodness'], ['At-Tawwab', 'التَّوَّاب', 'The Accepter of Repentance'], ['Al-Muntaqim', 'الْمُنْتَقِم', 'The Avenger'],
  ['Al-‘Afuww', 'الْعَفُوّ', 'The Pardoner'], ['Ar-Ra’uf', 'الرَّءُوف', 'The Most Kind'], ['Malik al-Mulk', 'مَالِكُ الْمُلْك', 'Owner of All Sovereignty'],
  ['Dhul-Jalali wal-Ikram', 'ذُو الْجَلَالِ وَالْإِكْرَام', 'Lord of Majesty and Honour'], ['Al-Muqsit', 'الْمُقْسِط', 'The Equitable'], ['Al-Jami‘', 'الْجَامِع', 'The Gatherer'],
  ['Al-Ghaniyy', 'الْغَنِيّ', 'The Self-Sufficient'], ['Al-Mughni', 'الْمُغْنِي', 'The Enricher'], ['Al-Mani‘', 'الْمَانِع', 'The Preventer'],
  ['Ad-Darr', 'الضَّارّ', 'The Bringer of Harm'], ['An-Nafi‘', 'النَّافِع', 'The Bringer of Benefit'], ['An-Nur', 'النُّور', 'The Light'],
  ['Al-Hadi', 'الْهَادِي', 'The Guide'], ['Al-Badi‘', 'الْبَدِيع', 'The Incomparable Originator'], ['Al-Baqi', 'الْبَاقِي', 'The Everlasting'],
  ['Al-Warith', 'الْوَارِث', 'The Inheritor'], ['Ar-Rashid', 'الرَّشِيد', 'The Guide to the Right Path'], ['As-Sabur', 'الصَّبُور', 'The Patient'],
];

const PROPHETS: [string, string, string][] = [
  ['Adam', 'آدَم', 'The first human and first prophet. He slipped, repented, and Allah forgave him: the model of tawbah.'],
  ['Idris', 'إِدْرِيس', 'A man of truth whom Allah raised to a high station.'],
  ['Nuh', 'نُوح', 'Called his people for 950 years with patience; saved in the Ark.'],
  ['Hud', 'هُود', 'Sent to the mighty people of ‘Ad, who were destroyed by a fierce wind.'],
  ['Salih', 'صَالِح', 'Sent to Thamud with the she-camel as a sign.'],
  ['Ibrahim', 'إِبْرَاهِيم', 'The friend of Allah (Khalil). He broke the idols, was saved from the fire and built the Ka‘bah.'],
  ['Lut', 'لُوط', 'Stood alone against the corruption of his people.'],
  ['Isma‘il', 'إِسْمَاعِيل', 'Son of Ibrahim, true to his promise; helped build the Ka‘bah. The Prophet Muhammad ﷺ is from his line.'],
  ['Ishaq', 'إِسْحَاق', 'Son of Ibrahim, given as glad tidings in old age.'],
  ['Ya‘qub', 'يَعْقُوب', 'Showed beautiful patience (sabrun jamil) at the loss of Yusuf.'],
  ['Yusuf', 'يُوسُف', 'Betrayed by his brothers, jailed unjustly, then raised to power, and forgave them all.'],
  ['Ayyub', 'أَيُّوب', 'Lost health, wealth and family and stayed patient; the model of sabr.'],
  ['Shu‘ayb', 'شُعَيْب', 'Called his people to honest weights and fair trade.'],
  ['Musa', 'مُوسَى', 'Spoke with Allah, faced Pharaoh and led the Children of Israel; given the Tawrah.'],
  ['Harun', 'هَارُون', 'Brother and helper of Musa, an eloquent speaker.'],
  ['Dhul-Kifl', 'ذُو الْكِفْل', 'Counted among the patient and righteous.'],
  ['Dawud', 'دَاوُود', 'King and prophet, given the Zabur; mountains and birds glorified Allah with him.'],
  ['Sulayman', 'سُلَيْمَان', 'Given a kingdom like no other, understood animals, and remained grateful.'],
  ['Ilyas', 'إِلْيَاس', 'Called his people away from the idol Ba‘l.'],
  ['Al-Yasa‘', 'الْيَسَع', 'Successor of Ilyas, among the chosen and the best.'],
  ['Yunus', 'يُونُس', 'Called on Allah from the belly of the whale: “There is no god but You, glory be to You, I was among the wrongdoers.”'],
  ['Zakariyya', 'زَكَرِيَّا', 'Prayed quietly for a child in old age and was given Yahya.'],
  ['Yahya', 'يَحْيَى', 'Given wisdom as a child, kind to his parents.'],
  ['‘Isa', 'عِيسَى', 'Born to Maryam without a father, given the Injil, raised up by Allah and will return.'],
  ['Muhammad ﷺ', 'مُحَمَّد', 'The final messenger, sent as a mercy to all the worlds, given the Qur’an.'],
];

export const KNOWLEDGE: KnowledgeSection[] = [
  { slug: 'pillars', title: 'Five pillars of Islam', icon: '🕋', intro: 'The Prophet ﷺ said Islam is built on five.',
    items: [
      i('Shahadah', 'To bear witness that there is no god but Allah and that Muhammad is the Messenger of Allah.', 'Sahih al-Bukhari 8', 'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ وَأَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللَّهِ'),
      i('Salah', 'Five daily prayers: Fajr, Dhuhr, Asr, Maghrib and Isha. Jumu‘ah replaces Dhuhr on Friday for men.', 'Qur’an 2:43'),
      i('Zakat', 'Giving 2.5% of savings held for a lunar year above the nisab (the value of 85 g of gold or 595 g of silver) to those Allah names in 9:60.', 'Qur’an 9:60'),
      i('Sawm', 'Fasting from dawn to sunset in Ramadan: no food, drink or marital relations, and guarding the tongue and eyes.', 'Qur’an 2:183'),
      i('Hajj', 'Pilgrimage to Makkah once in a lifetime for those who are able, in the days of Dhul Hijjah.', 'Qur’an 3:97'),
    ], ayat: [['2:177']] },
  { slug: 'iman', title: 'Six articles of faith', icon: '✨', intro: 'What a Muslim believes, from the Hadith of Jibril.',
    items: [
      i('Allah', 'One God, with no partner, no equal and no child. He alone is worshipped.', 'Qur’an 112'),
      i('Angels', 'Created from light, they obey Allah: Jibril brings revelation, Mika’il, Israfil, the recording angels and others.'),
      i('Books', 'The Suhuf of Ibrahim, the Tawrah, Zabur, Injil, and the Qur’an, the final book, preserved by Allah.'),
      i('Messengers', 'From Adam to Muhammad ﷺ, the last of them. Twenty-five are named in the Qur’an.'),
      i('The Last Day', 'Death, the grave, resurrection, the reckoning, the scale, the bridge, Jannah and Jahannam.'),
      i('Qadr', 'Everything happens by Allah’s knowledge and decree, the good and the bad; we still choose and are responsible.'),
    ], ayat: [['2:285']] },
  { slug: 'wudu', title: 'How to make wudu', icon: '💧', intro: 'Wudu (ablution) is needed for salah and for touching the Mushaf.',
    items: [
      i('Intention and Bismillah', 'Intend wudu in your heart and say “Bismillah”.'),
      i('Hands', 'Wash both hands up to the wrists three times.'),
      i('Mouth and nose', 'Rinse the mouth and the nose three times each.'),
      i('Face', 'Wash the whole face three times, from hairline to chin and ear to ear.', 'Qur’an 5:6'),
      i('Arms', 'Wash the right arm, then the left, up to and including the elbows, three times.', 'Qur’an 5:6'),
      i('Head and ears', 'Wipe over the head once with wet hands, then the ears.', 'Qur’an 5:6'),
      i('Feet', 'Wash the right foot, then the left, up to and including the ankles, three times.', 'Qur’an 5:6'),
      i('After wudu', 'Say the shahadah. The eight gates of Jannah are opened for whoever says it.', 'Sahih Muslim 234'),
    ], ayat: [['5:6']] },
  { slug: 'salah', title: 'How to pray', icon: '🧎', intro: 'The shape of one rak‘ah. Details differ slightly between the madhhabs; learn from a teacher.',
    items: [
      i('Face the qiblah', 'Stand facing the Ka‘bah, with wudu, clean clothes and a clean place, intending the prayer.'),
      i('Takbir', 'Raise the hands and say “Allahu Akbar” to begin.', undefined, 'اللَّهُ أَكْبَرُ'),
      i('Qiyam', 'Recite Surah Al-Fatihah, then another surah or verses in the first two rak‘ahs.', 'Sahih al-Bukhari 756'),
      i('Ruku‘', 'Bow, back straight: “Subhana Rabbiyal-‘Azim” three times.', undefined, 'سُبْحَانَ رَبِّيَ الْعَظِيمِ'),
      i('Standing', 'Rise: “Sami‘allahu liman hamidah, Rabbana lakal-hamd.”', undefined, 'سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ، رَبَّنَا لَكَ الْحَمْدُ'),
      i('Sujud', 'Prostrate on seven bones: “Subhana Rabbiyal-A‘la” three times. Sit, then prostrate again.', undefined, 'سُبْحَانَ رَبِّيَ الْأَعْلَى'),
      i('Tashahhud', 'After two rak‘ahs and at the end, sit and recite the tashahhud; in the last sitting add the salawat and a dua.'),
      i('Salam', 'End by turning the head right then left: “As-salamu ‘alaykum wa rahmatullah.”'),
    ] },
  { slug: 'prayer-rakahs', title: 'Rak‘ahs of the daily prayers', icon: '🕰️', intro: 'Fard prayers and the sunnah prayers the Prophet ﷺ kept regularly.',
    items: [
      i('Fajr', '2 sunnah before, then 2 fard.'),
      i('Dhuhr', '4 sunnah before, 4 fard, 2 sunnah after.'),
      i('Jumu‘ah', 'Sunnah before (4 in the Hanafi school), the khutbah, 2 fard, then sunnah after (4, and 2 in some schools).'),
      i('Asr', '4 fard (4 sunnah before are recommended).'),
      i('Maghrib', '3 fard, 2 sunnah after.'),
      i('Isha', '4 fard, 2 sunnah after, then Witr (3 in the Hanafi school).'),
    ] },
  { slug: 'fasting', title: 'Fasting: the essentials', icon: '🌙', intro: 'Who fasts, what breaks it and who is excused.',
    items: [
      i('Who must fast', 'Every adult, sane Muslim who is able and not travelling.', 'Qur’an 2:185'),
      i('Suhur and iftar', 'Eat suhur before dawn, there is blessing in it; break the fast promptly at sunset.', 'Sahih al-Bukhari 1923'),
      i('What breaks the fast', 'Eating, drinking or marital relations on purpose. Eating by mistake does not break it.', 'Sahih al-Bukhari 1933'),
      i('Excused', 'The ill, travellers, pregnant or nursing women who fear harm, and women during menses make up the days later. Those who cannot ever fast give fidyah.', 'Qur’an 2:184'),
    ] },
  { slug: 'zakat', title: 'Zakat: the essentials', icon: '💰', intro: 'Who pays, how much and to whom.',
    items: [
      i('Nisab', 'Zakat is due when savings stay above the nisab for a full lunar year: the value of 85 g of gold or 595 g of silver. Many Indian scholars advise the silver nisab, which is lower.'),
      i('Rate', '2.5% of cash, gold, silver, savings and trade goods.'),
      i('Who receives it', 'The poor, the needy, zakat workers, those whose hearts are being reconciled, freeing captives, those in debt, in the cause of Allah and the stranded traveller.', 'Qur’an 9:60'),
      i('Sadaqat al-Fitr', 'A small charity for every family member, paid before the Eid al-Fitr prayer.', 'Sahih al-Bukhari 1503'),
    ] },
  { slug: 'jumuah', title: 'Jumu‘ah: the Friday prayer', icon: '🕌', intro: 'The best day on which the sun rises.',
    items: [
      i('Why it matters', 'Friday is the best day: Adam was created on it and the Hour will come on it.', 'Sahih Muslim 854'),
      i('Who must attend', 'Every adult, healthy, resident Muslim man. Women, travellers and the ill are not required to but may attend.', 'Sunan Abi Dawud 1067'),
      i('Listening', 'The khutbah is part of the prayer: listen silently. That is why this app shows the translation while the imam speaks.', 'Sahih al-Bukhari 934'),
    ], ayat: [['62:9', '62:10']] },
  { slug: 'names', title: '99 Names of Allah', icon: '🌟', intro: '“Allah has ninety-nine names; whoever learns them will enter Jannah.” (Sahih al-Bukhari 2736)',
    items: NAMES.map(([t, ar, m], n) => ({ title: `${n + 1}. ${t}`, ar, detail: m })), ayat: [['7:180'], ['59:22', '59:23', '59:24']] },
  { slug: 'prophets', title: 'The 25 prophets in the Qur’an', icon: '📜', intro: 'Each one a lesson for our lives.',
    items: PROPHETS.map(([t, ar, d]) => ({ title: t, ar, detail: d })), ayat: [['4:163', '4:164']] },
];

export const knowledgeBySlug = (slug: string) => KNOWLEDGE.find((k) => k.slug === slug);

export function allKnowledgeVerseKeys() {
  return KNOWLEDGE.flatMap((k) => (k.ayat ?? []).flat());
}
