import { appendOhlcCandle } from './marketEngine';
import type {
  CompanyProductRecord,
  FootballClubState,
  FootballFacilitiesState,
  FootballFormation,
  FootballLeagueRow,
  FootballMatchLogEntry,
  FootballPlayer,
  FootballPosition,
  FootballStaffState,
  FootballTacticStyle,
  StockAsset,
} from './types';

export interface SponsorDealOption {
  id: string;
  nameTh: string;
  kind: 'shirt' | 'naming';
  annualUsd: number;
  minRating: number;
}

export const FORMATION_META: Record<FootballFormation, { label: string; attackBonus: number; defenseBonus: number; noteTh: string }> = {
  '4-3-3': { label: '4-3-3', attackBonus: 0.08, defenseBonus: -0.02, noteTh: 'ปีกบุกริมเส้น ยิงประตูสูง เหมาะกับทีมตัวรุกจัด' },
  '4-2-3-1': { label: '4-2-3-1', attackBonus: 0.04, defenseBonus: 0.04, noteTh: 'สมดุลที่สุด คุมแดนกลางแน่น เกมรุกหลากหลาย' },
  '3-5-2': { label: '3-5-2', attackBonus: 0.06, defenseBonus: 0.01, noteTh: 'วิงแบ็กขึ้นลงเต็มพื้นที่ ครองบอลกลางสนาม' },
  '4-4-2': { label: '4-4-2', attackBonus: 0.02, defenseBonus: 0.06, noteTh: 'รัดกุมเล่นง่าย 2 กองหน้าประสานงานสวนกลับ' },
};

export const TACTIC_META: Record<FootballTacticStyle, { labelTh: string; ratingDelta: number; injuryRisk: number; staminaDrain: number; noteTh: string }> = {
  gegenpress: { labelTh: 'เพรสซิ่งหนัก (Gegenpress)', ratingDelta: 2.2, injuryRisk: 0.16, staminaDrain: 11, noteTh: 'โอกาสชนะสูงสุด แต่เหนื่อยและเสี่ยงบาดเจ็บมากขึ้น' },
  tiki_taka: { labelTh: 'ต่อบอลครองเกม (Tiki-Taka)', ratingDelta: 1.5, injuryRisk: 0.08, staminaDrain: 7, noteTh: 'คุมบอลเหนียวแน่น ยิงสวย แฟนบอลชอบมาก' },
  counter: { labelTh: 'สวนกลับเร็ว (Counter-Attack)', ratingDelta: 1.1, injuryRisk: 0.09, staminaDrain: 6, noteTh: 'เหมาะเจอกับทีมใหญ่กว่า เล่นเร็วฉาบฉวย' },
  low_block: { labelTh: 'ตั้งรับลึก (Low Block)', ratingDelta: 0.4, injuryRisk: 0.05, staminaDrain: 4, noteTh: 'เสียประตูน้อย ประหยัดแรงนักเตะช่วงโปรแกรมถี่' },
};

export const SHIRT_SPONSORS: readonly SponsorDealOption[] = [
  { id: 'sp_local_bank', nameTh: 'Siam Digital Bank', kind: 'shirt', annualUsd: 6_500_000, minRating: 60 },
  { id: 'sp_airline', nameTh: 'Emirates / Airways Global', kind: 'shirt', annualUsd: 42_000_000, minRating: 78 },
  { id: 'sp_tech_ai', nameTh: 'Apex AI Cloud Corp', kind: 'shirt', annualUsd: 68_000_000, minRating: 84 },
  { id: 'sp_luxury_watch', nameTh: 'Chronos Geneva Luxury', kind: 'shirt', annualUsd: 95_000_000, minRating: 89 },
];

export const NAMING_RIGHTS_DEALS: readonly SponsorDealOption[] = [
  { id: 'nr_thai_telco', nameTh: 'AIS 5G Arena', kind: 'naming', annualUsd: 4_500_000, minRating: 60 },
  { id: 'nr_spotify', nameTh: 'Streamify Dome', kind: 'naming', annualUsd: 26_000_000, minRating: 78 },
  { id: 'nr_global_fin', nameTh: 'Sovereign Wealth Stadium', kind: 'naming', annualUsd: 52_000_000, minRating: 85 },
  { id: 'nr_hyper_ev', nameTh: 'VoltX Hyper Arena', kind: 'naming', annualUsd: 78_000_000, minRating: 90 },
];

const LEAGUE_RIVALS: Record<string, Array<{ id: string; nameTh: string; rating: number }>> = {
  SIAMFC: [
    { id: 'buriram', nameTh: 'บุรีรัมย์ ยูไนเต็ด', rating: 76 },
    { id: 'bgpathum', nameTh: 'บีจี ปทุม ยูไนเต็ด', rating: 74 },
    { id: 'portfc', nameTh: 'การท่าเรือ เอฟซี', rating: 73 },
    { id: 'muangthong', nameTh: 'เมืองทอง ยูไนเต็ด', rating: 71 },
    { id: 'bangkokutd', nameTh: 'ทรู แบงค็อก ยูไนเต็ด', rating: 75 },
    { id: 'chiangrai', nameTh: 'สิงห์ เชียงราย ยูไนเต็ด', rating: 69 },
    { id: 'chonburi', nameTh: 'ชลบุรี เอฟซี', rating: 68 },
  ],
  LIVERX: [
    { id: 'mancity', nameTh: 'แมนเชสเตอร์ ซิตี้', rating: 90 },
    { id: 'arsenal', nameTh: 'อาร์เซนอล', rating: 88 },
    { id: 'chelsea', nameTh: 'เชลซี', rating: 84 },
    { id: 'manutd', nameTh: 'แมนเชสเตอร์ ยูไนเต็ด', rating: 84 },
    { id: 'spurs', nameTh: 'ท็อตแนม ฮ็อตสเปอร์', rating: 82 },
    { id: 'newcastle', nameTh: 'นิวคาสเซิล ยูไนเต็ด', rating: 83 },
    { id: 'villa', nameTh: 'แอสตัน วิลล่า', rating: 82 },
  ],
  MANUTD: [
    { id: 'mancity', nameTh: 'แมนเชสเตอร์ ซิตี้', rating: 90 },
    { id: 'arsenal', nameTh: 'อาร์เซนอล', rating: 88 },
    { id: 'liverpool', nameTh: 'ลิเวอร์พูล', rating: 87 },
    { id: 'chelsea', nameTh: 'เชลซี', rating: 84 },
    { id: 'spurs', nameTh: 'ท็อตแนม ฮ็อตสเปอร์', rating: 82 },
    { id: 'newcastle', nameTh: 'นิวคาสเซิล ยูไนเต็ด', rating: 83 },
    { id: 'villa', nameTh: 'แอสตัน วิลล่า', rating: 82 },
  ],
  BAYERNX: [
    { id: 'leverkusen', nameTh: 'ไบเออร์ เลเวอร์คูเซ่น', rating: 86 },
    { id: 'dortmund', nameTh: 'โบรุสเซีย ดอร์ทมุนด์', rating: 84 },
    { id: 'leipzig', nameTh: 'แอร์เบ ไลป์ซิก', rating: 83 },
    { id: 'stuttgart', nameTh: 'สตุ๊ตการ์ต', rating: 80 },
    { id: 'frankfurt', nameTh: 'ไอน์ทรัค แฟร้งค์เฟิร์ต', rating: 79 },
    { id: 'wolfsburg', nameTh: 'โวล์ฟสบวร์ก', rating: 77 },
    { id: 'gladbach', nameTh: 'โบรุสเซีย มึนเช่นกลัดบัค', rating: 76 },
  ],
  DEFAULT_LALIGA: [
    { id: 'atletico', nameTh: 'แอตเลติโก มาดริด', rating: 85 },
    { id: 'barca', nameTh: 'บาร์เซโลน่า', rating: 88 },
    { id: 'madrid', nameTh: 'เรอัล มาดริด', rating: 91 },
    { id: 'bilbao', nameTh: 'แอธเลติก บิลเบา', rating: 81 },
    { id: 'sociedad', nameTh: 'เรอัล โซเซียดาด', rating: 80 },
    { id: 'sevilla', nameTh: 'เซบีย่า', rating: 78 },
    { id: 'villarreal', nameTh: 'บียาร์เรอัล', rating: 79 },
  ],
};

