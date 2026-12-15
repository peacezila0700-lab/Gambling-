import React from 'react';

export type LobbyGameId =
  | 'crazywheel'
  | 'icefishing'
  | 'coinflip'
  | 'moneydrop'
  | 'chickenroad'
  | 'balloon'
  | 'mines'
  | 'plinko'
  | 'penalty'
  | 'crash'
  | 'slots'
  | 'baccarat'
  | 'roulette'
  | 'sicbo'
  | 'poker'
  | 'blackjack'
  | 'pokdeng'
  | 'dragontiger'
  | 'thaihilo'
  | 'sportsbook'
  | 'limbo'
  | 'dice'
  | 'keno'
  | 'scratch'
  | 'tower'
  | 'hilo'
  | 'wheelvip';

export type GameCategory = 'thai_vip' | 'shows' | 'arcade' | 'tables';

export interface LobbyGameDef {
  id: LobbyGameId;
  category: GameCategory;
  titleTh: string;
  providerBadge: string;
  highlightTh: string;
  emoji: string;
}

export const LOBBY_GAMES: readonly LobbyGameDef[] = [
  // 0. Thai VIP & Sportsbook & Instant Originals (NEW!)
  {
    id: 'pokdeng',
    category: 'thai_vip',
    titleTh: 'ป๊อกเด้งไทย VIP (Pok Deng)',
    providerBadge: 'Royal Thai VIP',
    highlightTh: 'ป๊อก 8/9 · สองเด้ง x2 · สามเด้ง/เรียง/เซียน x3 · ตอง x5 พร้อม ALL-IN',
    emoji: '🃏',
  },
  {
    id: 'dragontiger',
    category: 'thai_vip',
    titleTh: 'เสือมังกรสายฟ้า (Dragon Tiger)',
    providerBadge: 'Evolution Asia',
    highlightTh: 'เปิดไพ่ใบเดียววัดใจ! เสมอจ่าย 8:1 · เสมอดอกเดียวกันจ่าย 50:1',
    emoji: '🐉',
  },
  {
    id: 'thaihilo',
    category: 'thai_vip',
    titleTh: 'ไฮโลไทยเขย่าฝา (Thai Hi-Lo)',
    providerBadge: 'Royal Thai VIP',
    highlightTh: 'วางชิปหลายช่องพร้อมกัน สูง/ต่ำ · เต็ง 1–6 · 11 ไฮโล (7:1) · ตอง 30:1',
    emoji: '🎲',
  },
  {
    id: 'sportsbook',
    category: 'thai_vip',
    titleTh: 'พนันบอลสด & สเต็ป (Sportsbook)',
    providerBadge: 'SBO / Pinnacle Live',
    highlightTh: 'พรีเมียร์ลีก · UCL · ไทยลีก แทงเดี่ยวหรือจัดบอลสเต็ปคูณราคาน้ำสะสม!',
    emoji: '⚽',
  },
  {
    id: 'limbo',
    category: 'arcade',
    titleTh: 'ลิมโบ้ (Limbo 1,000,000x)',
    providerBadge: 'Stake Originals',
    highlightTh: 'ตั้งเป้าหมายตัวคูณเองได้ถึง 1,000,000x (RTP 99%) กดไวรู้ผลทันที',
    emoji: '⚡',
  },
  {
    id: 'dice',
    category: 'arcade',
    titleTh: 'ทอยเต๋าปรับโอกาส (Custom Dice)',
    providerBadge: 'Stake Originals',
    highlightTh: 'ลากสไลเดอร์ปรับโอกาสชนะ 2%–95% คำนวณตัวคูณเรียลไทม์ (RTP 99%)',
    emoji: '🎯',
  },
  {
    id: 'keno',
    category: 'arcade',
    titleTh: 'คีโน 80 เลข (Keno 10,000x)',
    providerBadge: 'Spribe Originals',
    highlightTh: 'เลือก 1–10 เลข จับลูกบอล 20 ลูก ลุ้นแจ็คพอตแตกสูงสุด 10,000 เท่า',
    emoji: '🎱',
  },
  {
    id: 'scratch',
    category: 'arcade',
    titleTh: 'บัตรขูดรางวัลใหญ่ (Scratch 50x)',
    providerBadge: 'Royal Lottery',
    highlightTh: 'ขูดฟอยล์ทองลุ้นสัญลักษณ์เหมือนกัน 3 ช่อง รับทันทีสูงสุด 50x',
    emoji: '🎫',
  },
  {
    id: 'tower',
    category: 'arcade',
    titleTh: 'หอคอยมหาสมบัติ (Tower Legend)',
    providerBadge: 'VIP Originals',
    highlightTh: 'ปีนหอคอย 8 ชั้น เลือก 3 ระดับความเสี่ยง ตัวคูณสูงสุด 3,200x ถอนได้ทุกชั้น',
    emoji: '🏰',
  },
  {
    id: 'hilo',
    category: 'arcade',
    titleTh: 'ไพ่สูง-ต่ำสตรีค (Hi-Lo Streak)',
    providerBadge: 'Stake Originals',
    highlightTh: 'ทายไพ่ใบถัดไปสูงกว่าหรือต่ำกว่า สะสมตัวคูณทบต้นต่อเนื่องไม่มีลิมิต',
    emoji: '🃏',
  },
  {
    id: 'wheelvip',
    category: 'shows',
    titleTh: 'วงล้อเศรษฐี VIP (Wheel 50x)',
    providerBadge: 'Bangkok VIP Studio',
    highlightTh: 'วงล้อหรู 16 ช่อง โหมด Classic 15x และ High Roller ลุ้น 50x ทันที',
    emoji: '🎡',
  },

  // 1. Live Game Shows
  {
    id: 'icefishing',
    category: 'shows',
    titleTh: 'หมุนวงล้อดึงปลา (Ice Fishing)',
    providerBadge: 'Evolution Live',
    highlightTh: 'วงล้อ 53 ช่อง + 3 บ่อตกปลาน้ำแข็งสูงสุด 500x+',
    emoji: '🎣',
  },
  {
    id: 'coinflip',
    category: 'shows',
    titleTh: 'สล็อตทอยเหรียญ (Crazy Coin Flip)',
    providerBadge: 'Evolution Live',
    highlightTh: '3 เฟส: สล็อตคัดเลือก + Top-Up + เหรียญแดงน้ำเงินสด',
    emoji: '🪙',
  },
  {
    id: 'moneydrop',
    category: 'shows',
    titleTh: 'แบ่งเงิน 4 ประตู (The Money Drop)',
    providerBadge: 'Playtech Live',
    highlightTh: 'วงล้อ 54 ช่อง + วางเงินประตู A–D (สูงสุด 1,000x) + Card Clash',
    emoji: '🚪',
  },
  {
    id: 'crazywheel',
    category: 'shows',
    titleTh: 'วงล้อมหาสนุก & เซียนเศรษฐี',
    providerBadge: 'Evolution Live',
    highlightTh: 'Top Slot 50x + 4 โบนัส (เหรียญ / ล่าขุมทรัพย์ / ปาจิงโกะ / เศรษฐี)',
    emoji: '🎡',
  },

  // 2. Arcade & Crash Mini-Games
  {
    id: 'chickenroad',
    category: 'arcade',
    titleTh: 'ไก่เดินข้ามถนน (Chicken Road)',
    providerBadge: 'InOut Games',
    highlightTh: '4 ระดับความยาก (Easy–Hardcore) กดข้ามเลนรับตัวคูณถึงไข่ทองคำ',
    emoji: '🐔',
  },
  {
    id: 'balloon',
    category: 'arcade',
    titleTh: 'เป่าลูกโป่ง (BalloonX)',
    providerBadge: 'SmartSoft Gaming',
    highlightTh: 'เป่าลูกโป่งเพิ่มตัวคูณแบบเรียลไทม์ กดเก็บเงินก่อนแตก',
    emoji: '🎈',
  },
  {
    id: 'mines',
    category: 'arcade',
    titleTh: 'กู้ระเบิด (Mines 5×5)',
    providerBadge: 'Spribe / Turbo',
    highlightTh: 'ปรับจำนวนระเบิด 1–24 ลูก เปิดเพชรสะสมตัวคูณถอนได้ทุกตา',
    emoji: '💣',
  },
  {
    id: 'plinko',
    category: 'arcade',
    titleTh: 'พลิงโกะ (Plinko 1,000x)',
    providerBadge: 'Spribe / SmartSoft',
    highlightTh: 'ปรับ 8 / 12 / 16 แถว ความเสี่ยง Low–High ช่องริมสูงสุด 1,000x',
    emoji: '🔻',
  },
  {
    id: 'penalty',
    category: 'arcade',
    titleTh: 'ยิงจุดโทษ (Penalty Shoot-out)',
    providerBadge: 'Evoplay Arcade',
    highlightTh: 'ดวลจุดโทษ 5 มุมประตู ยิงเข้าต่อเนื่องตัวคูณพุ่ง 30.72x',
    emoji: '⚽',
  },
  {
    id: 'crash',
    category: 'arcade',
    titleTh: 'จรวดแครช (Spaceman)',
    providerBadge: 'Pragmatic Crash',
    highlightTh: 'กราฟทะยานฟ้า ถอนครึ่ง 50% / ถอนทั้งหมด 100% + ถอนอัตโนมัติ',
    emoji: '🚀',
  },

  // 3. Slots & Classic Live Tables
  {
    id: 'slots',
    category: 'tables',
    titleTh: 'สล็อต 8 ตู้ดัง (PG / Pragmatic / Cyber)',
    providerBadge: '8 Cabinets · RTP จริง',
    highlightTh: 'Olympus 1000 · Mahjong BKK · Lucky Neko · Cyber 777 Hold · Bonanza Siam · VS',
    emoji: '🎰',
  },
  {
    id: 'baccarat',
    category: 'tables',
    titleTh: 'บาคาร่าสายฟ้า (Lightning)',
    providerBadge: 'Evolution Live',
    highlightTh: 'ไพ่สายฟ้าคูณซ้อน + เค้าไพ่มาเก๊า 4 ตาราง + แง้มไพ่ Squeeze + Super 6',
    emoji: '🃏',
  },
  {
    id: 'roulette',
    category: 'tables',
    titleTh: 'รูเล็ตสายฟ้า (Lightning 500x)',
    providerBadge: 'Evolution Live',
    highlightTh: 'เลขสายฟ้า 50x–500x + สนามแข่ง Racetrack (Voisins/Tiers)',
    emoji: '🎡',
  },
  {
    id: 'sicbo',
    category: 'tables',
    titleTh: 'ไฮโลสายฟ้า (Super Sic Bo)',
    providerBadge: 'Evolution / Pragmatic',
    highlightTh: 'ทอย 3 ลูกเต๋า ตัวคูณสายฟ้าตองสูงสุด 1,000x',
    emoji: '🎲',
  },
  {
    id: 'poker',
    category: 'tables',
    titleTh: 'เท็กซัส โป๊กเกอร์ (Hold\'em)',
    providerBadge: 'GGPoker / PokerStars',
    highlightTh: 'ปุ่ม Dealer หมุนเวียน · Blinds · Pot Odds % · สไลเดอร์ Raise',
    emoji: '♠️',
  },
  {
    id: 'blackjack',
    category: 'tables',
    titleTh: 'แบล็คแจ็ค 21 (Perfect Pairs)',
    providerBadge: 'Evolution Blackjack',
    highlightTh: '8 สำรับ · Side Bet Perfect Pairs (25:1) · 21+3 (100:1) · ประกัน',
    emoji: '🂡',
  },
] as const;

