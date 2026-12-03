export type Lang = 'ar' | 'en';

const T = {
  ar: {
    title: 'اكل كركري حبيبي', tag: 'معركة بطاقات وية أصدقاءك · ٢–٦ لاعبين', name: 'اسمك بالمعركة', namePh: 'اكتب اسمك',
    cpu: 'العب ضد الكمبيوتر', cpuCount: 'كم خصم؟', online: 'وية أصدقاءك (أونلاين)', offlineNote: 'بدون إنترنت', create: 'سوّي غرفة', or: 'أو ادخل غرفة صديقك', code: 'كود الغرفة', join: 'ادخل', how: 'شلون تنلعب؟', settings: 'الإعدادات',
    server: 'عنوان سيرفر خاص (اختياري، اتركه فارغ للعب بدون سيرفر)', save: 'حفظ', close: 'سكّر', room: 'غرفة المعركة', sendCode: 'دز الكود لأصدقاءك', copy: 'نسخ', share: 'مشاركة',
    copied: 'انسخ الكود', warriors: 'المحاربين', waiting: 'ينتظر لاعب…', host: 'صاحب الغرفة', ready: 'جاهز', offline: 'طلع',
    start: 'ابدي المعركة', needTwo: 'تحتاج لاعبين على الأقل', waitHost: 'ننتظر صاحب الغرفة يبدي…', typeMsg: 'اكتب رسالة…', send: 'دز',
    leave: 'اطلع', round: 'الجولة', collapse: 'الانهيار', yourTurn: 'دورك', turnOf: 'دور', pickCard: 'اختار بطاقة، ودوس على الخصم حتى تختاره هدف',
    pickPlus: 'تگدر تضيف بطاقتين هجوم+ على السلاح', play: 'استعمل', throwAt: 'ارمي', at: 'على', on: 'على', buy: 'اشتري بطاقة · 8',
    sell: 'بيع', pass: 'عبّر الدور', playRandom: 'العب بطاقة عشوائية', fogged: 'أنت بالضباب، ما تشوف بطاقاتك', frozen: 'متجمد',
    incoming: 'انتبه! هجوم عليك', hitsYou: 'يضربك بـ', curseYou: 'يلعنك بـ', pickShield: 'اختار درعك (لحد ٢)', ifBlock: 'إذا تصد',
    defendWith: 'دافع', take: 'خذ الضربة', reactions: 'ردود خاصة', reflect: 'اعكس', dodge: 'تفادى', pardon: 'ادفع 10 ذهب وألغيها',
    seal: 'ألغيها بالختم', flame: 'رد بنار', block: 'صد', cancelCurse: 'ألغي اللعنة', noDefense: 'ما عندك شي يصدها',
    sealAsk: 'يلعب بطاقة أسطورية:', useSeal: 'استعمل خاتم النقض', letIt: 'خليها تمشي', winner: 'انت المنتصر', winnerOf: 'المنتصر',
    draw: 'تعادل', again: 'معركة ثانية', back: 'رجوع للغرفة', outIn: 'صعد بالجولة', survived: 'بقى عنده', hp: 'صحة',
    chat: 'الشات', needTarget: 'اختار خصم أول', notEnoughMp: 'ما عندك مانا كافية', guardian: 'الحارس', you: 'انت',
    errors: { no_room: 'الغرفة مو موجودة', started: 'المعركة بدت', full: 'الغرفة مليانة', not_host: 'بس صاحب الغرفة يگدر يبدي',
      need_two: 'تحتاج لاعبين على الأقل', not_your_turn: 'مو دورك', no_mp: 'ما عندك مانا كافية', muted: 'أنت مسكّت، ما تگدر تسحر',
      need_target: 'اختار خصم أول', cannot_buy: 'ما تگدر تشتري هسه', cannot_sell: 'بعت مرة بهالدور', bad_plus: 'هاي ما تنضاف على هالسلاح',
      reaction_only: 'هاي بطاقة رد، تستعملها من يهجمون عليك', defense_only: 'هاي بطاقة دفاع، تستعملها من يهجمون عليك',
      needs_weapon: 'هجوم+ تنضاف على سلاح', cannot: 'ما تگدر', bad_target: 'هدف غلط', disconnected: 'انقطع الاتصال، دنحاول نرجع…', server_down: 'ما گدرت أوصل للسيرفر. العب ضد الكمبيوتر، أو شغّل السيرفر وحط عنوانه من ⚙' } as Record<string, string>,
    st: { poison: 'مسموم', burn: 'محروق', fog: 'ضباب', freeze: 'متجمد', wither: 'ضعيف', mute: 'مسكّت', leech: 'علقة', doom: 'الأجل' } as Record<string, string>,
    type: { attack: 'هجوم', attackPlus: 'هجوم+', defense: 'دفاع', magic: 'سحر', curse: 'لعنة', gold: 'ذهب', special: 'خاصة', guardian: 'حارس', legendary: 'أسطورية' } as Record<string, string>,
  },
  en: {
    title: 'Akul Karkari Habibi', tag: 'A card battle with your friends · 2–6 players', name: 'Your battle name', namePh: 'Type your name',
    cpu: 'Play vs CPU', cpuCount: 'How many opponents?', online: 'With friends (online)', offlineNote: 'No internet needed', create: 'Create a room', or: "or join a friend's room", code: 'Room code', join: 'Join', how: 'How to play?', settings: 'Settings',
    server: 'Dedicated server address (optional — leave empty to play without a server)', save: 'Save', close: 'Close', room: 'Battle room', sendCode: 'Send the code to your friends', copy: 'Copy', share: 'Share',
    copied: 'Code copied', warriors: 'Warriors', waiting: 'Waiting for a player…', host: 'Host', ready: 'Ready', offline: 'Left',
    start: 'Start the battle', needTwo: 'You need at least 2 players', waitHost: 'Waiting for the host to start…', typeMsg: 'Type a message…', send: 'Send',
    leave: 'Leave', round: 'Round', collapse: 'Collapse', yourTurn: 'Your turn', turnOf: "Turn:", pickCard: 'Pick a card, then tap an opponent to target them',
    pickPlus: 'You can add up to two Attack+ cards to the weapon', play: 'Use', throwAt: 'Throw', at: 'at', on: 'on', buy: 'Buy a card · 8',
    sell: 'Sell', pass: 'Pass', playRandom: 'Play a random card', fogged: "You're in the fog and can't see your hand", frozen: 'Frozen',
    incoming: 'Incoming attack!', hitsYou: 'strikes you with', curseYou: 'curses you with', pickShield: 'Pick your shields (up to 2)', ifBlock: 'If you block',
    defendWith: 'Block', take: 'Take the hit', reactions: 'Special reactions', reflect: 'Reflect', dodge: 'Dodge', pardon: 'Pay 10 gold to cancel',
    seal: 'Cancel with the Seal', flame: 'Answer with fire', block: 'Block', cancelCurse: 'Cancel the curse', noDefense: 'Nothing in your hand can block this',
    sealAsk: 'is playing a legendary card:', useSeal: 'Use the Unmaking Seal', letIt: 'Let it happen', winner: 'Victory is yours', winnerOf: 'Winner',
    draw: 'Draw', again: 'Rematch', back: 'Back to room', outIn: 'Out in round', survived: 'Survived with', hp: 'HP',
    chat: 'Chat', needTarget: 'Pick an opponent first', notEnoughMp: 'Not enough mana', guardian: 'Guardian', you: 'You',
    errors: { no_room: "That room doesn't exist", started: 'The battle already started', full: 'The room is full', not_host: 'Only the host can start',
      need_two: 'You need at least 2 players', not_your_turn: "It's not your turn", no_mp: 'Not enough mana', muted: "You're silenced and can't cast magic",
      need_target: 'Pick an opponent first', cannot_buy: "You can't buy right now", cannot_sell: 'You already sold this turn', bad_plus: "That can't go on this weapon",
      reaction_only: 'This is a reaction card — use it when attacked', defense_only: 'This is a defense card — use it when attacked',
      needs_weapon: 'Attack+ goes on a weapon', cannot: "You can't do that", bad_target: 'Invalid target', disconnected: 'Connection lost, reconnecting…', server_down: "Couldn't reach the server. Play vs CPU, or deploy the server and set its address in ⚙" } as Record<string, string>,
    st: { poison: 'Poisoned', burn: 'Burning', fog: 'Fog', freeze: 'Frozen', wither: 'Weakened', mute: 'Silenced', leech: 'Leech', doom: 'Doom' } as Record<string, string>,
    type: { attack: 'ATTACK', attackPlus: 'ATTACK+', defense: 'DEFENSE', magic: 'MAGIC', curse: 'CURSE', gold: 'GOLD', special: 'SPECIAL', guardian: 'GUARDIAN', legendary: 'LEGENDARY' } as Record<string, string>,
  },
};

export type Dict = typeof T.ar;
export const dict = (l: Lang): Dict => T[l] as Dict;

export function applyLang(l: Lang) {
  document.documentElement.lang = l;
  document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
  try { localStorage.setItem('kk_lang', l); } catch { /* ignore */ }
}

export function savedLang(): Lang {
  try { return (localStorage.getItem('kk_lang') as Lang) || 'ar'; } catch { return 'ar'; }
}