const THAI_FIRST_NAMES = ['ธีรศิลป์', 'ชนาธิป', 'ศุภณัฏฐ์', 'สุภโชค', 'สารัช', 'พรรษา', 'พีรดนย์', 'ปฏิวัติ', 'เจริญศักดิ์', 'นิโคลัส', 'ศศลักษณ์', 'เอกนิษฐ์', 'ธีราทร', 'ปฐมพล', 'กรวิทย์', 'อดิศักดิ์', 'วรชิต', 'กัมพล'];
const THAI_LAST_NAMES = ['สยามกุล', 'วัฒนา', 'จันทบุรี', 'สุวรรณ', 'เจริญสุข', 'ก้องเกียรติ', 'ภักดี', 'รุ่งเรือง', 'มั่นคง', 'พิทักษ์'];
const GLOBAL_FIRST_NAMES = ['Marco', 'Lukas', 'Mateo', 'Julian', 'Kylian', 'Rafael', 'Noah', 'Hugo', 'Santi', 'Thiago', 'Viktor', 'Leo', 'Kai', 'Sandro', 'Enzo', 'Florian', 'Bukayo', 'Declan'];
const GLOBAL_LAST_NAMES = ['Silva', 'Moreno', 'Keller', 'Vance', 'Costa', 'Rossi', 'Bauer', 'Mendes', 'Alvarez', 'Lindqvist', 'Becker', 'Fernandes', 'Santos', 'Diallo', 'Belling', 'Yamal'];
const NATIONALITIES_GLOBAL = ['อังกฤษ', 'สเปน', 'บราซิล', 'ฝรั่งเศส', 'เยอรมนี', 'อิตาลี', 'โปรตุเกส', 'อาร์เจนตินา', 'เนเธอร์แลนด์', 'ญี่ปุ่น'];

function seededRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function calcPlayerMarketValue(ovr: number, age: number, potential: number, isThaiLeague: boolean): number {
  const tierScale = isThaiLeague ? 0.08 : 1.0;
  const ovrFactor = Math.pow(Math.max(1, ovr - 56), 2.45) * 42_000;
  const ageFactor = age <= 21 ? 1.45 : age <= 25 ? 1.25 : age <= 29 ? 1.0 : age <= 32 ? 0.65 : 0.35;
  const potBonus = Math.max(0, potential - ovr) * (isThaiLeague ? 35_000 : 850_000);
  return Math.max(isThaiLeague ? 45_000 : 500_000, Math.round((ovrFactor * ageFactor * tierScale + potBonus) / 1000) * 1000);
}

function calcPlayerWage(ovr: number, isThaiLeague: boolean): number {
  if (isThaiLeague) {
    return Math.round((1_800 + Math.pow(Math.max(1, ovr - 58), 2.0) * 18) / 100) * 100;
  }
  return Math.round((12_000 + Math.pow(Math.max(1, ovr - 68), 2.35) * 420) / 500) * 500;
}

function makeNamedPlayer(
  id: string,
  nameTh: string,
  position: FootballPosition,
  age: number,
  ovr: number,
  potential: number,
  nationalityTh: string,
  isThaiLeague: boolean,
  isStar = false
): FootballPlayer {
  return {
    id,
    nameTh,
    nationalityTh,
    position,
    age,
    ovr: Math.min(99, Math.max(52, ovr)),
    potential: Math.min(99, Math.max(ovr, potential)),
    morale: 76 + (age % 14),
    fitness: 92 + (age % 8),
    injuryWeeks: 0,
    wageWeeklyUsd: calcPlayerWage(ovr, isThaiLeague),
    contractYears: 2 + (age % 3),
    marketValueUsd: calcPlayerMarketValue(ovr, age, potential, isThaiLeague),
    goals: 0,
    assists: 0,
    isStar,
  };
}

export function buildLeagueTableForClub(symbol: string, clubNameTh: string, baseRating: number): FootballLeagueRow[] {
  const rivalPool =
    symbol === 'SIAMFC'
      ? LEAGUE_RIVALS.SIAMFC
      : symbol === 'LIVERX'
      ? LEAGUE_RIVALS.LIVERX
      : symbol === 'MANUTD'
      ? LEAGUE_RIVALS.MANUTD
      : symbol === 'BAYERNX'
      ? LEAGUE_RIVALS.BAYERNX
      : LEAGUE_RIVALS.DEFAULT_LALIGA.filter(
          (r) => !(symbol === 'BARCAX' && r.id === 'barca') && !(symbol === 'MADRID' && r.id === 'madrid')
        ).slice(0, 7);

  const playerRow: FootballLeagueRow = {
    clubId: symbol,
    nameTh: clubNameTh.replace(/^สโมสรฟุตบอล\s*|^สโมสร\s*/u, ''),
    isPlayerClub: true,
    rating: baseRating,
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    gf: 0,
    ga: 0,
    pts: 0,
    form: [],
  };

  const rows: FootballLeagueRow[] = [
    playerRow,
    ...rivalPool.map((r) => ({
      clubId: r.id,
      nameTh: r.nameTh,
      rating: r.rating,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      gf: 0,
      ga: 0,
      pts: 0,
      form: [] as Array<'W' | 'D' | 'L'>,
    })),
  ];

  return sortLeagueTable(rows);
}

export function sortLeagueTable(rows: FootballLeagueRow[]): FootballLeagueRow[] {
  return [...rows].sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    const gdA = a.gf - a.ga;
    const gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return b.rating - a.rating;
  });
}

