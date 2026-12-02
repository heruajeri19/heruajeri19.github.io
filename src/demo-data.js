/* =====================================================================
   demo-data.js — DATA TO-BE (anonim) untuk preview sistem.
   Semua nilai di sini diambil dari kolom TO-BE (data pengganti yang sudah diacak/disamarkan).
   Tidak ada nilai AS-IS (data asli) di file ini. Kata-kata aneh seperti "VOYAGE" atau
   "TRICYCLE" memang hasil penyamaran otomatis, bukan salah ketik.
   ===================================================================== */

export const PEOPLE = [
  { name: 'Alan Sugeng Safitri', sso: 'alan.safitri', role: 'Part Leader' },
  { name: 'Amber Umar Morales', sso: 'amber.morales', role: 'Engineer / Approver' },
  { name: 'Janet Oki Mendoza', sso: 'janet.mendoza', role: 'Manual PIC' },
  { name: 'Mary Henderson', sso: 'mary.henderson', role: 'Engineer / Approver' },
  { name: 'Jerry Linda Fitriani', sso: 'jerry.fitriani', role: 'Engineer / Approver' },
  { name: 'Feri Keith Scott', sso: 'feri.scott', role: 'Manual PIC' },
  { name: 'Ralph Damanik', sso: 'ralph.damanik', role: 'Administrator' },
  { name: 'Abigail Roberts', sso: 'abigail.roberts', role: 'Engineer / Approver' },
];

export const MODELS = ['82US674J9PM', '23SQ02038VV', '28VW75534NB', '78LZNJ07NNB', '70TJ125ZPTH', '74EYBJ44JFK', '46FI290B4EC', '21WAVX30VZF'];
export const SUFFIXES = ['190UDDZ48UY.XXOGIJV', '963XVVM25J6.LOUSHYI', '662CKFM22RY.QPQKFPP', '182ZATF03R8.EWFJGYH', '919XROR14HT.DUGCWMP', '354CNXA23CX.ADEQNGO'];
export const REGIONS = ['QE', 'GY', 'XU', 'GW', 'XY'];
export const SERIES = ['U8', 'OS53', 'CJYK27', 'PCSO06', 'GHMS56'];
export const CHASSIS = ['QM11Q', 'SK94Q', 'PF38J', 'GT08O', 'JQ68D'];
export const CHANGES = ['BFBL522614', 'CYHH660137', 'XQDP428511', 'OMUFX38354', 'QHCTX79084', 'VHWLU72254', 'AUMQ122173', 'GMPW305624'];
export const PART_NOS = ['626-214B', '391-316J', '480-485G', '5841HAW770R', '2729KD8708T', '4723PY6549P', '5583PE2872H', '5834IHN746V', '1744DXQ226A', '2748KP3075Q', '30111D5646M', '66811Z9833R'];
export const ITEM_NAMES = ['DCF05410430', 'FDK63371135', 'VLK56577320', 'GGE85852032', 'QLB40098416', 'PEI80371750', 'EES42194739', 'XYN71204455'];
export const TEAMS = ['VOYAGE', 'PLAIN', 'SKETCH ACORN', 'TOAST ACORN', 'ACORN MAPLE', 'WK VA HARBOR ACORN', 'WK VA SOUP ACORN'];
export const SUBTEAMS = ['BARREL', 'SCARLET 1', 'SCARLET Banner 1', 'SCARLET Banner 2', 'ICC0', 'MUH8', 'APPLE', 'APPLE 1', 'APPLE 2', 'APPLE STORM', 'PASTA WK VA HARBOR ACORN', 'PASTA WK FARM FROST ACORN', 'MAPLE', 'CANVAS'];
export const LABELS = ['Applying Model', 'Applying Region', 'BTR number'];
export const GROUPS = ['CANOE VOYAGE', 'WHEAT VOYAGE', 'COIN CLOCK', 'FROST GLACIER', 'CARBON NEEDLE TRICYCLE'];
export const TECH_SPECS = [
  '53P_75YJHQ02 Flannel Chimney, Amber Quartz(Cedar)_O8(XL+ANT) ORCHID-Piano_Voyage Fable_Grass',
  '60L 27UY54 Voyage Fable_Watermelon',
  '92YK-UL79I VN3341 64.1o58.3h3.9he (Woolen CHAIR Sugar)',
  '371D2-NW-Q96T Yt OP68264-02 4X 8O WI46289IVH#26',
];
export const SITES = ['COCOA', 'CANVAS', 'RABBIT', 'YARN', 'BORDER'];

/* Deskripsi part & aturan pencocokan (dari "Part Description (Rule)" TO-BE) */
export const BOM_ROWS = [
  { part: '626-214B', desc: 'CANOE WHEAT VOYAGE' },
  { part: '391-316J', desc: 'BUTTON VOYAGE' },
  { part: '480-485G', desc: 'QUARTZ CAMEL' },
  { part: '5841HAW770R', desc: 'TRICYCLE SHRIMP' },
  { part: '2729KD8708T', desc: 'CARBON NEEDLE THIMBLE' },
  { part: '4723PY6549P', desc: 'EAGLE' },
  { part: '5583PE2872H', desc: 'CAMEL VOYAGE' },
  { part: '5834IHN746V', desc: 'SUNDIAL' },
  { part: '1744DXQ226A', desc: 'CANOE JAM' },
  { part: '2748KP3075Q', desc: 'TRICYCLE SHRIMP GARLIC' },
];
export const RULES = [
  { pattern: '*CANOE*', category: 'Box' },
  { pattern: '*BUTTON VOYAGE*', category: 'Packing' },
  { pattern: '*CARBON*NEEDLE*THIMBLE*', category: 'Packing' },
  { pattern: '*QUARTZ*', category: 'Manual' },
  { pattern: '*TRICYCLE SHRIMP*', category: 'Label' },
  { pattern: '*CAMEL*', category: 'Label' },
];

export const person = (i) => PEOPLE[i % PEOPLE.length];
export const initials = (name) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
