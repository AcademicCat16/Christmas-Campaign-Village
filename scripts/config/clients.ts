/**
 * Client information for the 14 presenting groups (public business information only — no student data).
 * Source: Group Presentation Schedule.txt (primary for names) + each group's latest submission (descriptions).
 * MANUAL OVERRIDE: MKTG2241-02 Group 8 = "Cosetta Pizzeria" (instructor, Mission 01) — the submission on file is for a
 * different business (OHSELLA) and is not used for this group's description.
 */
export type BuildingStyle = 'cafe' | 'bakery' | 'boutique' | 'pizzeria' | 'tudor' | 'brick' | 'inn' | 'market' | 'victorian' | 'chalet' | 'clinic' | 'records' | 'teahouse' | 'studio'

export interface ClientInfo {
  section: '01' | '02'; group: number; scheduleLabel: string; name: string; category: string; description: string
  style: BuildingStyle; source: string; override?: string
}

export const CLIENTS: ClientInfo[] = [
  { section: '01', group: 1, scheduleLabel: 'Joe Joe Coffee and Acai', name: 'Joe Joe Coffee & Acai', category: 'Café — coffee & açaí',
    description: 'Locally owned café on Post Road in Fairfield serving coffee and açaí.', style: 'cafe', source: 'Group 1 submission, pp. 1, 3' },
  { section: '01', group: 2, scheduleLabel: 'R1de', name: 'R1DE', category: 'Fitness studio',
    description: 'Fitness studio offering classes, with student pricing for Fairfield students.', style: 'studio', source: 'Group 2 submission, pp. 1, 3' },
  { section: '01', group: 3, scheduleLabel: 'The Whale Tea', name: 'The Whale Tea', category: 'Boba tea & ice cream shop',
    description: 'Ice cream and boba tea shop with fruity, creamy and slushie drinks.', style: 'teahouse', source: 'Group 3 submission, p. 3' },
  { section: '01', group: 4, scheduleLabel: 'Saugatuck Sweets', name: 'Saugatuck Sweets', category: 'Sweets shop',
    description: 'Sweet shop seeking more in-store visits from Fairfield students and local families.', style: 'bakery', source: 'Group 4 submission, p. 3' },
  { section: '01', group: 6, scheduleLabel: 'Wendy and June', name: 'Wendy & June', category: 'Fashion & lifestyle boutique',
    description: 'Wendy and 10th of June — two brands in one shared space: fashion, jewelry, florals and lifestyle.', style: 'boutique', source: 'Group 6 submission, p. 2' },
  { section: '01', group: 7, scheduleLabel: 'Candlewood Market', name: 'Candlewood Market', category: 'Café & market',
    description: 'Local café and market in Fairfield with smoothies, juices, breakfast, lunch, ice cream and local products.', style: 'market', source: 'Group 7 submission, p. 2' },
  { section: '02', group: 1, scheduleLabel: 'Hope and Joy', name: 'Hope & Joy', category: 'Retail boutique',
    description: 'Boutique offering clothing, accessories, gifts, home décor and party supplies, with custom embroidery.', style: 'victorian', source: 'Group 1 submission, p. 2' },
  { section: '02', group: 2, scheduleLabel: 'Nicholsmd', name: 'NicholsMD of Fairfield', category: 'Dermatology practice',
    description: 'Boutique dermatology practice offering medical and cosmetic skin care.', style: 'clinic', source: 'Group 2 submission, pp. 1–2' },
  { section: '02', group: 3, scheduleLabel: 'Corner Market', name: 'The Corner Market', category: 'Market, café & sandwich shop',
    description: 'Neighborhood market, café and sandwich shop in Greenfield Hill, Fairfield.', style: 'brick', source: 'Group 3 submission, p. 2' },
  { section: '02', group: 4, scheduleLabel: 'Reefshack', name: 'Reef Shack', category: 'Family restaurant',
    description: 'Family restaurant on Reef Road in Fairfield, serving breakfast through dinner.', style: 'inn', source: 'Group 4 submission, p. 2' },
  { section: '02', group: 5, scheduleLabel: 'Clean Slate', name: 'Clean Slate', category: 'Café',
    description: 'Local Fairfield café with coffee, specialty drinks and healthy food options.', style: 'tudor', source: 'Group 5 submission, p. 3' },
  { section: '02', group: 6, scheduleLabel: 'Mecha Noodle Bar', name: 'Mecha Noodle Bar', category: 'Noodle restaurant',
    description: 'Asian comfort food, including ramen and pho, on Post Road in Fairfield.', style: 'chalet', source: 'Group 6 submission, p. 2' },
  { section: '02', group: 7, scheduleLabel: 'Vinyl Street', name: 'Vinyl Street', category: 'Record store',
    description: 'Local Fairfield record store (est. 2016) with new and used vinyl.', style: 'records', source: 'Group 7 submission, p. 3' },
  { section: '02', group: 8, scheduleLabel: 'Cosetta', name: 'Cosetta Pizzeria', category: 'Pizzeria',
    description: 'Pizzeria — client details to be confirmed by the instructor.', style: 'pizzeria', source: 'Instructor manual override',
    override: 'Instructor override: client is Cosetta Pizzeria (schedule says "Cosetta"; the submission on file describes OHSELLA).' },
]

/**
 * Confirmed name aliases are NOT stored here: they contain real student names. They live in the git-ignored
 * private/confirmed_aliases.json ({ "aliases": [{ section, first, last, aliasFirst, aliasLast, note }] }) and are
 * loaded by scripts/import-data.ts. Only entries listed there are ever merged — there is no fuzzy matching.
 */

export const SESSIONS = [
  { id: 'tue-01', day: 'tue' as const, section: '01' as const, date: '2026-12-08', label: 'Tuesday · MKTG 2241-01' },
  { id: 'tue-02', day: 'tue' as const, section: '02' as const, date: '2026-12-08', label: 'Tuesday · MKTG 2241-02' },
  { id: 'fri-01', day: 'fri' as const, section: '01' as const, date: '2026-12-11', label: 'Friday · MKTG 2241-01' },
  { id: 'fri-02', day: 'fri' as const, section: '02' as const, date: '2026-12-11', label: 'Friday · MKTG 2241-02' },
]