function generateInitialSquad(symbol: string, baseRating: number, starNames: string[]): FootballPlayer[] {
  const isThai = symbol === 'SIAMFC';
  let seed = 0;
  for (let i = 0; i < symbol.length; i++) seed = (seed * 31 + symbol.charCodeAt(i)) >>> 0;
  const rng = seededRng(seed + 911);

  const slots: FootballPosition[] = [
    'GK', 'GK',
    'DEF', 'DEF', 'DEF', 'DEF', 'DEF', 'DEF',
    'MID', 'MID', 'MID', 'MID', 'MID', 'MID',
    'FWD', 'FWD', 'FWD', 'FWD',
  ];

  return slots.map((pos, idx) => {
    const isSeedStar = idx === 14 && starNames[0] ? starNames[0] : idx === 10 && starNames[1] ? starNames[1] : null;
    if (isSeedStar) {
      const cleanName = isSeedStar.replace(/\s*\([^)]*\)\s*/g, '').trim();
      return makeNamedPlayer(
        `${symbol}_star_${idx}`,
        cleanName,
        pos,
        24 + Math.floor(rng() * 5),
        Math.min(94, baseRating + 4),
        Math.min(96, baseRating + 6),
        isThai ? 'ไทย' : NATIONALITIES_GLOBAL[Math.floor(rng() * NATIONALITIES_GLOBAL.length)],
        isThai,
        true
      );
    }

    const first = isThai
      ? THAI_FIRST_NAMES[(idx + Math.floor(rng() * 6)) % THAI_FIRST_NAMES.length]
      : GLOBAL_FIRST_NAMES[(idx + Math.floor(rng() * 6)) % GLOBAL_FIRST_NAMES.length];
    const last = isThai
      ? THAI_LAST_NAMES[(idx * 3 + Math.floor(rng() * 4)) % THAI_LAST_NAMES.length]
      : GLOBAL_LAST_NAMES[(idx * 3 + Math.floor(rng() * 4)) % GLOBAL_LAST_NAMES.length];

    const age = 19 + Math.floor(rng() * 13);
    const variance = Math.floor((rng() - 0.45) * 9);
    const ovr = Math.max(56, Math.min(93, baseRating + variance));
    const potential = Math.min(97, ovr + (age <= 22 ? 6 + Math.floor(rng() * 6) : age <= 26 ? 2 + Math.floor(rng() * 3) : 0));
    const nat = isThai ? (rng() < 0.78 ? 'ไทย' : 'บราซิล') : NATIONALITIES_GLOBAL[Math.floor(rng() * NATIONALITIES_GLOBAL.length)];

    return makeNamedPlayer(`${symbol}_p_${idx}`, `${first} ${last}`, pos, age, ovr, potential, nat, isThai, false);
  });
}

export function generateTransferMarketPool(symbol: string, clubRating: number, seedOffset = 0): FootballPlayer[] {
  const isThai = symbol === 'SIAMFC';
  const rng = seededRng(4242 + seedOffset * 97 + clubRating * 13);
  const positions: FootballPosition[] = ['GK', 'DEF', 'DEF', 'MID', 'MID', 'FWD', 'FWD', 'FWD'];

  return positions.map((pos, i) => {
    const first = GLOBAL_FIRST_NAMES[(i * 2 + seedOffset + Math.floor(rng() * 6)) % GLOBAL_FIRST_NAMES.length];
    const last = GLOBAL_LAST_NAMES[(i * 3 + seedOffset + Math.floor(rng() * 6)) % GLOBAL_LAST_NAMES.length];
    const age = 19 + Math.floor(rng() * 11);
    const boost = i === 7 ? 7 : i === 6 ? 4 : Math.floor((rng() - 0.25) * 7);
    const ovr = Math.min(95, Math.max(66, clubRating + boost));
    const potential = Math.min(98, ovr + (age <= 22 ? 5 + Math.floor(rng() * 6) : 2));
    const nat = i === 0 && isThai ? 'ญี่ปุ่น' : NATIONALITIES_GLOBAL[Math.floor(rng() * NATIONALITIES_GLOBAL.length)];
    return makeNamedPlayer(`mkt_${symbol}_${seedOffset}_${i}`, `${first} ${last}`, pos, age, ovr, potential, nat, isThai, boost >= 4);
  });
}

export function generateYouthCandidates(symbol: string, youthLevel: number, seedOffset = 0): FootballPlayer[] {
  const isThai = symbol === 'SIAMFC';
  const rng = seededRng(777 + seedOffset * 131 + youthLevel * 29);
  const positions: FootballPosition[] = ['DEF', 'MID', 'FWD'];
  return positions.map((pos, i) => {
    const first = isThai
      ? THAI_FIRST_NAMES[(i * 5 + seedOffset + Math.floor(rng() * 5)) % THAI_FIRST_NAMES.length]
      : GLOBAL_FIRST_NAMES[(i * 5 + seedOffset + Math.floor(rng() * 5)) % GLOBAL_FIRST_NAMES.length];
    const last = isThai
      ? THAI_LAST_NAMES[(i * 2 + seedOffset) % THAI_LAST_NAMES.length]
      : GLOBAL_LAST_NAMES[(i * 2 + seedOffset) % GLOBAL_LAST_NAMES.length];
    const age = 16 + Math.floor(rng() * 3);
    const ovr = Math.min(78, (isThai ? 58 : 66) + youthLevel * 2 + Math.floor(rng() * 4));
    const potential = Math.min(96, ovr + 12 + youthLevel * 2 + Math.floor(rng() * 5));
    return makeNamedPlayer(
      `youth_${symbol}_${seedOffset}_${i}`,
      `${first} ${last}`,
      pos,
      age,
      ovr,
      potential,
      isThai ? 'ไทย' : NATIONALITIES_GLOBAL[Math.floor(rng() * NATIONALITIES_GLOBAL.length)],
      isThai,
      false
    );
  });
}

export function computeEffectiveTeamRating(club: FootballClubState): number {
  const squad = club.squad ?? [];
  if (squad.length === 0) return club.squadRating;
  const available = squad.filter((p) => p.injuryWeeks <= 0);
  const sorted = [...(available.length >= 11 ? available : squad)].sort((a, b) => {
    const effA = a.ovr * (0.78 + (a.fitness / 100) * 0.14 + (a.morale / 100) * 0.08);
    const effB = b.ovr * (0.78 + (b.fitness / 100) * 0.14 + (b.morale / 100) * 0.08);
    return effB - effA;
  });
  const starting11 = sorted.slice(0, 11);
  const avgOvr = starting11.reduce((acc, p) => acc + p.ovr, 0) / starting11.length;
  const coachBoost = ((club.staff?.headCoachLevel ?? 1) - 1) * 0.9;
  const tacticBoost = TACTIC_META[club.tacticStyle ?? 'tiki_taka'].ratingDelta * 0.6;
  return Math.min(99, Math.max(52, Math.round(avgOvr + coachBoost + tacticBoost)));
}

export function computeWeeklyWageBill(club: FootballClubState): number {
  const playerWages = (club.squad ?? []).reduce((sum, p) => sum + p.wageWeeklyUsd, 0);
  const staff = club.staff;
  const staffWages = staff
    ? (staff.headCoachLevel + staff.fitnessCoachLevel + staff.chiefScoutLevel) * (club.squadRating < 78 ? 2_500 : 18_000)
    : 0;
  return playerWages + staffWages;
}

/**
 * Ensures any Football Club stock (including legacy saves!) has a complete deep BitLife/FM state:
 * 18 named players, 8-club league table, transfer market, youth academy, staff, facilities & sponsors.
 */
