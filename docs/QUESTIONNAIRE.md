# Questionnaire

Ten questions in five categories, asked for every eligible presenting group. Source: `src/lib/questions.ts`.

## Scale

Each question is a slider from **0 to 100** with a matching number box.

- **0 = not answered yet.** Every slider starts at 0. The form cannot be submitted while any question is 0.
- **1–100 = a valid answer.** 1 is the lowest rating, 100 the highest. Only whole numbers are accepted.
- The server rejects anything else (`smallint check (q between 1 and 100)` plus validation in `submit_evaluation`).

## Questions

| # | Category | Question | 1 | 100 |
|---|---|---|---|---|
| Q1 | Creative Impact | How creative was their campaign? | Not creative at all | Extremely creative |
| Q2 | Creative Impact | Would their content catch your attention on social media? | I'd scroll past | I'd definitely stop and watch! |
| Q3 | Presentation & Delivery | How clearly did the team explain their ideas? | Very unclear | Extremely clear |
| Q4 | Presentation & Delivery | How engaging was their presentation? | Not engaging at all | Extremely engaging |
| Q5 | Real-World Potential | How realistic was their campaign for the client? | Not realistic at all | Extremely realistic |
| Q6 | Real-World Potential | How likely is their campaign to help the business succeed? | Very unlikely | Very likely |
| Q7 | Slide Deck & Visuals | How visually appealing were their slides? | Not appealing at all | Extremely appealing |
| Q8 | Slide Deck & Visuals | How easy were their slides to understand? | Very difficult | Extremely easy |
| Q9 | Strategy & Results | How well did their campaign fit the target audience? | Very poorly | Extremely well |
| Q10 | Strategy & Results | How convincing was their evidence of campaign performance? | Not convincing at all | Extremely convincing |

## Form behaviour

- One category per page (two questions), then a **Review** page listing all ten answers before submitting.
- Keyboard: arrow keys move a slider by 1, Page Up/Down by larger steps, Home/End jump to the ends of the scale
  (Home = 0, i.e. unanswered). The number box accepts typing.
- Drafts are kept in the browser while the form is open; nothing reaches the server until **Submit**.
- After submitting, the building is marked “Evaluated”. The same browser may revise the answers while the session
  is open (the server keeps the original submission time and counts edits).
- Time spent is recorded only as a data-quality signal; it never invalidates an answer.
