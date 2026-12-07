import { Present } from '../village/Scenery.tsx'

const STEPS: [string, string][] = [
  ['Choose today’s presentation session', 'On the home page, pick the entrance for today’s date and class. Locked entrances open on their presentation day.'],
  ['Select your class and your name', 'Your Festival Pass asks which class you are from, then your name. Confirm it is really you.'],
  ['Visit the house of the group presenting', 'Each house is one team. Its sign shows the group number and the client.'],
  ['Answer all ten evaluation questions', 'Move each slider from 1 (lowest) to 100 (highest). Zero means not answered yet.'],
  ['Submit your evaluation', 'Wait for the confirmation. A wreath appears on the door when the server has saved it.'],
  ['Repeat for the other eligible groups', 'Visit each house as its team presents. Your own team’s house is view-only.'],
  ['Visit the Christmas tree and rank the teams', 'Place each campaign on a present — the largest present is 1st place.'],
  ['Return Friday at 6 PM to open the awards', 'Seven award presents are unwrapped together on Friday, December 11, 6:00 PM ET: four People’s Choice Awards (one per presentation session) and three Grand Awards across both Digital Marketing classes. The awards are recognition honors only.'],
]

export function StudentGuide() {
  return (
    <div className="guide">
      <header className="guide-head">
        <a href="#/" className="btn ghost small">← Village entrances</a>
        <h1 className="title">Student Guide</h1>
        <p className="subtitle">Eight steps through the Christmas Campaign Village</p>
      </header>
      <ol className="guide-steps">
        {STEPS.map(([t, d], i) => (
          <li key={t}>
            <svg viewBox="-40 -76 80 80" aria-hidden="true" className="step-gift"><Present x={0} y={0} w={54} h={44} color={['#b3263a', '#1f4d36', '#13223f', '#6e1b2b'][i % 4]} ribbon="#f2cf6b" /><text x={0} y={-14} textAnchor="middle" fontSize="22" fill="#fff" fontWeight="700">{i + 1}</text></svg>
            <div><h2>{t}</h2><p>{d}</p></div>
          </li>
        ))}
      </ol>
      <section className="guide-rules" aria-labelledby="rules-h">
        <h2 id="rules-h">Good to know</h2>
        <ul>
          <li><strong>You cannot evaluate or rank your own group.</strong> Your team’s house says “Your Team”.</li>
          <li><strong>Guests are welcome.</strong> If you visit another class’s session, your participation is recorded for possible extra credit.</li>
          <li><strong>Zero means unanswered.</strong> Every question needs a number from 1 to 100.</li>
          <li><strong>Wait for the confirmation</strong> before closing the window or moving on.</li>
          <li><strong>Choose only your own name.</strong> Never select someone else’s name.</li>
          <li><strong>Evaluate only presentations you attended.</strong></li>
          <li>Need it simpler? Use <em>List view</em> in the village — everything works there too.</li>
        </ul>
      </section>
    </div>
  )
}