export function ensureDeepFootballState(stock: StockAsset): FootballClubState {
  const base: FootballClubState = stock.footballState ?? {
    leagueTh: 'พรีเมียร์ลีก',
    stadiumNameTh: 'อารีน่า สเตเดียม',
    stadiumCapacity: 40_000,
    squadRating: 78,
    fanbaseMillions: 10,
    leaguePosition: 4,
    trophiesWon: 1,
    wins: 0,
    draws: 0,
    losses: 0,
    ticketPriceUsd: 55,
    sponsorAnnualUsd: 20_000_000,
    starPlayers: [],
    lastMatchSummaryTh: null,
  };

  const facilities: FootballFacilitiesState = base.facilities ?? {
    stadiumLevel: Math.min(5, Math.max(1, Math.round(base.stadiumCapacity / 22_000))),
    trainingLevel: base.squadRating >= 86 ? 4 : base.squadRating >= 80 ? 3 : 2,
    youthLevel: base.squadRating >= 86 ? 4 : 2,
    medicalLevel: base.squadRating >= 85 ? 3 : 2,
  };

  const staff: FootballStaffState = base.staff ?? {
    headCoachNameTh: stock.symbol === 'SIAMFC' ? 'โค้ชตะวัน ศรีปาน' : stock.symbol === 'MADRID' ? 'คาร์โล อันเชล็อตติ' : 'มาสเตอร์ โค้ช',
    headCoachLevel: base.squadRating >= 88 ? 4 : base.squadRating >= 82 ? 3 : 2,
    fitnessCoachLevel: 2,
    chiefScoutLevel: 2,
  };

  const squad = base.squad && base.squad.length >= 11 ? base.squad : generateInitialSquad(stock.symbol, base.squadRating, base.starPlayers);
  const leagueTable = base.leagueTable && base.leagueTable.length >= 4 ? base.leagueTable : buildLeagueTableForClub(stock.symbol, stock.nameTh, base.squadRating);
  const transferMarket = base.transferMarket && base.transferMarket.length > 0 ? base.transferMarket : generateTransferMarketPool(stock.symbol, base.squadRating, 1);
  const youthCandidates = base.youthCandidates && base.youthCandidates.length > 0 ? base.youthCandidates : generateYouthCandidates(stock.symbol, facilities.youthLevel, 1);

  const enriched: FootballClubState = {
    ...base,
    seasonNumber: base.seasonNumber ?? 1,
    seasonRound: base.seasonRound ?? 0,
    clubBudgetUsd: base.clubBudgetUsd ?? Math.round(base.sponsorAnnualUsd * 0.45),
    fanMood: base.fanMood ?? 78,
    boardConfidence: base.boardConfidence ?? 82,
    formation: base.formation ?? '4-2-3-1',
    tacticStyle: base.tacticStyle ?? 'tiki_taka',
    shirtSponsorNameTh: base.shirtSponsorNameTh ?? (stock.symbol === 'SIAMFC' ? 'Siam Digital Bank' : 'Emirates / Airways Global'),
    namingRightsNameTh: base.namingRightsNameTh ?? 'ยังไม่ขายสิทธิ์ชื่อสนาม',
    namingRightsAnnualUsd: base.namingRightsAnnualUsd ?? 0,
    squad,
    staff,
    facilities,
    leagueTable,
    matchHistory: base.matchHistory ?? [],
    transferMarket,
    youthCandidates,
    cupStage: base.cupStage ?? 'r16',
    cupTrophiesWon: base.cupTrophiesWon ?? 0,
  };

  const weeklyWages = computeWeeklyWageBill(enriched);
  const estAnnualRev = Math.max(1, enriched.sponsorAnnualUsd + (enriched.namingRightsAnnualUsd ?? 0) + enriched.stadiumCapacity * enriched.ticketPriceUsd * 14);
  const initFfpRatio = Math.min(180, Math.round(((weeklyWages * 52) / estAnnualRev) * 100));
  enriched.ffpWageRatioPct = base.ffpWageRatioPct ?? initFfpRatio;
  enriched.ffpStatus =
    base.ffpStatus ?? (enriched.ffpWageRatioPct > 85 ? 'breach' : enriched.ffpWageRatioPct > 70 ? 'warning' : 'compliant');
  enriched.squadRating = computeEffectiveTeamRating(enriched);
  return enriched;
}

export function setClubTactics(
  stock: StockAsset,
  formation: FootballFormation,
  tacticStyle: FootballTacticStyle
): StockAsset {
  const club = ensureDeepFootballState(stock);
  const nextClub: FootballClubState = { ...club, formation, tacticStyle };
  nextClub.squadRating = computeEffectiveTeamRating(nextClub);
  return { ...stock, footballState: nextClub };
}

export function setClubTicketPrice(stock: StockAsset, nextPriceUsd: number): StockAsset {
  const club = ensureDeepFootballState(stock);
  const clamped = Math.max(8, Math.min(260, Math.round(nextPriceUsd)));
  const fairTicket = stock.symbol === 'SIAMFC' ? 18 : 85;
  const moodDelta = clamped > fairTicket * 1.4 ? -4 : clamped < fairTicket * 0.85 ? 3 : 0;
  return {
    ...stock,
    footballState: {
      ...club,
      ticketPriceUsd: clamped,
      fanMood: Math.max(15, Math.min(100, (club.fanMood ?? 78) + moodDelta)),
    },
  };
}

export function buyPlayerFromMarket(
  stock: StockAsset,
  playerId: string,
  currentDay: number,
  rng: () => number = Math.random
): { updatedStock: StockAsset; feeUsd: number; summaryTh: string } {
  const club = ensureDeepFootballState(stock);
  const target = (club.transferMarket ?? []).find((p) => p.id === playerId);
  if (!target) return { updatedStock: stock, feeUsd: 0, summaryTh: 'ไม่พบนักเตะในตลาดซื้อขาย' };

  const nextSquad = [target, ...(club.squad ?? [])];
  const nextMarket = (club.transferMarket ?? []).filter((p) => p.id !== playerId);
  const nextClub: FootballClubState = {
    ...club,
    squad: nextSquad,
    transferMarket: nextMarket.length >= 3 ? nextMarket : generateTransferMarketPool(stock.symbol, club.squadRating, currentDay),
    fanbaseMillions: Number((club.fanbaseMillions + (target.ovr >= 88 ? 4.5 : 1.1)).toFixed(1)),
    fanMood: Math.min(100, (club.fanMood ?? 78) + (target.isStar ? 7 : 3)),
    starPlayers: [
      `${target.nameTh} (${target.position} ${target.ovr})`,
      ...club.starPlayers,
    ].slice(0, 6),
  };
  nextClub.squadRating = computeEffectiveTeamRating(nextClub);

  const lift = 1 + 0.012 + Math.max(0, target.ovr - club.squadRating) * 0.009;
  const nextFair = Number(((stock.fairValue ?? stock.price) * lift).toFixed(3));
  const nextPrice = Number((stock.price * (1 + (lift - 1) * 0.7)).toFixed(3));
  const rec: CompanyProductRecord = {
    id: `fb_buy_${target.id}_${currentDay}`,
    nameTh: `เซ็นสัญญา ${target.nameTh} (${target.position} ${target.ovr})`,
    category: 'football_transfer',
    launchedDay: currentDay,
    retailPriceUsd: target.marketValueUsd,
    quarterlyRevenueUsd: Math.round(target.marketValueUsd * 0.05),
    qualityScore: target.ovr,
    specSummaryTh: `อายุ ${target.age} · ศักยภาพ ${target.potential} · ค่าเหนื่อย $${target.wageWeeklyUsd.toLocaleString('en-US')}/สัปดาห์`,
  };

  return {
    updatedStock: {
      ...stock,
      price: nextPrice,
      fairValue: nextFair,
      footballState: nextClub,
      customProducts: [rec, ...(stock.customProducts ?? [])].slice(0, 12),
      history: [...stock.history, nextPrice].slice(-120),
      ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.8),
    },
    feeUsd: target.marketValueUsd,
    summaryTh: `ปิดดีลซื้อ ${target.nameTh} (${target.position} OVR ${target.ovr}) ค่าตัว $${target.marketValueUsd.toLocaleString('en-US')}!`,
  };
}

