/** The ten-question festival evaluation (five categories × two questions). Scale: 1 = lowest, 100 = highest. 0 = unanswered. */
export interface Question { id: number; text: string; low: string; high: string }
export interface Category { key: CategoryKey; title: string; icon: string; questions: [Question, Question] }
export type CategoryKey = 'creative' | 'delivery' | 'potential' | 'slides' | 'strategy'

export const CATEGORIES: Category[] = [
  { key: 'creative', title: 'Creative Impact', icon: '✶', questions: [
    { id: 1, text: 'How creative was their campaign?', low: 'Not creative at all', high: 'Extremely creative' },
    { id: 2, text: 'Would their content catch your attention on social media?', low: "I'd scroll past", high: "I'd definitely stop and watch!" },
  ] },
  { key: 'delivery', title: 'Presentation & Delivery', icon: '♪', questions: [
    { id: 3, text: 'How clearly did the team explain their ideas?', low: 'Very unclear', high: 'Extremely clear' },
    { id: 4, text: 'How engaging was their presentation?', low: 'Not engaging at all', high: 'Extremely engaging' },
  ] },
  { key: 'potential', title: 'Real-World Potential', icon: '⌂', questions: [
    { id: 5, text: 'How realistic was their campaign for the client?', low: 'Not realistic at all', high: 'Extremely realistic' },
    { id: 6, text: 'How likely is their campaign to help the business succeed?', low: 'Very unlikely', high: 'Very likely' },
  ] },
  { key: 'slides', title: 'Slide Deck & Visuals', icon: '▣', questions: [
    { id: 7, text: 'How visually appealing were their slides?', low: 'Not appealing at all', high: 'Extremely appealing' },
    { id: 8, text: 'How easy were their slides to understand?', low: 'Very difficult', high: 'Extremely easy' },
  ] },
  { key: 'strategy', title: 'Strategy & Results', icon: '◎', questions: [
    { id: 9, text: 'How well did their campaign fit the target audience?', low: 'Very poorly', high: 'Extremely well' },
    { id: 10, text: 'How convincing was their evidence of campaign performance?', low: 'Not convincing at all', high: 'Extremely convincing' },
  ] },
]
export const QUESTIONS: Question[] = CATEGORIES.flatMap((c) => c.questions)

export const isValidRating = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 100
export const answeredCount = (r: number[]) => r.filter(isValidRating).length
export const isComplete = (r: number[]) => r.length === 10 && r.every(isValidRating)
