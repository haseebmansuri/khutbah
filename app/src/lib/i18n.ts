import { useSettings } from './languages';

// The app's own words (buttons, menus, headings) in Hindi, Urdu and Roman Urdu.
// Qur'an, hadith and dua translations come from their sources, not from here.
// Each row: English, Hindi, Urdu, Roman Urdu. A missing string falls back to English.

type Row = [en: string, hi: string, ur: string, urLatn: string];

const ROWS: Row[] = [
  // Masjid directory, masjid page, TV screen, khutbah library
  ['Added by the masjid', 'मस्जिद ने जोड़ा', 'مسجد نے شامل کیا', 'Masjid ne shamil kiya'],
  ['Masjids', 'मस्जिदें', 'مساجد', 'Masajid'],
  ['Find a masjid in Ahmedabad and Surat, see its Jumu‘ah time and follow its khutbah live in your language.', 'अहमदाबाद और सूरत में मस्जिद ढूँढें, उसका जुमा का वक़्त देखें और उसका ख़ुत्बा अपनी भाषा में लाइव सुनें।', 'احمد آباد اور سورت میں مسجد تلاش کریں، اس کا جمعہ کا وقت دیکھیں اور اس کا خطبہ اپنی زبان میں لائیو سنیں۔', 'Ahmedabad aur Surat mein masjid talaash karein, us ka Jumma ka waqt dekhein aur us ka khutbah apni zabaan mein live sunein.'],
  ['Live now', 'अभी लाइव', 'ابھی لائیو', 'Abhi live'],
  ['{title} · {n} listening · code {code}', '{title} · {n} सुन रहे हैं · कोड {code}', '{title} · {n} سن رہے ہیں · کوڈ {code}', '{title} · {n} sun rahe hain · code {code}'],
  ['Search', 'खोजें', 'تلاش کریں', 'Talaash karein'],
  ['Name, area or city', 'नाम, इलाक़ा या शहर', 'نام، علاقہ یا شہر', 'Naam, ilaqa ya shehar'],
  ['1 masjid', '1 मस्जिद', '1 مسجد', '1 masjid'],
  ['{n} masjids', '{n} मस्जिदें', '{n} مساجد', '{n} masajid'],
  ['nearest first', 'सबसे नज़दीक पहले', 'سب سے قریب پہلے', 'sab se qareeb pehle'],
  ['Jumu‘ah {time}', 'जुमा {time}', 'جمعہ {time}', 'Jumma {time}'],
  ['Live translation now', 'अभी लाइव तर्जुमा', 'ابھی لائیو ترجمہ', 'Abhi live tarjuma'],
  ['Is your masjid missing?', 'आपकी मस्जिद नहीं दिख रही?', 'آپ کی مسجد نظر نہیں آ رہی؟', 'Aap ki masjid nazar nahin aa rahi?'],
  ['{n} masjids are listed so far: OpenStreetMap’s, and masjids that added themselves. A masjid’s committee can add it, publish its timings and start live translation from the mosque dashboard.', 'अब तक {n} मस्जिदें दर्ज हैं: OpenStreetMap से, और वे मस्जिदें जिन्होंने ख़ुद को जोड़ा। मस्जिद की कमेटी उसे जोड़ सकती है, उसके औक़ात दे सकती है और मस्जिद डैशबोर्ड से लाइव तर्जुमा शुरू कर सकती है।', 'اب تک {n} مساجد درج ہیں: OpenStreetMap سے، اور وہ مساجد جنہوں نے خود کو شامل کیا۔ مسجد کی کمیٹی اسے شامل کر سکتی ہے، اس کے اوقات شائع کر سکتی ہے اور مسجد ڈیش بورڈ سے لائیو ترجمہ شروع کر سکتی ہے۔', 'Ab tak {n} masajid darj hain: OpenStreetMap se, aur woh masajid jinhon ne khud ko shamil kiya. Masjid ki committee use shamil kar sakti hai, us ke auqaat shaya kar sakti hai aur mosque dashboard se live tarjuma shuru kar sakti hai.'],
  ['Mosque dashboard', 'मस्जिद डैशबोर्ड', 'مسجد ڈیش بورڈ', 'Mosque dashboard'],
  ['Timings, live khutbah, QR poster', 'औक़ात, लाइव ख़ुत्बा, QR पोस्टर', 'اوقات، لائیو خطبہ، QR پوسٹر', 'Auqaat, live khutbah, QR poster'],
  ['No masjid matches “{q}”. Try another spelling, or the area name.', '“{q}” से कोई मस्जिद नहीं मिली। दूसरी स्पेलिंग या इलाक़े का नाम आज़माएँ।', '“{q}” سے کوئی مسجد نہیں ملی۔ دوسرا املا یا علاقے کا نام آزمائیں۔', '“{q}” se koi masjid nahin mili. Doosri spelling ya ilaqe ka naam aazmaayein.'],
  ['Zuhr', 'ज़ुहर', 'ظہر', 'Zuhr'],
  ['{d} away', '{d} दूर', '{d} دور', '{d} door'],
  ['LIVE NOW', 'अभी लाइव', 'ابھی لائیو', 'ABHI LIVE'],
  ['{n} listening · translated into {k} languages', '{n} सुन रहे हैं · {k} भाषाओं में तर्जुमा', '{n} سن رہے ہیں · {k} زبانوں میں ترجمہ', '{n} sun rahe hain · {k} zabaanon mein tarjuma'],
  ['Follow the khutbah', 'ख़ुत्बा लाइव पढ़ें', 'خطبہ لائیو پڑھیں', 'Khutbah live padhein'],
  ['Jumu‘ah and jama‘at', 'जुमा और जमाअत', 'جمعہ اور جماعت', 'Jumma aur jama‘at'],
  ['Imam / khateeb', 'इमाम / ख़तीब', 'امام / خطیب', 'Imam / khateeb'],
  ['updated {date}', 'अपडेट {date}', 'اپ ڈیٹ {date}', 'update {date}'],
  ['This masjid hasn’t added its timings yet.', 'इस मस्जिद ने अभी अपने औक़ात नहीं जोड़े हैं।', 'اس مسجد نے ابھی اپنے اوقات شامل نہیں کیے۔', 'Is masjid ne abhi apne auqaat shamil nahin kiye.'],
  ['We don’t guess jama‘at times. If you look after this masjid, add them in the mosque dashboard.', 'हम जमाअत के औक़ात का अंदाज़ा नहीं लगाते। अगर आप इस मस्जिद की देखभाल करते हैं, तो उन्हें मस्जिद डैशबोर्ड में जोड़ें।', 'ہم جماعت کے اوقات کا اندازہ نہیں لگاتے۔ اگر آپ اس مسجد کی دیکھ بھال کرتے ہیں تو انہیں مسجد ڈیش بورڈ میں شامل کریں۔', 'Hum jama‘at ke auqaat ka andaaza nahin lagaate. Agar aap is masjid ki dekh-bhaal karte hain to unhein mosque dashboard mein shamil karein.'],
  ['Facilities', 'सुविधाएँ', 'سہولیات', 'Sahooliyaat'],
  ['Location', 'जगह', 'مقام', 'Maqaam'],
  ['Directions', 'रास्ता', 'راستہ', 'Raasta'],
  ['Open map', 'नक़्शा खोलें', 'نقشہ کھولیں', 'Naqsha kholein'],
  ['Website', 'वेबसाइट', 'ویب سائٹ', 'Website'],
  ['Name and location added by the masjid’s committee and checked by our team.', 'नाम और जगह मस्जिद की कमेटी ने जोड़ी है और हमारी टीम ने जाँची है।', 'نام اور مقام مسجد کی کمیٹی نے شامل کیے ہیں اور ہماری ٹیم نے جانچے ہیں۔', 'Naam aur maqaam masjid ki committee ne shamil kiye hain aur hamari team ne jaanche hain.'],
  ['Fix it on OpenStreetMap', 'OpenStreetMap पर सुधारें', 'OpenStreetMap پر درست کریں', 'OpenStreetMap par durust karein'],
  ['Khutbah ended', 'ख़ुत्बा ख़त्म हुआ', 'خطبہ ختم ہوا', 'Khutbah khatam hua'],
  ['Reconnecting…', 'दोबारा जुड़ रहे हैं…', 'دوبارہ جڑ رہے ہیں…', 'Dobara jur rahe hain…'],
  ['Connecting…', 'जुड़ रहे हैं…', 'جڑ رہے ہیں…', 'Jur rahe hain…'],
  ['Scan to follow in your language', 'अपनी भाषा में पढ़ने के लिए स्कैन करें', 'اپنی زبان میں پڑھنے کے لیے اسکین کریں', 'Apni zabaan mein padhne ke liye scan karein'],
  ['The khutbah has ended.', 'ख़ुत्बा ख़त्म हो गया।', 'خطبہ ختم ہو گیا۔', 'Khutbah khatam ho gaya.'],
  ['The khutbah will appear here when the imam begins.', 'इमाम के शुरू करते ही ख़ुत्बा यहाँ दिखेगा।', 'امام کے شروع کرتے ہی خطبہ یہاں نظر آئے گا۔', 'Imam ke shuru karte hi khutbah yahan nazar aayega.'],
  ['Khutbah library', 'ख़ुत्बों की लाइब्रेरी', 'خطبات کی لائبریری', 'Khutbaat ki library'],
  ['Khutbahs you heard, and recorded ones. Search the words said, in Arabic or in your language.', 'आपके सुने हुए और रिकॉर्ड किए हुए ख़ुत्बे। कही गई बातें अरबी या अपनी भाषा में खोजें।', 'آپ کے سنے ہوئے اور ریکارڈ شدہ خطبات۔ کہی گئی باتیں عربی یا اپنی زبان میں تلاش کریں۔', 'Aap ke sune hue aur record shuda khutbaat. Kahi gayi baatein Arabi ya apni zabaan mein talaash karein.'],
  ['Topics', 'मौज़ू', 'موضوعات', 'Mauzoo‘aat'],
  ['Masjid', 'मस्जिद', 'مسجد', 'Masjid'],
  ['Speaker', 'ख़तीब', 'خطیب', 'Khateeb'],
  ['Loading…', 'लोड हो रहा है…', 'لوڈ ہو رہا ہے…', 'Load ho raha hai…'],
  ['1 khutbah', '1 ख़ुत्बा', '1 خطبہ', '1 khutbah'],
  ['{n} khutbahs', '{n} ख़ुत्बे', '{n} خطبات', '{n} khutbaat'],
  ['Nothing matches “{q}”. Try fewer words, or another spelling.', '“{q}” से कुछ नहीं मिला। कम शब्द या दूसरी स्पेलिंग आज़माएँ।', '“{q}” سے کچھ نہیں ملا۔ کم الفاظ یا دوسرا املا آزمائیں۔', '“{q}” se kuch nahin mila. Kam alfaaz ya doosri spelling aazmaayein.'],
  ['No khutbahs yet. Follow a live khutbah or use Listen with my phone: each one is saved here with its notes.', 'अभी कोई ख़ुत्बा नहीं। लाइव ख़ुत्बा सुनें या “मेरे फ़ोन से सुनें” इस्तेमाल करें: हर ख़ुत्बा अपने नोट्स के साथ यहाँ सेव होता है।', 'ابھی کوئی خطبہ نہیں۔ لائیو خطبہ سنیں یا “میرے فون سے سنیں” استعمال کریں: ہر خطبہ اپنے نوٹس کے ساتھ یہاں محفوظ ہوتا ہے۔', 'Abhi koi khutbah nahin. Live khutbah sunein ya “Mere phone se sunein” istemaal karein: har khutbah apne notes ke saath yahan mehfooz hota hai.'],
  ['Heard', 'सुना', 'سنا', 'Suna'],
  ['Recorded', 'रिकॉर्ड किया', 'ریکارڈ شدہ', 'Record shuda'],
  ['From mosque broadcasts · {n}', 'मस्जिद के प्रसारण से · {n}', 'مسجد کی نشریات سے · {n}', 'Masjid ki nashriyaat se · {n}'],
  ['Khutbahs you heard are kept on this device only. Mosque broadcasts are searchable by everyone, with the words recognised automatically.', 'आपके सुने हुए ख़ुत्बे सिर्फ़ इसी डिवाइस पर रहते हैं। मस्जिद के प्रसारण सब खोज सकते हैं; उनके अल्फ़ाज़ अपने-आप पहचाने गए हैं।', 'آپ کے سنے ہوئے خطبات صرف اسی ڈیوائس پر رہتے ہیں۔ مسجد کی نشریات سب تلاش کر سکتے ہیں؛ ان کے الفاظ خودکار طور پر پہچانے گئے ہیں۔', 'Aap ke sune hue khutbaat sirf isi device par rehte hain. Masjid ki nashriyaat sab talaash kar sakte hain; un ke alfaaz khud-kaar taur par pehchaane gaye hain.'],

  // Tabs and screen titles
  ['Home', 'होम', 'ہوم', 'Home'],
  ['Khutbah', 'ख़ुत्बा', 'خطبہ', 'Khutbah'],
  ['Qur’an', 'क़ुरआन', 'قرآن', 'Quran'],
  ['Duas', 'दुआएँ', 'دعائیں', 'Duaein'],
  ['Learn', 'सीखें', 'سیکھیں', 'Seekhein'],
  ['Settings', 'सेटिंग्स', 'ترتیبات', 'Settings'],
  ['Qibla', 'क़िब्ला', 'قبلہ', 'Qibla'],
  ['Tasbih', 'तस्बीह', 'تسبیح', 'Tasbeeh'],
  ['Reminders', 'याद दिलाना', 'یاد دہانی', 'Yaad-dihani'],
  ['Bayans', 'बयान', 'بیانات', 'Bayanaat'],
  ['Join live khutbah', 'लाइव ख़ुत्बा से जुड़ें', 'لائیو خطبہ میں شامل ہوں', 'Live khutbah mein shamil hon'],
  ['Listen with my phone', 'मेरे फ़ोन से सुनें', 'میرے فون سے سنیں', 'Mere phone se sunein'],
  ['Live', 'लाइव', 'لائیو', 'Live'],
  ['Khutbah notes', 'ख़ुत्बा नोट्स', 'خطبہ نوٹس', 'Khutbah notes'],

  // Home
  ['Assalamu alaikum', 'अस्सलामु अलैकुम', 'السلام علیکم', 'Assalamu alaikum'],
  ['NEXT JUMU‘AH', 'अगला जुमा', 'اگلا جمعہ', 'AGLA JUMMA'],
  ['Today', 'आज', 'آج', 'Aaj'],
  ['Tomorrow', 'कल', 'کل', 'Kal'],
  ['In {n} days', '{n} दिन में', '{n} دن میں', '{n} din mein'],
  ['A FITTING TOPIC THIS WEEK', 'इस हफ़्ते का मौज़ू', 'اس ہفتے کا موضوع', 'IS HAFTE KA MAUZOO'],
  ['Join my mosque', 'अपनी मस्जिद से जुड़ें', 'اپنی مسجد سے جڑیں', 'Apni masjid se judein'],
  ['Start the khutbah', 'ख़ुत्बा शुरू करें', 'خطبہ شروع کریں', 'Khutbah shuru karein'],
  ['One phone near the loudspeaker starts the khutbah; everyone else joins with its code.', 'लाउडस्पीकर के पास एक फ़ोन ख़ुत्बा शुरू करता है; बाक़ी सब उसके कोड से जुड़ते हैं।', 'لاؤڈ اسپیکر کے پاس ایک فون خطبہ شروع کرتا ہے؛ باقی سب اس کے کوڈ سے جڑتے ہیں۔', 'Loudspeaker ke paas ek phone khutbah shuru karta hai; baaqi sab us ke code se judte hain.'],
  ['less accurate', 'कम सटीक', 'کم درست', 'kam durust'],
  ['Try a live khutbah demo →', 'लाइव ख़ुत्बा डेमो देखें →', 'لائیو خطبہ ڈیمو دیکھیں ←', 'Live khutbah demo dekhein →'],
  ['Prayer times', 'नमाज़ के औक़ात', 'نماز کے اوقات', 'Namaz ke auqaat'],
  ['Ayah of the day', 'आज की आयत', 'آج کی آیت', 'Aaj ki aayat'],
  ['Read surah', 'सूरह पढ़ें', 'سورہ پڑھیں', 'Surah padhein'],
  ['How are you feeling?', 'आप कैसा महसूस कर रहे हैं?', 'آپ کیسا محسوس کر رہے ہیں؟', 'Aap kaisa mehsoos kar rahe hain?'],
  ['See all', 'सब देखें', 'سب دیکھیں', 'Sab dekhein'],
  ['Coming up', 'आने वाले दिन', 'آنے والے دن', 'Aane wale din'],
  ['Calendar', 'कैलेंडर', 'کیلنڈر', 'Calendar'],
  ['Explore', 'देखें', 'دریافت کریں', 'Dekhein'],
  ['Recent khutbahs', 'हाल के ख़ुत्बे', 'حالیہ خطبات', 'Haaliya khutbaat'],
  ['All', 'सब', 'سب', 'Sab'],
  ['Now', 'अभी', 'ابھی', 'Abhi'],
  ['Hadith', 'हदीस', 'حدیث', 'Hadith'],
  ['114 surahs · 7 languages', '114 सूरह · 7 भाषाएँ', '114 سورتیں · 7 زبانیں', '114 surah · 7 zabanein'],
  ['Bukhari, Muslim, Nawawi', 'बुख़ारी, मुस्लिम, नववी', 'بخاری، مسلم، نووی', 'Bukhari, Muslim, Nawawi'],
  ['For every moment', 'हर मौक़े के लिए', 'ہر موقع کے لیے', 'Har mauqe ke liye'],
  ['Scholars by topic', 'उलमा, मौज़ू के हिसाब से', 'علما، موضوع کے لحاظ سے', 'Ulama, mauzoo ke hisaab se'],
  ['99 Names', '99 नाम', '99 نام', '99 Naam'],
  ['Asma ul-Husna', 'अस्मा उल-हुस्ना', 'اسماء الحسنیٰ', 'Asma ul-Husna'],
  ['Islamic days & why', 'इस्लामी दिन और उनकी अहमियत', 'اسلامی دن اور ان کی اہمیت', 'Islami din aur unki ahmiyat'],
  ['Count your dhikr', 'अपना ज़िक्र गिनें', 'اپنا ذکر گنیں', 'Apna zikr ginein'],
  ['Direction of the Ka‘bah', 'काबा की दिशा', 'کعبہ کی سمت', 'Kaaba ki simt'],
  ['Qur’an text is always the verified original. Every translation and dua shows whether a scholar has reviewed it. No account. Only anonymous diagnostics, which you can turn off in Settings.', 'क़ुरआन का मतन हमेशा असल और जाँचा हुआ है। हर तर्जुमा और दुआ बताती है कि किसी आलिम ने उसे देखा है या नहीं। कोई अकाउंट नहीं। सिर्फ़ गुमनाम डायग्नॉस्टिक्स, जिन्हें आप सेटिंग्स में बंद कर सकते हैं।', 'قرآن کا متن ہمیشہ اصل اور تصدیق شدہ ہے۔ ہر ترجمہ اور دعا بتاتی ہے کہ کسی عالم نے اسے دیکھا ہے یا نہیں۔ کوئی اکاؤنٹ نہیں۔ صرف گمنام تشخیصی معلومات، جنہیں آپ ترتیبات میں بند کر سکتے ہیں۔', 'Quran ka matan hamesha asal aur tasdeeq shuda hai. Har tarjuma aur dua batati hai ke kisi aalim ne use dekha hai ya nahin. Koi account nahin. Sirf gumnaam diagnostics, jinhein aap Settings mein band kar sakte hain.'],
  ['Copied', 'कॉपी हो गया', 'کاپی ہو گیا', 'Copy ho gaya'],
  ['Couldn’t copy', 'कॉपी नहीं हो सका', 'کاپی نہیں ہو سکا', 'Copy nahin ho saka'],

  // Prayer card and prayers
  ['NEXT PRAYER', 'अगली नमाज़', 'اگلی نماز', 'AGLI NAMAZ'],
  ['in {t}', '{t} में', '{t} میں', '{t} mein'],
  ['Fajr', 'फ़ज्र', 'فجر', 'Fajr'],
  ['Sunrise', 'तुलू', 'طلوع', 'Tulu'],
  ['Dhuhr', 'ज़ुहर', 'ظہر', 'Zuhr'],
  ['Asr', 'अस्र', 'عصر', 'Asr'],
  ['Maghrib', 'मग़रिब', 'مغرب', 'Maghrib'],
  ['Isha', 'इशा', 'عشاء', 'Isha'],
  ['Jumu‘ah', 'जुमा', 'جمعہ', 'Jumma'],
  ['Turn on prayer reminders', 'नमाज़ की याद दिलाना चालू करें', 'نماز کی یاد دہانی آن کریں', 'Namaz ki yaad-dihani on karein'],
  ['Reminders on', 'याद दिलाना चालू है', 'یاد دہانی آن ہے', 'Yaad-dihani on hai'],
  ['Prayer times and qibla', 'नमाज़ के औक़ात और क़िब्ला', 'نماز کے اوقات اور قبلہ', 'Namaz ke auqaat aur qibla'],
  ['Choose your city to see them here.', 'यहाँ देखने के लिए अपना शहर चुनें।', 'یہاں دیکھنے کے لیے اپنا شہر چنیں۔', 'Yahan dekhne ke liye apna shehar chunein.'],
  ['Start times · Karachi method', 'शुरू होने का वक़्त · कराची तरीक़ा', 'آغاز کا وقت · کراچی طریقہ', 'Shuru hone ka waqt · Karachi tareeqa'],
  ['Hanafi Asr', 'हनफ़ी अस्र', 'حنفی عصر', 'Hanafi Asr'],
  ['Shafi‘i Asr', 'शाफ़ई अस्र', 'شافعی عصر', 'Shafai Asr'],
  ['Jumu‘ah jama‘at', 'जुमा जमात', 'جمعہ جماعت', 'Jumma jamaat'],

  // Welcome
  ['STEP {a} OF {b}', 'क़दम {a} / {b}', 'مرحلہ {a} از {b}', 'QADAM {a} / {b}'],
  ['Understand every khutbah', 'हर ख़ुत्बा समझें', 'ہر خطبہ سمجھیں', 'Har khutbah samjhein'],
  ['Which language do you read best?', 'आप कौन सी भाषा सबसे अच्छी पढ़ते हैं?', 'آپ کون سی زبان سب سے اچھی پڑھتے ہیں؟', 'Aap kaunsi zaban sab se achhi padhte hain?'],
  ['Where do you pray?', 'आप कहाँ नमाज़ पढ़ते हैं?', 'آپ کہاں نماز پڑھتے ہیں؟', 'Aap kahan namaz padhte hain?'],
  ['Our promise to you', 'आपसे हमारा वादा', 'آپ سے ہمارا وعدہ', 'Aap se hamara waada'],
  ['The Friday khutbah, translated live into your language, with the Qur’an and duas beside it.', 'जुमे का ख़ुत्बा, लाइव आपकी भाषा में, साथ में क़ुरआन और दुआएँ।', 'جمعے کا خطبہ، براہ راست آپ کی زبان میں، ساتھ قرآن اور دعائیں۔', 'Jumme ka khutbah, live aap ki zaban mein, saath Quran aur duaein.'],
  ['Translations, notes and read-aloud will use this. You can change it any time in Settings.', 'तर्जुमे, नोट्स और पढ़कर सुनाना इसी भाषा में होंगे। आप इसे सेटिंग्स में कभी भी बदल सकते हैं।', 'ترجمے، نوٹس اور پڑھ کر سنانا اسی زبان میں ہوں گے۔ آپ اسے ترتیبات میں کبھی بھی بدل سکتے ہیں۔', 'Tarjume, notes aur padh kar sunana isi zaban mein honge. Aap ise Settings mein kabhi bhi badal sakte hain.'],
  ['For prayer times, your Jumu’ah time and the qibla. You can skip this.', 'नमाज़ के औक़ात, जुमे के वक़्त और क़िब्ले के लिए। आप इसे छोड़ भी सकते हैं।', 'نماز کے اوقات، جمعے کے وقت اور قبلے کے لیے۔ آپ اسے چھوڑ بھی سکتے ہیں۔', 'Namaz ke auqaat, jumme ke waqt aur qible ke liye. Aap ise chhod bhi sakte hain.'],
  ['What we will and won’t do with what you share.', 'आपकी जानकारी के साथ हम क्या करेंगे और क्या नहीं।', 'آپ کی معلومات کے ساتھ ہم کیا کریں گے اور کیا نہیں۔', 'Aap ki maloomat ke saath hum kya karenge aur kya nahin.'],
  ['Join your masjid', 'अपनी मस्जिद से जुड़ें', 'اپنی مسجد سے جڑیں', 'Apni masjid se judein'],
  ['Scan the code on the wall or type it in. The imam’s words appear in your language as he speaks.', 'दीवार पर लगा कोड स्कैन करें या टाइप करें। इमाम साहब की बात बोलते ही आपकी भाषा में दिखेगी।', 'دیوار پر لگا کوڈ اسکین کریں یا لکھیں۔ امام صاحب کی بات بولتے ہی آپ کی زبان میں نظر آئے گی۔', 'Deewar par laga code scan karein ya type karein. Imam sahab ki baat bolte hi aap ki zaban mein nazar aayegi.'],
  ['Listen with your phone', 'अपने फ़ोन से सुनें', 'اپنے فون سے سنیں', 'Apne phone se sunein'],
  ['No code? Hold your phone up during the khutbah. It hears the Arabic, finds the Qur’an verses and translates.', 'कोड नहीं है? ख़ुत्बे के दौरान फ़ोन ऊपर रखें। यह अरबी सुनता है, क़ुरआन की आयतें ढूँढता है और तर्जुमा करता है।', 'کوڈ نہیں ہے؟ خطبے کے دوران فون اوپر رکھیں۔ یہ عربی سنتا ہے، قرآن کی آیات ڈھونڈتا ہے اور ترجمہ کرتا ہے۔', 'Code nahin hai? Khutbe ke dauran phone upar rakhein. Yeh Arabi sunta hai, Quran ki aayaat dhoondta hai aur tarjuma karta hai.'],
  ['Read and learn', 'पढ़ें और सीखें', 'پڑھیں اور سیکھیں', 'Padhein aur seekhein'],
  ['Qur’an, hadith, duas, bayans and the Islamic calendar, in seven Indian languages.', 'क़ुरआन, हदीस, दुआएँ, बयान और इस्लामी कैलेंडर, सात भारतीय भाषाओं में।', 'قرآن، حدیث، دعائیں، بیانات اور اسلامی کیلنڈر، سات ہندوستانی زبانوں میں۔', 'Quran, hadith, duaein, bayanaat aur Islami calendar, saat Hindustani zabanon mein.'],
  ['No account and no ads.', 'न अकाउंट, न विज्ञापन।', 'نہ اکاؤنٹ، نہ اشتہار۔', 'Na account, na ishtehaar.'],
  ['Your location and saved khutbahs stay on this phone.', 'आपकी लोकेशन और सेव किए ख़ुत्बे इसी फ़ोन पर रहते हैं।', 'آپ کی لوکیشن اور محفوظ خطبات اسی فون پر رہتے ہیں۔', 'Aap ki location aur save kiye khutbe isi phone par rehte hain.'],
  ['Khutbah audio is never stored, sold or used to train AI.', 'ख़ुत्बे की आवाज़ न रखी जाती है, न बेची जाती है, न AI सिखाने में इस्तेमाल होती है।', 'خطبے کی آواز نہ رکھی جاتی ہے، نہ بیچی جاتی ہے، نہ AI سکھانے میں استعمال ہوتی ہے۔', 'Khutbe ki aawaz na rakhi jaati hai, na bechi jaati hai, na AI sikhane mein istemal hoti hai.'],
  ['Qur’an is shown from established translations, never machine-translated.', 'क़ुरआन मशहूर तर्जुमों से दिखाया जाता है, कभी मशीन से नहीं।', 'قرآن معروف تراجم سے دکھایا جاتا ہے، کبھی مشین سے نہیں۔', 'Quran maroof tarajim se dikhaya jaata hai, kabhi machine se nahin.'],
  ['Anonymous diagnostics (errors and how the app is used, never audio or your name) help us fix problems. Turn them off in Settings, under Privacy.', 'गुमनाम डायग्नॉस्टिक्स (ग़लतियाँ और ऐप कैसे इस्तेमाल होता है; आवाज़ या आपका नाम कभी नहीं) से हम दिक़्क़तें ठीक करते हैं। इन्हें सेटिंग्स में प्राइवेसी के नीचे बंद कर सकते हैं।', 'گمنام تشخیصی معلومات (خرابیاں اور ایپ کا استعمال؛ آواز یا آپ کا نام کبھی نہیں) سے ہم مسائل ٹھیک کرتے ہیں۔ انہیں ترتیبات میں پرائیویسی کے تحت بند کر سکتے ہیں۔', 'Gumnaam diagnostics (ghaltiyan aur app ka istemal; aawaz ya aap ka naam kabhi nahin) se hum masail theek karte hain. Inhein Settings mein Privacy ke neeche band kar sakte hain.'],
  ['The khutbah text is sent only if you turn on “Help improve accuracy”.', 'ख़ुत्बे का मतन सिर्फ़ तभी भेजा जाता है जब आप “सटीकता बेहतर करने में मदद करें” चालू करें।', 'خطبے کا متن صرف تب بھیجا جاتا ہے جب آپ “درستی بہتر بنانے میں مدد کریں” آن کریں۔', 'Khutbe ka matan sirf tab bheja jaata hai jab aap “Durusti behtar banane mein madad karein” on karein.'],
  ['Continue', 'आगे', 'آگے', 'Aage'],
  ['Back', 'पीछे', 'پیچھے', 'Peechhe'],
  ['Skip', 'छोड़ें', 'چھوڑیں', 'Chhodein'],
  ['Start', 'शुरू करें', 'شروع کریں', 'Shuru karein'],

  // Setup and settings
  ['Use my location', 'मेरी लोकेशन इस्तेमाल करें', 'میری لوکیشن استعمال کریں', 'Meri location istemal karein'],
  ['Finding you…', 'ढूँढ रहे हैं…', 'تلاش ہو رہی ہے…', 'Dhoond rahe hain…'],
  ['Search city', 'शहर खोजें', 'شہر تلاش کریں', 'Shehar talaash karein'],
  ['No city found. Use my location instead.', 'कोई शहर नहीं मिला। इसके बजाय अपनी लोकेशन इस्तेमाल करें।', 'کوئی شہر نہیں ملا۔ اس کے بجائے اپنی لوکیشن استعمال کریں۔', 'Koi shehar nahin mila. Iske bajaye apni location istemal karein.'],
  ['Location permission was not given. Pick your city below instead.', 'लोकेशन की इजाज़त नहीं मिली। नीचे से अपना शहर चुनें।', 'لوکیشن کی اجازت نہیں ملی۔ نیچے سے اپنا شہر چنیں۔', 'Location ki ijazat nahin mili. Neeche se apna shehar chunein.'],
  ['Couldn’t get your location. Pick your city below.', 'आपकी लोकेशन नहीं मिल सकी। नीचे से अपना शहर चुनें।', 'آپ کی لوکیشن نہیں مل سکی۔ نیچے سے اپنا شہر چنیں۔', 'Aap ki location nahin mil saki. Neeche se apna shehar chunein.'],
  ['Your location stays on this phone. It is only used to work out prayer times and the qibla.', 'आपकी लोकेशन इसी फ़ोन पर रहती है। यह सिर्फ़ नमाज़ के औक़ात और क़िब्ले के लिए इस्तेमाल होती है।', 'آپ کی لوکیشن اسی فون پر رہتی ہے۔ یہ صرف نماز کے اوقات اور قبلے کے لیے استعمال ہوتی ہے۔', 'Aap ki location isi phone par rehti hai. Yeh sirf namaz ke auqaat aur qible ke liye istemal hoti hai.'],
  ['Translation language', 'तर्जुमे की भाषा', 'ترجمے کی زبان', 'Tarjume ki zaban'],
  ['App language', 'ऐप की भाषा', 'ایپ کی زبان', 'App ki zaban'],
  ['Same as translation', 'तर्जुमे वाली', 'ترجمے والی', 'Tarjume wali'],
  ['English', 'अंग्रेज़ी', 'انگریزی', 'English'],
  ['Asr time', 'अस्र का वक़्त', 'عصر کا وقت', 'Asr ka waqt'],
  ['Hanafi (later)', 'हनफ़ी (बाद में)', 'حنفی (بعد میں)', 'Hanafi (baad mein)'],
  ['Shafi‘i, Maliki, Hanbali', 'शाफ़ई, मालिकी, हंबली', 'شافعی، مالکی، حنبلی', 'Shafai, Maliki, Hanbali'],
  ['Jumu‘ah jama‘at at my masjid', 'मेरी मस्जिद में जुमे की जमात', 'میری مسجد میں جمعے کی جماعت', 'Meri masjid mein jumme ki jamaat'],
  ['Prayer and Jumu‘ah reminders', 'नमाज़ और जुमे की याद दिलाना', 'نماز اور جمعے کی یاد دہانی', 'Namaz aur jumme ki yaad-dihani'],
  ['On', 'चालू', 'آن', 'On'],
  ['Off', 'बंद', 'آف', 'Off'],
  ['Reading', 'पढ़ना', 'پڑھنا', 'Padhna'],
  ['Text size', 'अक्षर का आकार', 'حروف کا سائز', 'Huroof ka size'],
  ['Small', 'छोटा', 'چھوٹا', 'Chhota'],
  ['Normal', 'सामान्य', 'عام', 'Aam'],
  ['Large', 'बड़ा', 'بڑا', 'Bada'],
  ['Extra large', 'बहुत बड़ा', 'بہت بڑا', 'Bahut bada'],
  ['Huge', 'सबसे बड़ा', 'سب سے بڑا', 'Sab se bada'],
  ['Khutbah view', 'ख़ुत्बा कैसे दिखे', 'خطبہ کیسے دکھے', 'Khutbah kaise dikhe'],
  ['Line by line', 'लाइन दर लाइन', 'سطر بہ سطر', 'Line ba line'],
  ['Full translation', 'पूरा तर्जुमा', 'مکمل ترجمہ', 'Mukammal tarjuma'],
  ['Show Arabic', 'अरबी दिखाएँ', 'عربی دکھائیں', 'Arabi dikhayein'],
  ['Show transliteration (Roman)', 'रोमन उच्चारण दिखाएँ', 'رومن تلفظ دکھائیں', 'Roman talaffuz dikhayein'],
  ['Read aloud', 'पढ़कर सुनाएँ', 'پڑھ کر سنائیں', 'Padh kar sunayein'],
  ['Reading aloud', 'सुना रहे हैं', 'سنا رہے ہیں', 'Suna rahe hain'],
  ['Speed', 'रफ़्तार', 'رفتار', 'Raftaar'],
  ['Slow', 'धीमा', 'آہستہ', 'Aahista'],
  ['Fast', 'तेज़', 'تیز', 'Tez'],
  ['Hear a sample', 'नमूना सुनें', 'نمونہ سنیں', 'Namoona sunein'],
  ['Stop', 'रोकें', 'روکیں', 'Rokein'],
  ['Your data', 'आपका डेटा', 'آپ کا ڈیٹا', 'Aap ka data'],
  ['Delete saved khutbahs', 'सेव किए ख़ुत्बे मिटाएँ', 'محفوظ خطبات مٹائیں', 'Save kiye khutbe mitayein'],
  ['Clear Qur’an bookmarks and last read', 'क़ुरआन बुकमार्क और आख़िरी पढ़ा हटाएँ', 'قرآن بک مارک اور آخری پڑھا ہٹائیں', 'Quran bookmark aur aakhri padha hatayein'],
  ['Show the welcome again', 'शुरुआत फिर से दिखाएँ', 'آغاز دوبارہ دکھائیں', 'Aaghaz dobara dikhayein'],
  ['Our promise', 'हमारा वादा', 'ہمارا وعدہ', 'Hamara waada'],
  ['Sources', 'स्रोत', 'ماخذ', 'Maakhaz'],
  ['Privacy', 'प्राइवेसी', 'پرائیویسی', 'Privacy'],
  ['Send anonymous diagnostics', 'गुमनाम डायग्नॉस्टिक्स भेजें', 'گمنام تشخیصی معلومات بھیجیں', 'Gumnaam diagnostics bhejein'],
  ['Errors and how the app is used (never audio, your name or an account), so problems can be fixed. On unless you turn it off.', 'ग़लतियाँ और ऐप कैसे इस्तेमाल होता है (आवाज़, आपका नाम या अकाउंट कभी नहीं), ताकि दिक़्क़तें ठीक हो सकें। जब तक आप बंद न करें, चालू रहता है।', 'خرابیاں اور ایپ کا استعمال (آواز، آپ کا نام یا اکاؤنٹ کبھی نہیں)، تاکہ مسائل ٹھیک ہو سکیں۔ جب تک آپ بند نہ کریں، آن رہتا ہے۔', 'Ghaltiyan aur app ka istemal (aawaz, aap ka naam ya account kabhi nahin), taake masail theek ho sakein. Jab tak aap band na karein, on rehta hai.'],
  ['Help improve accuracy', 'सटीकता बेहतर करने में मदद करें', 'درستی بہتر بنانے میں مدد کریں', 'Durusti behtar banane mein madad karein'],
  ['Also send the khutbah text the app heard (not the audio), so recognition and translation can be checked and improved. Off unless you turn it on.', 'ऐप ने ख़ुत्बे का जो मतन सुना, वह भी भेजें (आवाज़ नहीं), ताकि पहचान और तर्जुमा जाँचे और बेहतर किए जा सकें। जब तक आप चालू न करें, बंद रहता है।', 'ایپ نے خطبے کا جو متن سنا، وہ بھی بھیجیں (آواز نہیں)، تاکہ پہچان اور ترجمہ جانچے اور بہتر کیے جا سکیں۔ جب تک آپ آن نہ کریں، بند رہتا ہے۔', 'App ne khutbe ka jo matan suna, woh bhi bhejein (aawaz nahin), taake pehchaan aur tarjuma jaanche aur behtar kiye ja sakein. Jab tak aap on na karein, band rehta hai.'],

  // Reminders
  ['Salah', 'नमाज़', 'نماز', 'Namaz'],
  ['Friday', 'जुमा', 'جمعہ', 'Jumma'],
  ['All five prayers', 'पाँचों नमाज़ें', 'پانچوں نمازیں', 'Paanchon namazein'],
  ['When', 'कब', 'کب', 'Kab'],
  ['At the time', 'वक़्त पर', 'وقت پر', 'Waqt par'],
  ['10 min before', '10 मिनट पहले', '10 منٹ پہلے', '10 minute pehle'],
  ['15 min before', '15 मिनट पहले', '15 منٹ پہلے', '15 minute pehle'],
  ['Jumu‘ah reminder', 'जुमे की याद', 'جمعے کی یاد دہانی', 'Jumme ki yaad'],
  ['Surah Al-Kahf', 'सूरह अल-कहफ़', 'سورۃ الکہف', 'Surah Al-Kahf'],
  ['Friday at 9:00 am, opens the surah', 'जुमे को सुबह 9 बजे, सूरह खोलता है', 'جمعے کو صبح 9 بجے، سورہ کھولتا ہے', 'Jumme ko subah 9 baje, surah kholta hai'],
  ['Choose city', 'शहर चुनें', 'شہر چنیں', 'Shehar chunein'],
  ['Notifications aren’t allowed yet, so alerts won’t pop up here. Your choices are saved.', 'नोटिफ़िकेशन की अभी इजाज़त नहीं दी गई है, इसलिए यहाँ अलर्ट नहीं आएँगे। आपकी पसंद सेव है।', 'نوٹیفکیشن کی ابھی اجازت نہیں دی گئی، اس لیے یہاں الرٹ نہیں آئیں گے۔ آپ کی پسند محفوظ ہے۔', 'Notifications ki abhi ijazat nahin di gayi, is liye yahan alert nahin aayenge. Aap ki pasand save hai.'],
  ['Allow notifications', 'नोटिफ़िकेशन की इजाज़त दें', 'نوٹیفکیشن کی اجازت دیں', 'Notifications ki ijazat dein'],
  ['This browser has blocked notifications for this page, so alerts won’t pop up here. Your choices are saved and work in the phone app.', 'इस ब्राउज़र ने इस पेज की नोटिफ़िकेशन रोक दी हैं, इसलिए यहाँ अलर्ट नहीं आएँगे। आपकी पसंद सेव है और फ़ोन ऐप में काम करेगी।', 'اس براؤزر نے اس صفحے کی نوٹیفکیشن روک دی ہیں، اس لیے یہاں الرٹ نہیں آئیں گے۔ آپ کی پسند محفوظ ہے اور فون ایپ میں کام کرے گی۔', 'Is browser ne is page ki notifications rok di hain, is liye yahan alert nahin aayenge. Aap ki pasand save hai aur phone app mein kaam karegi.'],
  ['Notifications are turned off for this app. Allow them in your phone settings, then try again.', 'इस ऐप की नोटिफ़िकेशन बंद हैं। फ़ोन की सेटिंग्स में इन्हें चालू करें, फिर दोबारा कोशिश करें।', 'اس ایپ کی نوٹیفکیشن بند ہیں۔ فون کی ترتیبات میں انہیں آن کریں، پھر دوبارہ کوشش کریں۔', 'Is app ki notifications band hain. Phone ki settings mein inhein on karein, phir dobara koshish karein.'],

  // Tasbih
  ['Rounds', 'चक्कर', 'چکر', 'Chakkar'],
  ['This dhikr', 'यह ज़िक्र', 'یہ ذکر', 'Yeh zikr'],
  ['All time', 'कुल', 'کل', 'Kul'],
  ['Start again', 'फिर से शुरू', 'دوبارہ شروع', 'Dobara shuru'],
  ['Tap anywhere on the circle', 'घेरे पर कहीं भी दबाएँ', 'دائرے پر کہیں بھی دبائیں', 'Daire par kahin bhi dabayein'],
  ['of {n}', '{n} में से', '{n} میں سے', '{n} mein se'],

  // Khutbah tab
  ['Follow the khutbah in your language, live or recorded, and know what this time of the year is about.', 'ख़ुत्बा अपनी भाषा में सुनें, लाइव या रिकॉर्ड किया हुआ, और जानें साल के इस वक़्त की अहमियत।', 'خطبہ اپنی زبان میں سنیں، براہ راست یا ریکارڈ شدہ، اور جانیں سال کے اس وقت کی اہمیت۔', 'Khutbah apni zaban mein sunein, live ya record kiya hua, aur jaanein saal ke is waqt ki ahmiyat.'],
  ['LISTEN NOW', 'अभी सुनें', 'ابھی سنیں', 'ABHI SUNEIN'],
  ['Hold your phone up in the masjid, or join your mosque’s live stream with a code.', 'मस्जिद में फ़ोन ऊपर रखें, या कोड से अपनी मस्जिद की लाइव स्ट्रीम से जुड़ें।', 'مسجد میں فون اوپر رکھیں، یا کوڈ سے اپنی مسجد کی لائیو اسٹریم سے جڑیں۔', 'Masjid mein phone upar rakhein, ya code se apni masjid ki live stream se judein.'],
  ['Join with code', 'कोड से जुड़ें', 'کوڈ سے جڑیں', 'Code se judein'],
  ['Try the live demo →', 'लाइव डेमो देखें →', 'لائیو ڈیمو دیکھیں ←', 'Live demo dekhein →'],
  ['This Friday', 'इस जुमे', 'اس جمعے', 'Is jumme'],
  ['SUGGESTED TOPIC', 'सुझाया गया मौज़ू', 'تجویز کردہ موضوع', 'TAJVEEZ KARDA MAUZOO'],
  ['Ayat, hadith and points →', 'आयतें, हदीस और नुक़्ते →', 'آیات، احادیث اور نکات ←', 'Aayaat, hadith aur nukaat →'],
  ['My khutbahs', 'मेरे ख़ुत्बे', 'میرے خطبات', 'Mere khutbe'],
  ['Nothing saved yet', 'अभी कुछ सेव नहीं', 'ابھی کچھ محفوظ نہیں', 'Abhi kuchh save nahin'],
  ['Every khutbah you follow is saved here when you press Stop, with a summary, key lessons, the verses quoted and one thing to act on this week.', 'आप जो भी ख़ुत्बा सुनते हैं, रोकने पर यहाँ सेव होता है: ख़ुलासा, अहम सबक़, पढ़ी गई आयतें और इस हफ़्ते करने की एक बात।', 'آپ جو بھی خطبہ سنتے ہیں، روکنے پر یہاں محفوظ ہوتا ہے: خلاصہ، اہم اسباق، پڑھی گئی آیات اور اس ہفتے کرنے کی ایک بات۔', 'Aap jo bhi khutbah sunte hain, rokne par yahan save hota hai: khulasa, aham asbaaq, padhi gayi aayaat aur is hafte karne ki ek baat.'],
  ['Recorded khutbahs', 'रिकॉर्ड किए ख़ुत्बे', 'ریکارڈ شدہ خطبات', 'Record kiye khutbe'],
  ['Islamic calendar', 'इस्लामी कैलेंडर', 'اسلامی کیلنڈر', 'Islami calendar'],
  ['The twelve months', 'बारह महीने', 'بارہ مہینے', 'Baarah mahine'],
  ['Topics for any Jumu‘ah', 'किसी भी जुमे के मौज़ू', 'کسی بھی جمعے کے موضوعات', 'Kisi bhi jumme ke mauzoo'],
  ['Sunnahs of Friday', 'जुमे की सुन्नतें', 'جمعے کی سنتیں', 'Jumme ki sunnatein'],

  // Learn, Qur'an and Duas tabs
  ['Hadith books, the basics of the deen, the 99 Names, the prophets, and bayans from trusted scholars.', 'हदीस की किताबें, दीन की बुनियादी बातें, 99 नाम, अंबिया, और भरोसेमंद उलमा के बयान।', 'حدیث کی کتابیں، دین کی بنیادی باتیں، 99 نام، انبیاء، اور معتبر علما کے بیانات۔', 'Hadith ki kitaabein, deen ki buniyadi baatein, 99 naam, ambiya, aur motabar ulama ke bayanaat.'],
  ['Hadith books', 'हदीस की किताबें', 'حدیث کی کتابیں', 'Hadith ki kitaabein'],
  ['Know your deen', 'अपना दीन जानें', 'اپنا دین جانیں', 'Apna deen jaanein'],
  ['All scholars', 'सभी उलमा', 'تمام علما', 'Tamaam ulama'],
  ['Bayans by topic and scholar', 'मौज़ू और आलिम के हिसाब से बयान', 'موضوع اور عالم کے لحاظ سے بیانات', 'Mauzoo aur aalim ke hisaab se bayanaat'],
  ['The Noble Qur’an', 'क़ुरआन मजीद', 'قرآن مجید', 'Quran Majeed'],
  ['114 surahs with Arabic, transliteration and translation in English, Hindi, Urdu, Bengali, Malayalam and Tamil. Listen ayah by ayah.', '114 सूरह, अरबी, उच्चारण और अंग्रेज़ी, हिन्दी, उर्दू, बांग्ला, मलयालम और तमिल तर्जुमे के साथ। आयत दर आयत सुनें।', '114 سورتیں، عربی، تلفظ اور انگریزی، ہندی، اردو، بنگالی، ملیالم اور تمل ترجمے کے ساتھ۔ آیت بہ آیت سنیں۔', '114 surah, Arabi, talaffuz aur English, Hindi, Urdu, Bangla, Malayalam aur Tamil tarjume ke saath. Aayat ba aayat sunein.'],
  ['CONTINUE READING', 'जहाँ छोड़ा था वहाँ से पढ़ें', 'جہاں چھوڑا تھا وہاں سے پڑھیں', 'JAHAN CHHODA THA WAHAN SE PADHEIN'],
  ['BOOKMARKS', 'बुकमार्क', 'بک مارک', 'BOOKMARKS'],
  ['ayah {n}', 'आयत {n}', 'آیت {n}', 'aayat {n}'],
  ['Surah name, number, 2:255, or Arabic words', 'सूरह का नाम, नंबर, 2:255 या अरबी शब्द', 'سورہ کا نام، نمبر، 2:255 یا عربی الفاظ', 'Surah ka naam, number, 2:255 ya Arabi alfaaz'],
  ['Go to {ref} →', '{ref} पर जाएँ →', '{ref} پر جائیں ←', '{ref} par jayein →'],
  ['{name} has {n} ayat.', '{name} में {n} आयतें हैं।', '{name} میں {n} آیات ہیں۔', '{name} mein {n} aayaat hain.'],
  ['There are 114 surahs.', 'क़ुरआन में 114 सूरह हैं।', 'قرآن میں 114 سورتیں ہیں۔', 'Quran mein 114 surah hain.'],
  ['Ayat al-Kursi', 'आयतुल कुर्सी', 'آیت الکرسی', 'Ayatul Kursi'],
  ['No surah matches. Try its number, like 36, or a reference, like 2:255.', 'कोई सूरह नहीं मिली। उसका नंबर, जैसे 36, या हवाला, जैसे 2:255, लिखकर देखें।', 'کوئی سورہ نہیں ملی۔ اس کا نمبر، جیسے 36، یا حوالہ، جیسے 2:255، لکھ کر دیکھیں۔', 'Koi surah nahin mili. Uska number, jaise 36, ya hawala, jaise 2:255, likh kar dekhein.'],
  ['No verse contains those words.', 'किसी आयत में ये अल्फ़ाज़ नहीं मिले।', 'کسی آیت میں یہ الفاظ نہیں ملے۔', 'Kisi aayat mein yeh alfaaz nahin mile.'],
  ['Couldn’t search the Arabic text. Check your internet connection and try again.', 'अरबी मतन में खोज नहीं हो सकी। इंटरनेट देखकर फिर कोशिश करें।', 'عربی متن میں تلاش نہیں ہو سکی۔ انٹرنیٹ دیکھ کر دوبارہ کوشش کریں۔', 'Arabi matan mein talaash nahin ho saki. Internet dekh kar dobara koshish karein.'],
  ['Couldn’t load the list of surahs. Check your internet connection and try again.', 'सूरतों की फ़ेहरिस्त लोड नहीं हुई। इंटरनेट देखकर फिर कोशिश करें।', 'سورتوں کی فہرست لوڈ نہیں ہوئی۔ انٹرنیٹ دیکھ کر دوبارہ کوشش کریں۔', 'Surton ki fehrist load nahin hui. Internet dekh kar dobara koshish karein.'],
  ['Couldn’t load the hadith books. Check your internet connection and try again.', 'हदीस की किताबें लोड नहीं हुईं। इंटरनेट देखकर फिर कोशिश करें।', 'حدیث کی کتابیں لوڈ نہیں ہوئیں۔ انٹرنیٹ دیکھ کر دوبارہ کوشش کریں۔', 'Hadith ki kitaabein load nahin huin. Internet dekh kar dobara koshish karein.'],
  ['Try again', 'फिर कोशिश करें', 'دوبارہ کوشش کریں', 'Dobara koshish karein'],
  ['Duas & comfort', 'दुआएँ और सुकून', 'دعائیں اور سکون', 'Duaein aur sukoon'],
  ['Qur’an, duas and bayans for how you feel, where you are in life, and every moment of the day.', 'आपके हाल, ज़िंदगी के मोड़ और दिन के हर पल के लिए क़ुरआन, दुआएँ और बयान।', 'آپ کے حال، زندگی کے موڑ اور دن کے ہر لمحے کے لیے قرآن، دعائیں اور بیانات۔', 'Aap ke haal, zindagi ke mod aur din ke har lamhe ke liye Quran, duaein aur bayanaat.'],
  ['Search: sad, exams, travel, sleep…', 'खोजें: उदास, इम्तिहान, सफ़र, नींद…', 'تلاش: اداس، امتحان، سفر، نیند…', 'Talaash: udaas, imtehaan, safar, neend…'],
  ['Tasbih counter', 'तस्बीह काउंटर', 'تسبیح کاؤنٹر', 'Tasbeeh counter'],
  ['SubhanAllah, Alhamdulillah, Allahu Akbar and more, with a gentle buzz on each count', 'सुब्हानअल्लाह, अलहम्दुलिल्लाह, अल्लाहु अकबर और भी, हर गिनती पर हल्की थरथराहट के साथ', 'سبحان اللہ، الحمدللہ، اللہ اکبر اور مزید، ہر گنتی پر ہلکی تھرتھراہٹ کے ساتھ', 'SubhanAllah, Alhamdulillah, Allahu Akbar aur mazeed, har ginti par halki tharthrahat ke saath'],
  ['How do you feel?', 'आप कैसा महसूस करते हैं?', 'آپ کیسا محسوس کرتے ہیں؟', 'Aap kaisa mehsoos karte hain?'],
  ['Life moments', 'ज़िंदगी के मौक़े', 'زندگی کے مواقع', 'Zindagi ke mauqe'],
  ['Duas by topic', 'मौज़ू के हिसाब से दुआएँ', 'موضوع کے لحاظ سے دعائیں', 'Mauzoo ke hisaab se duaein'],

  ['Understand every word of the khutbah', 'ख़ुत्बे का हर लफ़्ज़ समझें', 'خطبے کا ہر لفظ سمجھیں', 'Khutbe ka har lafz samjhein'],
  ['A gentle alert for each salah, a nudge before Jumu‘ah, and Surah Al-Kahf on Friday morning. Choose what you want.', 'हर नमाज़ के लिए हल्की सी याद, जुमे से पहले एक इशारा, और जुमे की सुबह सूरह अल-कहफ़। जो चाहें चुनें।', 'ہر نماز کے لیے ہلکی سی یاد دہانی، جمعے سے پہلے ایک اشارہ، اور جمعے کی صبح سورۃ الکہف۔ جو چاہیں چنیں۔', 'Har namaz ke liye halki si yaad-dihani, jumme se pehle ek ishara, aur jumme ki subah Surah Al-Kahf. Jo chahein chunein.'],
  ['45 minutes before your masjid’s jama‘at at {time}', 'आपकी मस्जिद की जमात ({time}) से 45 मिनट पहले', 'آپ کی مسجد کی جماعت ({time}) سے 45 منٹ پہلے', 'Aap ki masjid ki jamaat ({time}) se 45 minute pehle'],
  ['Choose your city first so we know your prayer times.', 'पहले अपना शहर चुनें ताकि हमें आपके नमाज़ के औक़ात पता हों।', 'پہلے اپنا شہر چنیں تاکہ ہمیں آپ کے نماز کے اوقات معلوم ہوں۔', 'Pehle apna shehar chunein taake hamein aap ke namaz ke auqaat maloom hon.'],
  ['In a browser, reminders only arrive while this page is open. The Android and iPhone app sends them even when closed.', 'ब्राउज़र में याद सिर्फ़ तब आती है जब यह पेज खुला हो। Android और iPhone ऐप बंद होने पर भी भेजता है।', 'براؤزر میں یاد دہانی صرف تب آتی ہے جب یہ صفحہ کھلا ہو۔ Android اور iPhone ایپ بند ہونے پر بھی بھیجتی ہے۔', 'Browser mein yaad-dihani sirf tab aati hai jab yeh page khula ho. Android aur iPhone app band hone par bhi bhejti hai.'],
  ['Reminders are set on this phone and arrive even when the app is closed. Open the app once a week to keep them going.', 'याद दिलाना इसी फ़ोन पर सेट है और ऐप बंद होने पर भी आता है। इसे चालू रखने के लिए हफ़्ते में एक बार ऐप खोलें।', 'یاد دہانی اسی فون پر سیٹ ہے اور ایپ بند ہونے پر بھی آتی ہے۔ اسے جاری رکھنے کے لیے ہفتے میں ایک بار ایپ کھولیں۔', 'Yaad-dihani isi phone par set hai aur app band hone par bhi aati hai. Ise jaari rakhne ke liye hafte mein ek baar app kholein.'],
  ['min', 'मिनट', 'منٹ', 'minute'],
  ['h', 'घंटे', 'گھنٹے', 'ghante'],

  ['See a sample khutbah →', 'नमूना ख़ुत्बा देखें →', 'نمونہ خطبہ دیکھیں ←', 'Namoona khutbah dekhein →'],
  ['PAUSED', 'रुका हुआ', 'رکا ہوا', 'RUKA HUA'],
  ['SAMPLE', 'नमूना', 'نمونہ', 'NAMOONA'],
  ['Sample playing…', 'नमूना चल रहा है…', 'نمونہ چل رہا ہے…', 'Namoona chal raha hai…'],
  ['Imam is speaking…', 'इमाम साहब बोल रहे हैं…', 'امام صاحب بول رہے ہیں…', 'Imam sahab bol rahe hain…'],
  ['Playing sample', 'नमूना चल रहा है', 'نمونہ چل رہا ہے', 'Namoona chal raha hai'],
  ['The sample has just finished', 'नमूना अभी ख़त्म हुआ है', 'نمونہ ابھی ختم ہوا ہے', 'Namoona abhi khatam hua hai'],
  ['It starts again here in a few seconds.', 'कुछ सेकंड में यहीं फिर से शुरू होगा।', 'چند سیکنڈ میں یہیں دوبارہ شروع ہوگا۔', 'Chand second mein yahin dobara shuru hoga.'],
  ['This khutbah has ended', 'यह ख़ुत्बा ख़त्म हो गया है', 'یہ خطبہ ختم ہو گیا ہے', 'Yeh khutbah khatam ho gaya hai'],
  ['The next one will show here when it starts.', 'अगला ख़ुत्बा शुरू होते ही यहाँ दिखेगा।', 'اگلا خطبہ شروع ہوتے ہی یہاں دکھائی دے گا۔', 'Agla khutbah shuru hote hi yahan dikhega.'],
  ['This is a recorded sample khutbah. It plays the same words every time and does not use your microphone. To follow a real khutbah, join your masjid’s code or use Listen with my phone.', 'यह रिकॉर्ड किया हुआ नमूना ख़ुत्बा है। यह हर बार वही अल्फ़ाज़ चलाता है और आपका माइक्रोफ़ोन इस्तेमाल नहीं करता। असली ख़ुत्बे के लिए अपनी मस्जिद का कोड डालें या "मेरे फ़ोन से सुनें" इस्तेमाल करें।', 'یہ ریکارڈ شدہ نمونہ خطبہ ہے۔ یہ ہر بار وہی الفاظ چلاتا ہے اور آپ کا مائیکروفون استعمال نہیں کرتا۔ اصل خطبے کے لیے اپنی مسجد کا کوڈ ڈالیں یا "میرے فون سے سنیں" استعمال کریں۔', 'Yeh record kiya hua namoona khutbah hai. Yeh har baar wohi alfaaz chalata hai aur aap ka microphone istemal nahin karta. Asal khutbe ke liye apni masjid ka code daalein ya "Mere phone se sunein" istemal karein.'],

  ['Voice', 'आवाज़', 'آواز', 'Aawaz'],
  ['Automatic', 'अपने आप', 'خودکار', 'Khud-kaar'],
  ['No Urdu or Hindi voice is installed, so Roman Urdu is read by an English voice. Add an Urdu voice in your phone’s text-to-speech settings for a natural accent.', 'कोई उर्दू या हिन्दी आवाज़ इंस्टॉल नहीं है, इसलिए रोमन उर्दू अंग्रेज़ी आवाज़ में पढ़ी जाती है। सही लहजे के लिए फ़ोन की टेक्स्ट-टू-स्पीच सेटिंग्स में उर्दू आवाज़ जोड़ें।', 'کوئی اردو یا ہندی آواز انسٹال نہیں ہے، اس لیے رومن اردو انگریزی آواز میں پڑھی جاتی ہے۔ صحیح لہجے کے لیے فون کی ٹیکسٹ ٹو اسپیچ ترتیبات میں اردو آواز شامل کریں۔', 'Koi Urdu ya Hindi aawaz install nahin hai, is liye Roman Urdu English aawaz mein padhi jaati hai. Sahi lehje ke liye phone ki text-to-speech settings mein Urdu aawaz shamil karein.'],
  ['Roman Urdu is read from the {lang} translation by a {lang} voice, so it sounds natural.', 'रोमन उर्दू को {lang} तर्जुमे से {lang} आवाज़ में पढ़ा जाता है, ताकि सही लगे।', 'رومن اردو کو {lang} ترجمے سے {lang} آواز میں پڑھا جاتا ہے، تاکہ فطری لگے۔', 'Roman Urdu ko {lang} tarjume se {lang} aawaz mein padha jaata hai, taake qudrati lage.'],
  ['No voice for this language is installed on this device. Add one in your phone’s text-to-speech settings.', 'इस भाषा की कोई आवाज़ इस डिवाइस पर नहीं है। फ़ोन की टेक्स्ट-टू-स्पीच सेटिंग्स में जोड़ें।', 'اس زبان کی کوئی آواز اس ڈیوائس پر نہیں ہے۔ فون کی ٹیکسٹ ٹو اسپیچ ترتیبات میں شامل کریں۔', 'Is zaban ki koi aawaz is device par nahin hai. Phone ki text-to-speech settings mein shamil karein.'],

  ['Word by word', 'लफ़्ज़ ब लफ़्ज़', 'لفظ بہ لفظ', 'Lafz ba lafz'],
  ['Tafseer', 'तफ़सीर', 'تفسیر', 'Tafseer'],
  ['Words & tafseer', 'अल्फ़ाज़ और तफ़सीर', 'الفاظ اور تفسیر', 'Alfaaz aur tafseer'],
  ['Read full tafseer', 'पूरी तफ़सीर पढ़ें', 'مکمل تفسیر پڑھیں', 'Mukammal tafseer padhein'],
  ['Show less', 'कम दिखाएँ', 'کم دکھائیں', 'Kam dikhayein'],
  ['Word meanings in English, from quran.com. Read right to left.', 'अल्फ़ाज़ के मआनी अंग्रेज़ी में, quran.com से। दाएँ से बाएँ पढ़ें।', 'الفاظ کے معانی انگریزی میں، quran.com سے۔ دائیں سے بائیں پڑھیں۔', 'Alfaaz ke maani English mein, quran.com se. Daayein se baayein padhein.'],
  ['Word by word isn’t available offline yet.', 'लफ़्ज़ ब लफ़्ज़ अभी ऑफ़लाइन उपलब्ध नहीं।', 'لفظ بہ لفظ ابھی آف لائن دستیاب نہیں۔', 'Lafz ba lafz abhi offline dastiyab nahin.'],
  ['Tafseer couldn’t load. Check your internet connection.', 'तफ़सीर लोड नहीं हुई। इंटरनेट देखें।', 'تفسیر لوڈ نہیں ہوئی۔ انٹرنیٹ چیک کریں۔', 'Tafseer load nahin hui. Internet check karein.'],

  // Listening controls
  ['Paused', 'रुका हुआ', 'رکا ہوا', 'Ruka hua'],
  ['Recording', 'सुन रहे हैं', 'سن رہے ہیں', 'Sun rahe hain'],
  ['Ready', 'तैयार', 'تیار', 'Tayyar'],
  ['Stop & save', 'रोकें और सेव करें', 'روکیں اور محفوظ کریں', 'Rokein aur save karein'],

  // Not found (unknown links and slugs) and Duas search
  ['Page not found', 'पेज नहीं मिला', 'صفحہ نہیں ملا', 'Safha nahin mila'],
  ['This page doesn’t exist', 'यह पेज मौजूद नहीं है', 'یہ صفحہ موجود نہیں ہے', 'Yeh safha maujood nahin hai'],
  ['The link may be old or mistyped. Everything else in the app is still here.', 'लिंक पुराना या ग़लत लिखा हो सकता है। ऐप में बाक़ी सब कुछ यहीं है।', 'لنک پرانا یا غلط لکھا ہو سکتا ہے۔ ایپ میں باقی سب کچھ یہیں ہے۔', 'Link purana ya ghalat likha ho sakta hai. App mein baaqi sab kuch yahin hai.'],
  ['Go to Home', 'होम पर जाएँ', 'ہوم پر جائیں', 'Home par jayein'],
  ['Go back', 'वापस जाएँ', 'واپس جائیں', 'Wapas jayein'],
  ['This category doesn’t exist', 'यह हिस्सा मौजूद नहीं है', 'یہ حصہ موجود نہیں ہے', 'Yeh hissa maujood nahin hai'],
  ['This topic doesn’t exist', 'यह मौज़ू मौजूद नहीं है', 'یہ موضوع موجود نہیں ہے', 'Yeh mauzoo maujood nahin hai'],
  ['This day isn’t in the calendar', 'यह दिन कैलेंडर में नहीं है', 'یہ دن کیلنڈر میں نہیں ہے', 'Yeh din calendar mein nahin hai'],
  ['See all duas', 'सब दुआएँ देखें', 'سب دعائیں دیکھیں', 'Sab duaein dekhein'],
  ['Open the calendar', 'कैलेंडर खोलें', 'کیلنڈر کھولیں', 'Calendar kholein'],
  ['Nothing matches “{q}”.', '“{q}” से कुछ नहीं मिला।', '“{q}” سے کچھ نہیں ملا۔', '“{q}” se kuch nahin mila.'],
];