export function sellSquadPlayer(
  stock: StockAsset,
  playerId: string
): { updatedStock: StockAsset; proceedsUsd: number; summaryTh: string } {
  const club = ensureDeepFootballState(stock);
  const squad = club.squad ?? [];
  if (squad.length <= 13) {
    return { updatedStock: stock, proceedsUsd: 0, summaryTh: 'ต้องมีนักเตะในทีมอย่างน้อย 13 คน (ขายเพิ่มไม่ได้)' };
  }
  const target = squad.find((p) => p.id === playerId);
  if (!target) return { updatedStock: stock, proceedsUsd: 0, summaryTh: 'ไม่พบนักเตะในทีม' };

  const proceedsUsd = Math.round(target.marketValueUsd * 0.92);
  const nextClub: FootballClubState = {
    ...club,
    squad: squad.filter((p) => p.id !== playerId),
    fanMood: Math.max(20, (club.fanMood ?? 78) - (target.isStar ? 6 : 1)),
  };
  nextClub.squadRating = computeEffectiveTeamRating(nextClub);

  return {
    updatedStock: { ...stock, footballState: nextClub },
    proceedsUsd,
    summaryTh: `ขาย ${target.nameTh} (${target.position} ${target.ovr}) รับเงินค่าตัว +$${proceedsUsd.toLocaleString('en-US')}`,
  };
}

export function renewPlayerContract(
  stock: StockAsset,
  playerId: string
): { updatedStock: StockAsset; signingBonusUsd: number; summaryTh: string } {
  const club = ensureDeepFootballState(stock);
  const target = (club.squad ?? []).find((p) => p.id === playerId);
  if (!target) return { updatedStock: stock, signingBonusUsd: 0, summaryTh: 'ไม่พบนักเตะ' };

  const signingBonusUsd = Math.round(target.wageWeeklyUsd * 6);
  const nextWage = Math.round(target.wageWeeklyUsd * 1.12);
  const nextClub: FootballClubState = {
    ...club,
    squad: (club.squad ?? []).map((p) =>
      p.id === playerId
        ? { ...p, contractYears: Math.min(5, p.contractYears + 2), wageWeeklyUsd: nextWage, morale: Math.min(100, p.morale + 14) }
        : p
    ),
  };
  return {
    updatedStock: { ...stock, footballState: nextClub },
    signingBonusUsd,
    summaryTh: `ต่อสัญญา ${target.nameTh} +2 ปี เรียบร้อย (โบนัสเซ็น $${signingBonusUsd.toLocaleString('en-US')})`,
  };
}

export function promoteYouthPlayer(
  stock: StockAsset,
  playerId: string,
  currentDay: number
): { updatedStock: StockAsset; summaryTh: string } {
  const club = ensureDeepFootballState(stock);
  const cand = (club.youthCandidates ?? []).find((p) => p.id === playerId);
  if (!cand) return { updatedStock: stock, summaryTh: 'ไม่พบดาวรุ่งอะคาเดมี' };

  const nextYouth = (club.youthCandidates ?? []).filter((p) => p.id !== playerId);
  const nextClub: FootballClubState = {
    ...club,
    squad: [cand, ...(club.squad ?? [])],
    youthCandidates:
      nextYouth.length > 0
        ? nextYouth
        : generateYouthCandidates(stock.symbol, club.facilities?.youthLevel ?? 2, currentDay),
    fanMood: Math.min(100, (club.fanMood ?? 78) + 3),
  };
  nextClub.squadRating = computeEffectiveTeamRating(nextClub);
  return {
    updatedStock: { ...stock, footballState: nextClub },
    summaryTh: `ดันดาวรุ่ง ${cand.nameTh} (อายุ ${cand.age} · OVR ${cand.ovr} · POT ${cand.potential}) ขึ้นชุดใหญ่!`,
  };
}

export function upgradeClubFacility(
  stock: StockAsset,
  facility: keyof FootballFacilitiesState,
  rng: () => number = Math.random
): { updatedStock: StockAsset; costUsd: number; summaryTh: string } {
  const club = ensureDeepFootballState(stock);
  const fac = club.facilities ?? { stadiumLevel: 1, trainingLevel: 1, youthLevel: 1, medicalLevel: 1 };
  const currentLvl = fac[facility];
  if (currentLvl >= 5) return { updatedStock: stock, costUsd: 0, summaryTh: 'อัปเกรดระดับสูงสุด (Lv.5) แล้ว!' };

  const isThai = stock.symbol === 'SIAMFC';
  const baseCost = facility === 'stadiumLevel' ? (isThai ? 900_000 : 12_000_000) : isThai ? 350_000 : 4_500_000;
  const costUsd = Math.round(baseCost * currentLvl * 1.15);
  const nextLvl = currentLvl + 1;
  const nextFac: FootballFacilitiesState = { ...fac, [facility]: nextLvl };
  const nextCap = facility === 'stadiumLevel' ? Math.min(125_000, club.stadiumCapacity + 9_000) : club.stadiumCapacity;
  const nextClub: FootballClubState = {
    ...club,
    facilities: nextFac,
    stadiumCapacity: nextCap,
    youthCandidates: facility === 'youthLevel' ? generateYouthCandidates(stock.symbol, nextLvl, nextLvl * 19) : club.youthCandidates,
    fanMood: Math.min(100, (club.fanMood ?? 78) + 5),
  };
  nextClub.squadRating = computeEffectiveTeamRating(nextClub);
  const labels: Record<keyof FootballFacilitiesState, string> = {
    stadiumLevel: `ขยายสนามเป็น ${nextCap.toLocaleString('en-US')} ที่นั่ง`,
    trainingLevel: `อัปเกรดศูนย์ฝึกซ้อม Lv.${nextLvl} (ดาวรุ่งโตไวขึ้น)`,
    youthLevel: `อัปเกรดอะคาเดมี Lv.${nextLvl} (สุ่ม Wonderkid เก่งขึ้น)`,
    medicalLevel: `อัปเกรดศูนย์การแพทย์ Lv.${nextLvl} (ลดโอกาสบาดเจ็บ)`,
  };
  const nextPrice = Number((stock.price * 1.035).toFixed(3));
  return {
    updatedStock: {
      ...stock,
      price: nextPrice,
      fairValue: Number(((stock.fairValue ?? stock.price) * 1.04).toFixed(3)),
      footballState: nextClub,
      history: [...stock.history, nextPrice].slice(-120),
      ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.4),
    },
    costUsd,
    summaryTh: labels[facility],
  };
}

