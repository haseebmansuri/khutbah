// Fixed khutbah formulas with ready translations. These lines open and close
// almost every khutbah (khutbat al-hajah, shahada, salawat, istighfar, the
// closing dhikr, du'as for the ummah, the Eid takbir), so the Listen screen
// translates them on the device, instantly and offline, and only the imam's
// own sentences need a translator. Qur'an verses are not here: they are shown
// from the verified Qur'an text and translations.
// Status: written for the app, NOT YET REVIEWED by a scholar (same as the
// other content marked "needs review" in README.md). bn/ml/ta fall back to English.

export type Phrase = { ar: string; tr: Record<string, string> };

/**
 * Each formula with full harakat (zabar/fatha, zer/kasra, pesh/damma, sukun,
 * shadda, tanween), keyed by its plain text above. The Listen screen shows this
 * in place of the undiacritized speech-to-text letters. Checked automatically:
 * with the harakat removed it must spell the same letters as its key
 * (scripts/bench-asr/tashkeel-check.mjs).
 */
export const TASHKEEL: Record<string, string> = {
  'ان الحمد لله نحمده ونستعينه ونستغفره': 'إِنَّ الْحَمْدَ لِلَّهِ، نَحْمَدُهُ وَنَسْتَعِينُهُ وَنَسْتَغْفِرُهُ',
  'ونستغفره ونؤمن به ونتوكل عليه': 'وَنَسْتَغْفِرُهُ وَنُؤْمِنُ بِهِ وَنَتَوَكَّلُ عَلَيْهِ',
  'ونؤمن به ونتوكل عليه': 'وَنُؤْمِنُ بِهِ وَنَتَوَكَّلُ عَلَيْهِ',
  'ونعوذ بالله من شرور انفسنا ومن سيئات اعمالنا': 'وَنَعُوذُ بِاللَّهِ مِنْ شُرُورِ أَنْفُسِنَا، وَمِنْ سَيِّئَاتِ أَعْمَالِنَا',
  'من يهده الله فلا مضل له': 'مَنْ يَهْدِهِ اللَّهُ فَلَا مُضِلَّ لَهُ',
  'ومن يضلل فلا هادي له': 'وَمَنْ يُضْلِلْ فَلَا هَادِيَ لَهُ',
  'واشهد ان لا اله الا الله وحده لا شريك له': 'وَأَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ',
  'واشهد ان محمدا عبده ورسوله': 'وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
  'واشهد ان سيدنا ونبينا ومولانا محمدا عبده ورسوله': 'وَأَشْهَدُ أَنَّ سَيِّدَنَا وَنَبِيَّنَا وَمَوْلَانَا مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
  'صلى الله عليه وعلى اله واصحابه وسلم': 'صَلَّى اللَّهُ عَلَيْهِ وَعَلَىٰ آلِهِ وَأَصْحَابِهِ وَسَلَّمَ',
  'اما بعد': 'أَمَّا بَعْدُ',
  'اعوذ بالله من الشيطان الرجيم': 'أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ',
  'بسم الله الرحمن الرحيم': 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
  'اوصيكم ونفسي بتقوى الله': 'أُوصِيكُمْ وَنَفْسِي بِتَقْوَى اللَّهِ',
  'عباد الله': 'عِبَادَ اللَّهِ',
  'ايها المؤمنون': 'أَيُّهَا الْمُؤْمِنُونَ',
  'ايها المسلمون': 'أَيُّهَا الْمُسْلِمُونَ',
  'ايها الناس': 'أَيُّهَا النَّاسُ',
  'رحمكم الله': 'رَحِمَكُمُ اللَّهُ',
  'بارك الله لي ولكم في القران العظيم ونفعني واياكم بما فيه من الايات والذكر الحكيم': 'بَارَكَ اللَّهُ لِي وَلَكُمْ فِي الْقُرْآنِ الْعَظِيمِ، وَنَفَعَنِي وَإِيَّاكُمْ بِمَا فِيهِ مِنَ الْآيَاتِ وَالذِّكْرِ الْحَكِيمِ',
  'بارك الله لنا ولكم في القران العظيم ونفعنا واياكم بالايات والذكر الحكيم': 'بَارَكَ اللَّهُ لَنَا وَلَكُمْ فِي الْقُرْآنِ الْعَظِيمِ، وَنَفَعَنَا وَإِيَّاكُمْ بِالْآيَاتِ وَالذِّكْرِ الْحَكِيمِ',
  'اقول قولي هذا واستغفر الله لي ولكم': 'أَقُولُ قَوْلِي هَٰذَا وَأَسْتَغْفِرُ اللَّهَ لِي وَلَكُمْ',
  'ولسائر المسلمين': 'وَلِسَائِرِ الْمُسْلِمِينَ',
  'فاستغفروه انه هو الغفور الرحيم': 'فَاسْتَغْفِرُوهُ، إِنَّهُ هُوَ الْغَفُورُ الرَّحِيمُ',
  'اللهم صل وسلم وزد وبارك على عبدك ورسولك نبينا محمد': 'اللَّهُمَّ صَلِّ وَسَلِّمْ وَزِدْ وَبَارِكْ عَلَىٰ عَبْدِكَ وَرَسُولِكَ نَبِيِّنَا مُحَمَّدٍ',
  'اللهم صل وسلم على عبدك ورسولك نبينا محمد': 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَىٰ عَبْدِكَ وَرَسُولِكَ نَبِيِّنَا مُحَمَّدٍ',
  'اللهم صل على محمد وعلى ال محمد كما صليت على ابراهيم وعلى ال ابراهيم انك حميد مجيد': 'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ، كَمَا صَلَّيْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ',
  'وارض اللهم عن الخلفاء الراشدين ابي بكر وعمر وعثمان وعلي': 'وَارْضَ اللَّهُمَّ عَنِ الْخُلَفَاءِ الرَّاشِدِينَ: أَبِي بَكْرٍ وَعُمَرَ وَعُثْمَانَ وَعَلِيٍّ',
  'وعن الصحابة اجمعين': 'وَعَنِ الصَّحَابَةِ أَجْمَعِينَ',
  'اللهم اغفر للمؤمنين والمؤمنات والمسلمين والمسلمات': 'اللَّهُمَّ اغْفِرْ لِلْمُؤْمِنِينَ وَالْمُؤْمِنَاتِ، وَالْمُسْلِمِينَ وَالْمُسْلِمَاتِ',
  'الاحياء منهم والاموات': 'الْأَحْيَاءِ مِنْهُمْ وَالْأَمْوَاتِ',
  'اللهم اعز الاسلام والمسلمين': 'اللَّهُمَّ أَعِزَّ الْإِسْلَامَ وَالْمُسْلِمِينَ',
  'يا ارحم الراحمين': 'يَا أَرْحَمَ الرَّاحِمِينَ',
  'يا رب العالمين': 'يَا رَبَّ الْعَالَمِينَ',
  'فاذكروا الله العظيم يذكركم': 'فَاذْكُرُوا اللَّهَ الْعَظِيمَ يَذْكُرْكُمْ',
  'وادعوه يستجب لكم': 'وَادْعُوهُ يَسْتَجِبْ لَكُمْ',
  'واشكروه على نعمه يزدكم': 'وَاشْكُرُوهُ عَلَىٰ نِعَمِهِ يَزِدْكُمْ',
  'الله اكبر الله اكبر لا اله الا الله والله اكبر الله اكبر ولله الحمد': 'اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، لَا إِلَٰهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، وَلِلَّهِ الْحَمْدُ',
};

