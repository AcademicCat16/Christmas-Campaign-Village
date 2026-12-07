/** FICTIONAL demo data — invented students and businesses. Never loaded in live mode, never sent to Supabase. */
import type { VillageGroup } from '../lib/types.ts'

/** Demo scenarios: which presentation day the demo pretends it is. Tuesday is the default. */
export type DemoScenario = 'tuesday' | 'friday'
export const SCENARIO_DAY: Record<DemoScenario, string> = { tuesday: '2026-12-08', friday: '2026-12-11' }

export const DEMO_SESSIONS = [
  { id: 'tue-01', courseCode: 'MKTG 2241-01', day: '2026-12-08', label: 'Tuesday · MKTG 2241-01', rawStatus: 'open' as const },
  { id: 'tue-02', courseCode: 'MKTG 2241-02', day: '2026-12-08', label: 'Tuesday · MKTG 2241-02', rawStatus: 'open' as const },
  { id: 'fri-01', courseCode: 'MKTG 2241-01', day: '2026-12-11', label: 'Friday · MKTG 2241-01', rawStatus: 'closed' as const },
  { id: 'fri-02', courseCode: 'MKTG 2241-02', day: '2026-12-11', label: 'Friday · MKTG 2241-02', rawStatus: 'closed' as const },
]

type G = Omit<VillageGroup, 'courseCode' | 'logo'> & { sessionId: string }
const g = (sessionId: string, sec: string, number: number, order: number, client: string, category: string, description: string, style: string): G =>
  ({ sessionId, id: `2241-${sec}-g${number}`, number, order, client, category, description, style })

export const DEMO_GROUPS: (G & { courseCode: string; logo: null })[] = [
  g('tue-01', '01', 4, 1, 'Juniper & Pine Bakehouse', 'Bakery', 'A fictional village bakery known for gingerbread and cinnamon twists.', 'bakery'),
  g('tue-01', '01', 3, 2, 'Lantern Lane Tea Room', 'Tea room', 'A fictional tea room serving spiced chai and winter teas by the fire.', 'teahouse'),
  g('tue-01', '01', 6, 3, 'Hollyberry Boutique', 'Fashion boutique', 'A fictional boutique of cozy knits, scarves and handmade jewelry.', 'boutique'),
  g('tue-02', '02', 4, 1, 'Snowcap Surf Shack', 'Family restaurant', 'A fictional beach-town diner that keeps its doors open all winter.', 'inn'),
  g('tue-02', '02', 1, 2, 'Evergreen Hearth Café', 'Café', 'A fictional café famous for peppermint mochas and fireside tables.', 'cafe'),
  g('tue-02', '02', 2, 3, 'Northstar Skin Studio', 'Skin-care studio', 'A fictional skin-care studio offering winter facials.', 'clinic'),
  g('tue-02', '02', 5, 4, 'Fresh Start Kitchen', 'Healthy café', 'A fictional café with smoothie bowls and seasonal soups.', 'tudor'),
  g('fri-01', '01', 1, 1, 'Silver Bell Gift Emporium', 'Gift shop', 'A fictional Victorian gift shop of ornaments and music boxes.', 'victorian'),
  g('fri-01', '01', 2, 2, 'Spin Cycle Studio', 'Fitness studio', 'A fictional indoor-cycling studio with candle-lit holiday rides.', 'studio'),
  g('fri-01', '01', 7, 3, 'Maple Crossing Market', 'Market & café', 'A fictional corner market with cider, cocoa and local goods.', 'market'),
  g('fri-02', '02', 3, 1, 'Village Corner Grocer', 'Neighborhood grocer', 'A fictional brick-front grocer with a sandwich counter.', 'brick'),
  g('fri-02', '02', 6, 2, 'Golden Broth Noodle House', 'Noodle restaurant', 'A fictional noodle house with steaming bowls of ramen.', 'chalet'),
  g('fri-02', '02', 7, 3, 'Groove Records', 'Record store', 'A fictional record store with a listening corner and holiday vinyl.', 'records'),
  g('fri-02', '02', 8, 4, "Nonna's Hearth Pizzeria", 'Pizzeria', 'A fictional wood-fired pizzeria with a glowing brick oven.', 'pizzeria'),
].map((x) => ({ ...x, courseCode: `MKTG 2241-${x.id.slice(5, 7)}`, logo: null }))

const FIRST = ['Holly', 'Nick', 'Ivy', 'Noel', 'Carol', 'Jasper', 'Gwen', 'Felix', 'Clara', 'Rudy', 'Stella', 'Kris', 'Belle', 'Theo', 'Joy', 'Miles',
  'Hazel', 'Oliver', 'Wren', 'Silas', 'Poppy', 'Emmett', 'Mae', 'Arlo', 'June', 'Finn', 'Opal', 'Hugo', 'Daisy', 'Otto', 'Ruby', 'Leo', 'Iris', 'Gus', 'Nora', 'Abe']
const LAST = ['Winters', 'Frost', 'Chandler', 'Evergreen', 'Snow', 'Holloway', 'Pine', 'Garland', 'Bell', 'Sterling', 'Hearth', 'Maple', 'Cocoa', 'Spruce',
  'Lantern', 'Gingerly', 'Starling', 'Mistletoe', 'Cranberry', 'Birch', 'Northcott', 'Fireside', 'Sleighton', 'Tinsel', 'Candlewick', 'Plum', 'Juniper',
  'Merriweather', 'Holly', 'Glover', 'Kringle', 'Woolsey', 'Hazelton', 'Wreath', 'Nutmeg', 'Clove']

export interface DemoStudent { id: string; course: string; first: string; last: string; groupId: string | null }
export const DEMO_STUDENTS: DemoStudent[] = (() => {
  const out: DemoStudent[] = []
  let i = 0
  const add = (course: string, groupId: string | null) => { out.push({ id: `demo-${String(i + 1).padStart(3, '0')}`, course, first: FIRST[i % FIRST.length], last: LAST[i % LAST.length], groupId }); i++ }
  for (let k = 0; k < 8; k++) add('MKTG 1101', null)
  for (const n of [1, 2, 3, 4, 6, 7]) for (let k = 0; k < 2; k++) add('MKTG 2241-01', `2241-01-g${n}`)
  for (let n = 1; n <= 8; n++) for (let k = 0; k < 2; k++) add('MKTG 2241-02', `2241-02-g${n}`)
  return out
})()