export function upgradeClubStaff(
  stock: StockAsset,
  role: 'headCoachLevel' | 'fitnessCoachLevel' | 'chiefScoutLevel'
): { updatedStock: StockAsset; costUsd: number; summaryTh: string } {
  const club = ensureDeepFootballState(stock);
  const staff = club.staff ?? { headCoachNameTh: 'Head Coach', headCoachLevel: 1, fitnessCoachLevel: 1, chiefScoutLevel: 1 };
  const lvl = staff[role];
  if (lvl >= 5) return { updatedStock: stock, costUsd: 0, summaryTh: 'ทีมงานระดับโลก Lv.5 เต็มแล้ว!' };
  const isThai = stock.symbol === 'SIAMFC';
  const costUsd = Math.round((isThai ? 220_000 : 3_200_000) * lvl);
  const nextStaff: FootballStaffState = { ...staff, [role]: lvl + 1 };
  const nextClub: FootballClubState = { ...club, staff: nextStaff };
  nextClub.squadRating = computeEffectiveTeamRating(nextClub);
  const labelMap = {
    headCoachLevel: `ยกระดับเฮดโค้ชเป็น Lv.${lvl + 1} (ทีมเล่นดีขึ้นทันที)`,
    fitnessCoachLevel: `ยกระดับโค้ชฟิตเนสเป็น Lv.${lvl + 1} (ฟื้นความฟิตไวขึ้น)`,
    chiefScoutLevel: `ยกระดับหัวหน้าแมวมองเป็น Lv.${lvl + 1} (ตลาดนักเตะดีขึ้น)`,
  };
  return {
    updatedStock: { ...stock, footballState: nextClub },
    costUsd,
    summaryTh: labelMap[role],
  };
}

export function signSponsorDeal(
  stock: StockAsset,
  deal: SponsorDealOption
): { updatedStock: StockAsset; summaryTh: string } {
  const club = ensureDeepFootballState(stock);
  if (club.squadRating < deal.minRating) {
    return {
      updatedStock: stock,
      summaryTh: `เรตติ้งทีมยังไม่ถึงเกณฑ์สปอนเซอร์ ${deal.nameTh} (ต้องการ OVR ${deal.minRating}+)`,
    };
  }
  const nextClub: FootballClubState =
    deal.kind === 'shirt'
      ? { ...club, shirtSponsorNameTh: deal.nameTh, sponsorAnnualUsd: deal.annualUsd }
      : { ...club, namingRightsNameTh: deal.nameTh, namingRightsAnnualUsd: deal.annualUsd };
  return {
    updatedStock: { ...stock, footballState: nextClub },
    summaryTh: `เซ็นสัญญาสปอนเซอร์ "${deal.nameTh}" มูลค่า $${deal.annualUsd.toLocaleString('en-US')}/ปี สำเร็จ!`,
  };
}