const COL: Record<string, number> = { hi: 1, ur: 2, 'ur-Latn': 3 };

/** Languages the app's own words come in, besides English. */
export const UI_LANGUAGES = Object.keys(COL);

const TABLE: Record<string, Map<string, string>> = Object.fromEntries(
  Object.entries(COL).map(([code, col]) => [code, new Map(ROWS.map((r) => [r[0], r[col]]))]),
);

function fill(s: string, vars?: Record<string, string | number>) {
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => isolate(String(vars[k] ?? ''))) : s;
}

export function translateUi(code: string, s: string, vars?: Record<string, string | number>) {
  return fill(TABLE[code]?.get(s) ?? s, vars);
}

/** The interface language in use: the translation language when we have the app's words in it. */
export function uiLanguage(settings: { language: string; appLanguage?: 'auto' | 'en' }) {
  return settings.appLanguage !== 'en' && COL[settings.language] ? settings.language : 'en';
}

const LOCALE: Record<string, string> = { hi: 'hi-IN', ur: 'ur-IN' };

/** Locale for dates in the app language. */
export function useUiLocale() {
  const { settings } = useSettings();
  return LOCALE[uiLanguage(settings)] ?? 'en-GB';
}

/** Keeps a time or number in its own direction inside right-to-left text. */
export const isolate = (s: string) => `\u2066${s}\u2069`;

/** `const T = useT(); T('Prayer times')` gives the words in the person's app language. */
export function useT() {
  const { settings } = useSettings();
  const code = uiLanguage(settings);
  return (s: string, vars?: Record<string, string | number>) => translateUi(code, s, vars);
}