const CATEGORY_TITLES: Record<GameCategory, string> = {
  thai_vip: '🔥 โต๊ะไทย VIP & แทงบอลสด (ป๊อกเด้ง · เสือมังกร · ไฮโลไทย · สเต็ปบอล)',
  shows: '🎥 เกมโชว์สดจากสตูดิโอ (Evolution · Playtech)',
  arcade: '🎮 มินิเกมอาร์เคด & Originals (Limbo · Dice · Keno · Scratch · Mines · Crash)',
  tables: '👑 สล็อต 8 ตู้ดัง & โต๊ะคาสิโนสายฟ้า',
};

interface SalonLobbyProps {
  onSelectGame: (id: LobbyGameId) => void;
}

export const SalonLobby: React.FC<SalonLobbyProps> = ({ onSelectGame }) => {
  const categories: GameCategory[] = ['thai_vip', 'shows', 'arcade', 'tables'];

  return (
    <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 py-4 flex flex-col gap-5">
      {categories.map((cat) => {
        const list = LOBBY_GAMES.filter((g) => g.category === cat);
        return (
          <section key={cat} className="flex flex-col gap-2.5">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#E6C767] tracking-wide border-b border-[#D4AF37]/20 pb-1.5">
              {CATEGORY_TITLES[cat]}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {list.map((game) => (
                <button
                  key={game.id}
                  type="button"
                  data-lobby-game={game.id}
                  onClick={() => onSelectGame(game.id)}
                  className="text-left rounded-xl border border-[#D4AF37]/30 bg-[#0D151D]/90 hover:bg-[#13222E] hover:border-[#D4AF37] p-3.5 flex flex-col justify-between gap-2 transition-all cursor-pointer group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl leading-none" aria-hidden="true">
                        {game.emoji}
                      </span>
                      <span className="font-semibold text-sm text-[#FAF5E8] group-hover:text-[#FDE68A] leading-snug">
                        {game.titleTh}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#C8BEAA] leading-relaxed">
                    {game.highlightTh}
                  </p>
                  <div className="flex items-center justify-between pt-1 border-t border-white/5">
                    <span className="text-[10px] font-semibold text-[#93C5FD]">
                      {game.providerBadge}
                    </span>
                    <span className="text-[11px] font-bold text-[#D4AF37]">เข้าเล่น →</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
};