export function simulateDeepMatchday(
  stock: StockAsset,
  currentDay: number,
  rng: () => number = Math.random
): {
  updatedStock: StockAsset;
  entry: FootballMatchLogEntry;
  netCashDeltaUsd: number;
  wonTrophy: boolean;
  summaryTh: string;
} {
  const club = ensureDeepFootballState(stock);
  const round = (club.seasonRound ?? 0) + 1;
  const table = club.leagueTable ?? buildLeagueTableForClub(stock.symbol, stock.nameTh, club.squadRating);
  const rivals = table.filter((r) => !r.isPlayerClub);
  const rivalRow = rivals[(round - 1) % rivals.length] ?? rivals[0];
  const isHome = round % 2 === 1;

  const formMeta = FORMATION_META[club.formation ?? '4-2-3-1'];
  const tacMeta = TACTIC_META[club.tacticStyle ?? 'tiki_taka'];
  const effectiveRating = computeEffectiveTeamRating(club);
  const homeBonus = isHome ? 1.8 : -0.6;

  // Compute goals via strength difference + tactical modifiers
  const diff = (effectiveRating + homeBonus - rivalRow.rating) * 0.085;
  const ourLambda = Math.max(0.45, Math.min(4.2, 1.55 + diff + formMeta.attackBonus * 2.5));
  const theirLambda = Math.max(0.35, Math.min(3.8, 1.25 - diff * 0.85 - formMeta.defenseBonus * 2.2));
  const ourGoals = Math.max(0, Math.min(6, Math.round(ourLambda + (rng() - 0.5) * 2.4)));
  const theirGoals = Math.max(0, Math.min(5, Math.round(theirLambda + (rng() - 0.5) * 2.2)));
  const outcome: 'W' | 'D' | 'L' = ourGoals > theirGoals ? 'W' : ourGoals < theirGoals ? 'L' : 'D';

  // Generate realistic play-by-play match log with real squad players + cards & tactical commentary!
  const squad = club.squad ?? [];
  const availablePlayers = squad.filter((p) => p.injuryWeeks <= 0 && (p.redSuspendedWeeks ?? 0) <= 0);
  const scorers = availablePlayers.filter((p) => p.position !== 'GK');
  const eventsTh: string[] = [];
  const goalScorerIds: string[] = [];
  const assistIds: string[] = [];
  const yellowCardIds: string[] = [];
  let redCardPlayerId: string | null = null;

  const possessionPct = Math.max(
    34,
    Math.min(72, Math.round(50 + diff * 14 + (club.tacticStyle === 'tiki_taka' ? 7 : club.tacticStyle === 'counter' ? -6 : 2) + (rng() - 0.5) * 8))
  );
  const shotsOnTarget = Math.max(ourGoals, Math.min(14, ourGoals + 2 + Math.floor(rng() * 5)));

  for (let g = 0; g < ourGoals; g++) {
    const min = 7 + Math.floor(((g + rng()) / Math.max(1, ourGoals)) * 82);
    const scorer = scorers[Math.floor(rng() * scorers.length)] ?? squad[0];
    const assister = scorers.find((p) => p.id !== scorer?.id) ?? null;
    if (scorer) {
      goalScorerIds.push(scorer.id);
      if (assister && rng() < 0.72) assistIds.push(assister.id);
      eventsTh.push(`⚽ ${min}' ${scorer.nameTh} ซัดประตูให้ทีม${assister ? ` (แอสซิสต์: ${assister.nameTh})` : ''}`);
    }
  }
  for (let g = 0; g < theirGoals; g++) {
    const min = 12 + Math.floor(rng() * 78);
    eventsTh.push(`🔴 ${min}' ${rivalRow.nameTh} ยิงประตูได้สำเร็จ`);
  }

  // Discipline: Yellow / Red Cards (high pressing carries slightly higher foul rate)
  const yellowCount = Math.floor(rng() * (club.tacticStyle === 'gegenpress' ? 3.2 : 2.3));
  for (let y = 0; y < yellowCount && availablePlayers.length > 0; y++) {
    const booked = availablePlayers[Math.floor(rng() * availablePlayers.length)];
    yellowCardIds.push(booked.id);
    const min = 18 + Math.floor(rng() * 68);
    eventsTh.push(`🟨 ${min}' ${booked.nameTh} รับใบเหลืองจากการตัดเกม`);
  }
  if (rng() < (club.tacticStyle === 'gegenpress' ? 0.08 : 0.04) && availablePlayers.length > 0) {
    const sentOff = availablePlayers[Math.floor(rng() * availablePlayers.length)];
    redCardPlayerId = sentOff.id;
    const min = 48 + Math.floor(rng() * 38);
    eventsTh.push(`🟥 ${min}' ${sentOff.nameTh} โดนใบแดงไล่ออก! (ติดโทษแบน 1 นัด)`);
  }

  // Injury risk reduced by Medical Center Lv.
  const medLvl = club.facilities?.medicalLevel ?? 2;
  let injuredPlayerId: string | null = null;
  if (rng() < Math.max(0.02, tacMeta.injuryRisk - medLvl * 0.025) && scorers.length > 0) {
    const victim = scorers[Math.floor(rng() * scorers.length)];
    injuredPlayerId = victim.id;
    eventsTh.push(`🩹 ${55 + Math.floor(rng() * 30)}' ${victim.nameTh} บาดเจ็บเล็กน้อย พัก 2 สัปดาห์`);
  }
  if (eventsTh.length === 0) {
    eventsTh.push(`⚖️ เกมสูสีกลางสนาม ครองบอล ${possessionPct}% จบลงด้วยสกอร์ ${ourGoals}-${theirGoals}`);
  }

  // Domestic Cup knockout milestone on rounds 3, 6, 9, 12
  let nextCupStage = club.cupStage ?? 'r16';
  let wonCupTrophy = false;
  let cupPrizeBonus = 0;
  let competitionTh = club.leagueTh;
  if (round === 3 || round === 6 || round === 9 || round === 12) {
    if (nextCupStage !== 'eliminated' && nextCupStage !== 'winner') {
      competitionTh = `${club.leagueTh} + ฟุตบอลถ้วย (${nextCupStage.toUpperCase()})`;
      const cupAdvance = outcome === 'W' || (outcome === 'D' && rng() < 0.55);
      if (cupAdvance) {
        if (nextCupStage === 'r16') {
          nextCupStage = 'qf';
          cupPrizeBonus = Math.round(club.sponsorAnnualUsd * 0.03);
          eventsTh.push(`🏆 บอลถ้วย: ผ่านเข้าสู่รอบ 8 ทีมสุดท้าย (+$${cupPrizeBonus.toLocaleString('en-US')})`);
        } else if (nextCupStage === 'qf') {
          nextCupStage = 'sf';
          cupPrizeBonus = Math.round(club.sponsorAnnualUsd * 0.05);
          eventsTh.push(`🏆 บอลถ้วย: ทะลุรอบรองชนะเลิศ! (+$${cupPrizeBonus.toLocaleString('en-US')})`);
        } else if (nextCupStage === 'sf') {
          nextCupStage = 'final';
          cupPrizeBonus = Math.round(club.sponsorAnnualUsd * 0.08);
          eventsTh.push(`🏆 บอลถ้วย: เข้าชิงชนะเลิศแล้ว! (+$${cupPrizeBonus.toLocaleString('en-US')})`);
        } else if (nextCupStage === 'final') {
          nextCupStage = 'winner';
          wonCupTrophy = true;
          cupPrizeBonus = Math.round(club.sponsorAnnualUsd * 0.16);
          eventsTh.push(`👑 ชูถ้วยแชมป์ฟุตบอลถ้วย! โบนัส +$${cupPrizeBonus.toLocaleString('en-US')}`);
        }
      } else {
        nextCupStage = 'eliminated';
        eventsTh.push(`❌ บอลถ้วย: ตกรอบน็อกเอาต์ในฤดูกาลนี้`);
      }
    }
  }

  // Attendance reacts dynamically to ticket price elasticity + fan mood
  const fairTicket = stock.symbol === 'SIAMFC' ? 18 : 85;
  const priceRatio = club.ticketPriceUsd / fairTicket;
  const pricePenalty = Math.max(0, (priceRatio - 1.0) * 0.35);
  const fillRate = isHome ? Math.max(0.42, Math.min(1.0, 0.78 + (club.fanMood ?? 78) * 0.0025 - pricePenalty)) : 0.0;
  const attendance = isHome ? Math.round(club.stadiumCapacity * fillRate) : Math.round(club.stadiumCapacity * 0.85);
  const ticketRev = isHome ? Math.round(attendance * club.ticketPriceUsd) : 0;
  const matchSponsorCut = Math.round((club.sponsorAnnualUsd + (club.namingRightsAnnualUsd ?? 0)) / 14);
  const prizeBonus =
    (outcome === 'W' ? Math.round(club.sponsorAnnualUsd * 0.04) : outcome === 'D' ? Math.round(club.sponsorAnnualUsd * 0.015) : 0) +
    cupPrizeBonus;
  const weeklyWages = computeWeeklyWageBill(club);
  const grossRev = ticketRev + matchSponsorCut + prizeBonus;
  const netCashDeltaUsd = grossRev - weeklyWages;

  // FFP (Financial Fair Play) wage-to-revenue sustainability ratio
  const annualizedRev = Math.max(1, club.sponsorAnnualUsd + (club.namingRightsAnnualUsd ?? 0) + club.stadiumCapacity * fairTicket * 7);
  const ffpWageRatioPct = Math.round(((weeklyWages * 52) / annualizedRev) * 100);
  const ffpStatus: 'compliant' | 'warning' | 'breach' =
    ffpWageRatioPct <= 70 ? 'compliant' : ffpWageRatioPct <= 90 ? 'warning' : 'breach';

  // Update ALL teams in league table
  const updatedTable = sortLeagueTable(
    table.map((row) => {
      if (row.isPlayerClub) {
        return {
          ...row,
          rating: effectiveRating,
          played: row.played + 1,
          wins: row.wins + (outcome === 'W' ? 1 : 0),
          draws: row.draws + (outcome === 'D' ? 1 : 0),
          losses: row.losses + (outcome === 'L' ? 1 : 0),
          gf: row.gf + ourGoals,
          ga: row.ga + theirGoals,
          pts: row.pts + (outcome === 'W' ? 3 : outcome === 'D' ? 1 : 0),
          form: [outcome, ...row.form].slice(0, 5),
        };
      }
      if (row.clubId === rivalRow.clubId) {
        const oppOut: 'W' | 'D' | 'L' = outcome === 'W' ? 'L' : outcome === 'L' ? 'W' : 'D';
        return {
          ...row,
          played: row.played + 1,
          wins: row.wins + (oppOut === 'W' ? 1 : 0),
          draws: row.draws + (oppOut === 'D' ? 1 : 0),
          losses: row.losses + (oppOut === 'L' ? 1 : 0),
          gf: row.gf + theirGoals,
          ga: row.ga + ourGoals,
          pts: row.pts + (oppOut === 'W' ? 3 : oppOut === 'D' ? 1 : 0),
          form: [oppOut, ...row.form].slice(0, 5),
        };
      }
      // Simulate rival-vs-rival background fixtures
      const rRoll = rng() + (row.rating - 80) * 0.025;
      const rOut: 'W' | 'D' | 'L' = rRoll > 0.56 ? 'W' : rRoll > 0.28 ? 'D' : 'L';
      const rGf = rOut === 'W' ? 1 + Math.floor(rng() * 3) : rOut === 'D' ? Math.floor(rng() * 2) : 0;
      const rGa = rOut === 'L' ? 1 + Math.floor(rng() * 2) : rOut === 'D' ? rGf : Math.floor(rng() * rGf);
      return {
        ...row,
        played: row.played + 1,
        wins: row.wins + (rOut === 'W' ? 1 : 0),
        draws: row.draws + (rOut === 'D' ? 1 : 0),
        losses: row.losses + (rOut === 'L' ? 1 : 0),
        gf: row.gf + rGf,
        ga: row.ga + rGa,
        pts: row.pts + (rOut === 'W' ? 3 : rOut === 'D' ? 1 : 0),
        form: [rOut, ...row.form].slice(0, 5),
      };
    })
  );

  const playerPos = updatedTable.findIndex((r) => r.isPlayerClub) + 1;
  const trainingLvl = club.facilities?.trainingLevel ?? 2;
  const fitnessLvl = club.staff?.fitnessCoachLevel ?? 2;

  // Player progression, stamina, morale, injury recovery, cards/suspensions & goals/assists tracking
  const nextSquad = squad.map((p) => {
    const scored = goalScorerIds.filter((id) => id === p.id).length;
    const assisted = assistIds.filter((id) => id === p.id).length;
    const yellowsAdded = yellowCardIds.filter((id) => id === p.id).length;
    const growthChance = p.age <= 23 && p.ovr < p.potential ? 0.08 + trainingLvl * 0.04 : 0;
    const ovrGain = rng() < growthChance ? 1 : 0;
    const nextInj = p.id === injuredPlayerId ? 2 : Math.max(0, p.injuryWeeks - (medLvl >= 4 ? 2 : 1));
    const nextRedSusp = p.id === redCardPlayerId ? 1 : Math.max(0, (p.redSuspendedWeeks ?? 0) - 1);
    const nextFit = Math.max(58, Math.min(100, p.fitness - tacMeta.staminaDrain + fitnessLvl * 2 + (p.injuryWeeks > 0 ? 8 : 0)));
    const nextMorale = Math.max(35, Math.min(100, p.morale + (outcome === 'W' ? 4 : outcome === 'L' ? -3 : 0) + scored * 4));
    return {
      ...p,
      ovr: Math.min(99, p.ovr + ovrGain),
      injuryWeeks: nextInj,
      fitness: nextFit,
      morale: nextMorale,
      goals: p.goals + scored,
      assists: p.assists + assisted,
      yellowCards: (p.yellowCards ?? 0) + yellowsAdded,
      redSuspendedWeeks: nextRedSusp,
    };
  });

  // Check season completion (14-round double round-robin across 8 clubs!)
  const isSeasonEnd = round >= 14;
  const wonLeagueTrophy = isSeasonEnd && playerPos === 1;
  const wonTrophy = wonLeagueTrophy || wonCupTrophy;
  const nextSeasonNum = (club.seasonNumber ?? 1) + (isSeasonEnd ? 1 : 0);
  const finalRound = isSeasonEnd ? 0 : round;
  const finalTable = isSeasonEnd ? buildLeagueTableForClub(stock.symbol, stock.nameTh, effectiveRating) : updatedTable;
  const nextTrophies = club.trophiesWon + (wonLeagueTrophy ? 1 : 0) + (wonCupTrophy ? 1 : 0);
  const nextCupTrophies = (club.cupTrophiesWon ?? 0) + (wonCupTrophy ? 1 : 0);

  const entry: FootballMatchLogEntry = {
    day: currentDay,
    round,
    opponentTh: rivalRow.nameTh,
    homeAway: isHome ? 'H' : 'A',
    ourGoals,
    theirGoals,
    attendance,
    revenueUsd: grossRev,
    eventsTh,
    competitionTh,
    possessionPct,
    shotsOnTarget,
    yellowCards: yellowCardIds.length,
    redCards: redCardPlayerId ? 1 : 0,
  };

  const matchLabel =
    outcome === 'W'
      ? `ชนะ ${rivalRow.nameTh} ${ourGoals}-${theirGoals}${wonLeagueTrophy ? ' 🏆 คว้าแชมป์ลีก!' : wonCupTrophy ? ' 👑 แชมป์บอลถ้วย!' : ''}`
      : outcome === 'D'
      ? `เสมอ ${rivalRow.nameTh} ${ourGoals}-${theirGoals}`
      : `แพ้ ${rivalRow.nameTh} ${ourGoals}-${theirGoals}`;

  const nextClub: FootballClubState = {
    ...club,
    seasonNumber: nextSeasonNum,
    seasonRound: finalRound,
    wins: isSeasonEnd ? 0 : club.wins + (outcome === 'W' ? 1 : 0),
    draws: isSeasonEnd ? 0 : club.draws + (outcome === 'D' ? 1 : 0),
    losses: isSeasonEnd ? 0 : club.losses + (outcome === 'L' ? 1 : 0),
    leaguePosition: playerPos,
    trophiesWon: nextTrophies,
    cupTrophiesWon: nextCupTrophies,
    cupStage: isSeasonEnd ? 'r16' : nextCupStage,
    ffpWageRatioPct,
    ffpStatus,
    clubBudgetUsd: (club.clubBudgetUsd ?? 0) + netCashDeltaUsd,
    fanMood: Math.max(18, Math.min(100, (club.fanMood ?? 78) + (wonTrophy ? 18 : outcome === 'W' ? 4 : outcome === 'L' ? -5 : 0))),
    boardConfidence: Math.max(20, Math.min(100, (club.boardConfidence ?? 82) + (wonTrophy ? 20 : playerPos <= 3 ? 2 : -1) - (ffpStatus === 'breach' ? 4 : 0))),
    fanbaseMillions: Number((club.fanbaseMillions + (wonTrophy ? 4.5 : outcome === 'W' ? 0.3 : 0)).toFixed(1)),
    squad: isSeasonEnd
      ? nextSquad.map((p) => ({
          ...p,
          age: p.age + 1,
          contractYears: Math.max(1, p.contractYears - 1),
          goals: 0,
          assists: 0,
          yellowCards: 0,
          redSuspendedWeeks: 0,
        }))
      : nextSquad,
    leagueTable: finalTable,
    matchHistory: [entry, ...(club.matchHistory ?? [])].slice(0, 14),
    lastMatchSummaryTh: matchLabel,
  };
  nextClub.squadRating = computeEffectiveTeamRating(nextClub);

  const stockMove = wonTrophy ? 1.15 : outcome === 'W' ? 1.038 : outcome === 'D' ? 1.004 : 0.972;
  const nextPrice = Number((stock.price * stockMove).toFixed(3));
  const nextFair = Number(((stock.fairValue ?? stock.price) * (wonTrophy ? 1.12 : outcome === 'W' ? 1.022 : 0.992)).toFixed(3));

  return {
    updatedStock: {
      ...stock,
      price: nextPrice,
      fairValue: nextFair,
      quarterlyProfitUsd: (stock.quarterlyProfitUsd ?? 500_000) + Math.round(grossRev * 0.3),
      footballState: nextClub,
      history: [...stock.history, nextPrice].slice(-120),
      ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.7),
    },
    entry,
    netCashDeltaUsd,
    wonTrophy,
    summaryTh: `⚽ รอบ ${round}: ${matchLabel} · ครองบอล ${possessionPct}% · รายรับ $${grossRev.toLocaleString('en-US')} / ค่าเหนื่อย $${weeklyWages.toLocaleString('en-US')}`,
  };
}