export const PHRASES: Phrase[] = [
  { ar: 'ان الحمد لله نحمده ونستعينه ونستغفره', tr: {
    en: 'Indeed, all praise is for Allah. We praise Him, seek His help and ask His forgiveness.',
    ur: 'بے شک تمام تعریفیں اللہ کے لیے ہیں، ہم اسی کی حمد کرتے ہیں، اسی سے مدد اور مغفرت مانگتے ہیں۔',
    hi: 'बेशक सारी तारीफ़ अल्लाह के लिए है। हम उसी की तारीफ़ करते हैं, उसी से मदद और माफ़ी माँगते हैं।',
    'ur-Latn': 'Beshak tamam tareefein Allah ke liye hain. Hum usi ki hamd karte hain, usi se madad aur maghfirat maangte hain.' } },
  { ar: 'ونستغفره ونؤمن به ونتوكل عليه', tr: {
    en: 'We ask His forgiveness, believe in Him and put our trust in Him.',
    ur: 'اسی سے مغفرت مانگتے ہیں، اسی پر ایمان رکھتے ہیں اور اسی پر بھروسہ کرتے ہیں۔',
    hi: 'उसी से माफ़ी माँगते हैं, उसी पर ईमान रखते हैं और उसी पर भरोसा करते हैं।',
    'ur-Latn': 'Usi se maghfirat maangte hain, usi par imaan rakhte hain aur usi par bharosa karte hain.' } },
  { ar: 'ونؤمن به ونتوكل عليه', tr: {
    en: 'We believe in Him and put our trust in Him.',
    ur: 'ہم اسی پر ایمان رکھتے ہیں اور اسی پر بھروسہ کرتے ہیں۔',
    hi: 'हम उसी पर ईमान रखते हैं और उसी पर भरोसा करते हैं।',
    'ur-Latn': 'Hum usi par imaan rakhte hain aur usi par bharosa karte hain.' } },
  { ar: 'ونعوذ بالله من شرور انفسنا ومن سيئات اعمالنا', tr: {
    en: 'We seek refuge in Allah from the evil of our souls and from our bad deeds.',
    ur: 'اور ہم اپنے نفسوں کی برائیوں اور اپنے برے اعمال سے اللہ کی پناہ مانگتے ہیں۔',
    hi: 'और हम अपने नफ़्स की बुराइयों और अपने बुरे कामों से अल्लाह की पनाह माँगते हैं।',
    'ur-Latn': 'Aur hum apne nafson ki buraiyon aur apne bure aamaal se Allah ki panah maangte hain.' } },
  { ar: 'من يهده الله فلا مضل له', tr: {
    en: 'Whomever Allah guides, none can lead astray,',
    ur: 'جسے اللہ ہدایت دے اسے کوئی گمراہ نہیں کر سکتا،',
    hi: 'जिसे अल्लाह हिदायत दे उसे कोई गुमराह नहीं कर सकता,',
    'ur-Latn': 'Jise Allah hidayat de use koi gumraah nahin kar sakta,' } },
  { ar: 'ومن يضلل فلا هادي له', tr: {
    en: 'and whomever He leaves astray, none can guide.',
    ur: 'اور جسے وہ گمراہ چھوڑ دے اسے کوئی ہدایت نہیں دے سکتا۔',
    hi: 'और जिसे वह गुमराह छोड़ दे उसे कोई हिदायत नहीं दे सकता।',
    'ur-Latn': 'aur jise woh gumraah chhod de use koi hidayat nahin de sakta.' } },
  { ar: 'واشهد ان لا اله الا الله وحده لا شريك له', tr: {
    en: 'I bear witness that there is no god but Allah, alone, without partner.',
    ur: 'اور میں گواہی دیتا ہوں کہ اللہ کے سوا کوئی معبود نہیں، وہ اکیلا ہے، اس کا کوئی شریک نہیں۔',
    hi: 'और मैं गवाही देता हूँ कि अल्लाह के सिवा कोई माबूद नहीं, वह अकेला है, उसका कोई शरीक नहीं।',
    'ur-Latn': 'Aur main gawahi deta hoon ke Allah ke siwa koi mabood nahin, woh akela hai, uska koi shareek nahin.' } },
  { ar: 'واشهد ان محمدا عبده ورسوله', tr: {
    en: 'And I bear witness that Muhammad is His servant and His Messenger.',
    ur: 'اور میں گواہی دیتا ہوں کہ محمد ﷺ اس کے بندے اور رسول ہیں۔',
    hi: 'और मैं गवाही देता हूँ कि मुहम्मद ﷺ उसके बंदे और रसूल हैं।',
    'ur-Latn': 'Aur main gawahi deta hoon ke Muhammad ﷺ uske bande aur Rasool hain.' } },
  { ar: 'واشهد ان سيدنا ونبينا ومولانا محمدا عبده ورسوله', tr: {
    en: 'And I bear witness that our master, our Prophet and our guardian Muhammad is His servant and His Messenger.',
    ur: 'اور میں گواہی دیتا ہوں کہ ہمارے سردار، ہمارے نبی اور ہمارے آقا محمد ﷺ اس کے بندے اور رسول ہیں۔',
    hi: 'और मैं गवाही देता हूँ कि हमारे सरदार, हमारे नबी और हमारे आक़ा मुहम्मद ﷺ उसके बंदे और रसूल हैं।',
    'ur-Latn': 'Aur main gawahi deta hoon ke hamare sardar, hamare Nabi aur hamare aaqa Muhammad ﷺ uske bande aur Rasool hain.' } },
  { ar: 'صلى الله عليه وعلى اله واصحابه وسلم', tr: {
    en: 'May Allah bless him, his family and his companions, and grant them peace.',
    ur: 'اللہ ان پر، ان کی آل پر اور ان کے صحابہ پر رحمتیں اور سلامتی نازل فرمائے۔',
    hi: 'अल्लाह उन पर, उनकी आल पर और उनके सहाबा पर रहमत और सलामती नाज़िल फ़रमाए।',
    'ur-Latn': 'Allah un par, unki aal par aur unke sahaba par rehmatein aur salamati nazil farmaye.' } },
  { ar: 'اما بعد', tr: { en: 'To proceed:', ur: 'اما بعد:', hi: 'अम्मा बाद:', 'ur-Latn': 'Amma baad:' } },
  { ar: 'اعوذ بالله من الشيطان الرجيم', tr: {
    en: 'I seek refuge in Allah from Satan, the accursed.',
    ur: 'میں شیطان مردود سے اللہ کی پناہ مانگتا ہوں۔',
    hi: 'मैं शैतान मरदूद से अल्लाह की पनाह माँगता हूँ।',
    'ur-Latn': 'Main shaitan mardood se Allah ki panah maangta hoon.' } },
  { ar: 'بسم الله الرحمن الرحيم', tr: {
    en: 'In the name of Allah, the Most Gracious, the Most Merciful.',
    ur: 'اللہ کے نام سے جو بڑا مہربان، نہایت رحم والا ہے۔',
    hi: 'अल्लाह के नाम से जो बड़ा मेहरबान, निहायत रहम वाला है।',
    'ur-Latn': 'Allah ke naam se jo bada meherbaan, nihayat reham wala hai.' } },
  { ar: 'اوصيكم ونفسي بتقوى الله', tr: {
    en: 'I advise you and myself to have taqwa of Allah.',
    ur: 'میں آپ کو اور اپنے آپ کو اللہ کے تقویٰ کی نصیحت کرتا ہوں۔',
    hi: 'मैं आपको और ख़ुद को अल्लाह के तक़वे की नसीहत करता हूँ।',
    'ur-Latn': 'Main aap ko aur apne aap ko Allah ke taqwa ki naseehat karta hoon.' } },
  { ar: 'عباد الله', tr: { en: 'Servants of Allah,', ur: 'اللہ کے بندو!', hi: 'अल्लाह के बंदो!', 'ur-Latn': 'Allah ke bando!' } },
  { ar: 'ايها المؤمنون', tr: { en: 'O believers,', ur: 'اے ایمان والو!', hi: 'ऐ ईमान वालो!', 'ur-Latn': 'Aye imaan walo!' } },
  { ar: 'ايها المسلمون', tr: { en: 'O Muslims,', ur: 'اے مسلمانو!', hi: 'ऐ मुसलमानो!', 'ur-Latn': 'Aye musalmano!' } },
  { ar: 'ايها الناس', tr: { en: 'O people,', ur: 'اے لوگو!', hi: 'ऐ लोगो!', 'ur-Latn': 'Aye logo!' } },
  { ar: 'رحمكم الله', tr: { en: 'may Allah have mercy on you,', ur: 'اللہ تم پر رحم کرے،', hi: 'अल्लाह तुम पर रहम करे,', 'ur-Latn': 'Allah tum par reham kare,' } },
  { ar: 'بارك الله لي ولكم في القران العظيم ونفعني واياكم بما فيه من الايات والذكر الحكيم', tr: {
    en: 'May Allah bless me and you through the Mighty Qur’an, and benefit me and you with its verses and wise reminder.',
    ur: 'اللہ میرے اور آپ کے لیے قرآنِ عظیم میں برکت دے، اور ہمیں اس کی آیات اور حکمت والی نصیحت سے نفع پہنچائے۔',
    hi: 'अल्लाह मेरे और आपके लिए क़ुरआन-ए-अज़ीम में बरकत दे, और हमें उसकी आयतों और हिकमत वाली नसीहत से फ़ायदा पहुँचाए।',
    'ur-Latn': 'Allah mere aur aap ke liye Quran-e-Azeem mein barkat de, aur hamein uski aayaat aur hikmat wali naseehat se nafa pahunchaye.' } },
  { ar: 'بارك الله لنا ولكم في القران العظيم ونفعنا واياكم بالايات والذكر الحكيم', tr: {
    en: 'May Allah bless us and you through the Mighty Qur’an, and benefit us and you with its verses and wise reminder.',
    ur: 'اللہ ہمارے اور آپ کے لیے قرآنِ عظیم میں برکت دے، اور ہمیں اس کی آیات اور حکمت والی نصیحت سے نفع پہنچائے۔',
    hi: 'अल्लाह हमारे और आपके लिए क़ुरआन-ए-अज़ीम में बरकत दे, और हमें उसकी आयतों और हिकमत वाली नसीहत से फ़ायदा पहुँचाए।',
    'ur-Latn': 'Allah hamare aur aap ke liye Quran-e-Azeem mein barkat de, aur hamein uski aayaat aur hikmat wali naseehat se nafa pahunchaye.' } },
  { ar: 'اقول قولي هذا واستغفر الله لي ولكم', tr: {
    en: 'I say these words of mine, and I ask Allah’s forgiveness for me and for you.',
    ur: 'میں اپنی یہ بات کہتا ہوں اور اپنے اور آپ سب کے لیے اللہ سے مغفرت مانگتا ہوں۔',
    hi: 'मैं अपनी यह बात कहता हूँ और अपने और आप सबके लिए अल्लाह से माफ़ी माँगता हूँ।',
    'ur-Latn': 'Main apni yeh baat kehta hoon aur apne aur aap sab ke liye Allah se maghfirat maangta hoon.' } },
  { ar: 'ولسائر المسلمين', tr: { en: 'and for all the Muslims.', ur: 'اور تمام مسلمانوں کے لیے۔', hi: 'और तमाम मुसलमानों के लिए।', 'ur-Latn': 'aur tamam musalmanon ke liye.' } },
  { ar: 'فاستغفروه انه هو الغفور الرحيم', tr: {
    en: 'So ask Him for forgiveness; He is the Forgiving, the Merciful.',
    ur: 'پس اسی سے مغفرت مانگو، بے شک وہی بخشنے والا، رحم کرنے والا ہے۔',
    hi: 'तो उसी से माफ़ी माँगो, बेशक वही बख़्शने वाला, रहम करने वाला है।',
    'ur-Latn': 'Pas usi se maghfirat maango, beshak wohi bakhshne wala, reham karne wala hai.' } },
  { ar: 'اللهم صل وسلم وزد وبارك على عبدك ورسولك نبينا محمد', tr: {
    en: 'O Allah, send blessings, peace and abundant grace upon Your servant and Messenger, our Prophet Muhammad.',
    ur: 'اے اللہ! اپنے بندے اور رسول، ہمارے نبی محمد ﷺ پر درود، سلام اور برکتیں نازل فرما۔',
    hi: 'ऐ अल्लाह! अपने बंदे और रसूल, हमारे नबी मुहम्मद ﷺ पर दुरूद, सलाम और बरकतें नाज़िल फ़रमा।',
    'ur-Latn': 'Aye Allah! Apne bande aur Rasool, hamare Nabi Muhammad ﷺ par durood, salaam aur barkatein nazil farma.' } },
  { ar: 'اللهم صل وسلم على عبدك ورسولك نبينا محمد', tr: {
    en: 'O Allah, send blessings and peace upon Your servant and Messenger, our Prophet Muhammad.',
    ur: 'اے اللہ! اپنے بندے اور رسول، ہمارے نبی محمد ﷺ پر درود و سلام نازل فرما۔',
    hi: 'ऐ अल्लाह! अपने बंदे और रसूल, हमारे नबी मुहम्मद ﷺ पर दुरूद-ओ-सलाम नाज़िल फ़रमा।',
    'ur-Latn': 'Aye Allah! Apne bande aur Rasool, hamare Nabi Muhammad ﷺ par durood-o-salaam nazil farma.' } },
  { ar: 'اللهم صل على محمد وعلى ال محمد كما صليت على ابراهيم وعلى ال ابراهيم انك حميد مجيد', tr: {
    en: 'O Allah, send blessings upon Muhammad and the family of Muhammad, as You sent blessings upon Ibrahim and the family of Ibrahim; You are the Praiseworthy, the Glorious.',
    ur: 'اے اللہ! محمد ﷺ اور آلِ محمد پر رحمت نازل فرما، جیسے تو نے ابراہیم اور آلِ ابراہیم پر رحمت نازل فرمائی، بے شک تو قابلِ تعریف، بزرگی والا ہے۔',
    hi: 'ऐ अल्लाह! मुहम्मद ﷺ और आल-ए-मुहम्मद पर रहमत नाज़िल फ़रमा, जैसे तूने इब्राहीम और आल-ए-इब्राहीम पर रहमत नाज़िल फ़रमाई, बेशक तू तारीफ़ के लायक़, बुज़ुर्गी वाला है।',
    'ur-Latn': 'Aye Allah! Muhammad ﷺ aur aal-e-Muhammad par rehmat nazil farma, jaise tu ne Ibrahim aur aal-e-Ibrahim par rehmat nazil farmai, beshak tu qabil-e-tareef, buzurgi wala hai.' } },
  { ar: 'وارض اللهم عن الخلفاء الراشدين ابي بكر وعمر وعثمان وعلي', tr: {
    en: 'And be pleased, O Allah, with the rightly guided caliphs: Abu Bakr, Umar, Uthman and Ali.',
    ur: 'اور اے اللہ! خلفائے راشدین ابوبکر، عمر، عثمان اور علی سے راضی ہو جا۔',
    hi: 'और ऐ अल्लाह! ख़ुलफ़ा-ए-राशिदीन अबू बक्र, उमर, उस्मान और अली से राज़ी हो जा।',
    'ur-Latn': 'Aur aye Allah! Khulafa-e-Rashideen Abu Bakr, Umar, Usman aur Ali se raazi ho ja.' } },
  { ar: 'وعن الصحابة اجمعين', tr: { en: 'and with all the Companions.', ur: 'اور تمام صحابہ سے۔', hi: 'और तमाम सहाबा से।', 'ur-Latn': 'aur tamam sahaba se.' } },
  { ar: 'اللهم اغفر للمؤمنين والمؤمنات والمسلمين والمسلمات', tr: {
    en: 'O Allah, forgive the believing men and women and the Muslim men and women.',
    ur: 'اے اللہ! مومن مردوں اور مومن عورتوں اور مسلمان مردوں اور مسلمان عورتوں کی مغفرت فرما۔',
    hi: 'ऐ अल्लाह! मोमिन मर्दों और मोमिन औरतों और मुसलमान मर्दों और मुसलमान औरतों की मग़फ़िरत फ़रमा।',
    'ur-Latn': 'Aye Allah! Momin mardon aur momin auraton aur musalman mardon aur musalman auraton ki maghfirat farma.' } },
  { ar: 'الاحياء منهم والاموات', tr: { en: 'the living among them and the dead.', ur: 'ان میں سے زندوں کی بھی اور مُردوں کی بھی۔', hi: 'उनमें से ज़िंदों की भी और मुर्दों की भी।', 'ur-Latn': 'un mein se zindon ki bhi aur murdon ki bhi.' } },
  { ar: 'اللهم اعز الاسلام والمسلمين', tr: {
    en: 'O Allah, grant honour to Islam and the Muslims.',
    ur: 'اے اللہ! اسلام اور مسلمانوں کو عزت عطا فرما۔',
    hi: 'ऐ अल्लाह! इस्लाम और मुसलमानों को इज़्ज़त अता फ़रमा।',
    'ur-Latn': 'Aye Allah! Islam aur musalmanon ko izzat ata farma.' } },
  { ar: 'يا ارحم الراحمين', tr: { en: 'O Most Merciful of the merciful.', ur: 'اے سب رحم کرنے والوں سے بڑھ کر رحم کرنے والے!', hi: 'ऐ सब रहम करने वालों से बढ़कर रहम करने वाले!', 'ur-Latn': 'Aye sab reham karne walon se badh kar reham karne wale!' } },
  { ar: 'يا رب العالمين', tr: { en: 'O Lord of the worlds.', ur: 'اے تمام جہانوں کے رب!', hi: 'ऐ तमाम जहानों के रब!', 'ur-Latn': 'Aye tamam jahanon ke Rab!' } },
  { ar: 'فاذكروا الله العظيم يذكركم', tr: {
    en: 'So remember Allah, the Mighty, and He will remember you;',
    ur: 'پس عظمت والے اللہ کو یاد کرو، وہ تمہیں یاد کرے گا؛',
    hi: 'तो अज़मत वाले अल्लाह को याद करो, वह तुम्हें याद करेगा;',
    'ur-Latn': 'Pas azmat wale Allah ko yaad karo, woh tumhein yaad karega;' } },
  { ar: 'وادعوه يستجب لكم', tr: { en: 'call upon Him and He will answer you;', ur: 'اسے پکارو، وہ تمہاری دعا قبول کرے گا؛', hi: 'उसे पुकारो, वह तुम्हारी दुआ क़बूल करेगा;', 'ur-Latn': 'use pukaro, woh tumhari dua qubool karega;' } },
  { ar: 'واشكروه على نعمه يزدكم', tr: { en: 'thank Him for His blessings and He will give you more;', ur: 'اس کی نعمتوں پر اس کا شکر ادا کرو، وہ تمہیں اور دے گا؛', hi: 'उसकी नेमतों पर उसका शुक्र अदा करो, वह तुम्हें और देगा;', 'ur-Latn': 'uski nematon par uska shukr ada karo, woh tumhein aur dega;' } },
  { ar: 'الله اكبر الله اكبر لا اله الا الله والله اكبر الله اكبر ولله الحمد', tr: {
    en: 'Allah is the Greatest, Allah is the Greatest. There is no god but Allah. Allah is the Greatest, Allah is the Greatest, and all praise is for Allah.',
    ur: 'اللہ سب سے بڑا ہے، اللہ سب سے بڑا ہے، اللہ کے سوا کوئی معبود نہیں، اللہ سب سے بڑا ہے، اللہ سب سے بڑا ہے، اور تمام تعریفیں اللہ ہی کے لیے ہیں۔',
    hi: 'अल्लाह सबसे बड़ा है, अल्लाह सबसे बड़ा है, अल्लाह के सिवा कोई माबूद नहीं, अल्लाह सबसे बड़ा है, अल्लाह सबसे बड़ा है, और सारी तारीफ़ अल्लाह ही के लिए है।',
    'ur-Latn': 'Allah sab se bada hai, Allah sab se bada hai, Allah ke siwa koi mabood nahin, Allah sab se bada hai, Allah sab se bada hai, aur tamam tareefein Allah hi ke liye hain.' } },
];
