# The Daily Paper

![The Daily Paper — desktop view](assets/hero-desktop.png)

### your bookmarks, typeset.

Turn your X bookmarks into a daily broadsheet newspaper. Pretext computes every line break and column split in pure math — no DOM, no reflow. GPT-4o clusters the bookmarks into stories. An automated verifier checks the layout before you see it.

**One command:**

```bash
node generate-from-bookmarks.js 30   # last 30 days of bookmarks → newspaper
```

## How this started

I bookmarked [a tweet](https://x.com/SagarSiwach14/status/2038588654625722876) showing a newspaper layout built with [Pretext](https://github.com/chenglou/pretext) — Cheng Lou's new library that measures text without the DOM. Everyone was building flashy demos with it: dragons breathing fire through text, particles reshaping paragraphs, letters falling off tilted phones.

I wanted to build the boring thing. The thing Pretext was actually designed for: real multi-column text layout, computed mathematically, reflowing instantly on resize. A newspaper.

Then I pointed it at my own X bookmarks and it became genuinely useful. Every morning, the last two weeks of bookmarks get clustered into stories, typeset in three justified columns with pull quotes and drop caps, and deployed. A personal front page.

## What Pretext does here

Pretext replaces the part of newspaper layout that browsers can't do: predicting how text flows across columns without rendering it first.

```
prepareWithSegments(text, font)    →  measures every word via canvas
layoutWithLines(prepared, width)   →  computes exact line breaks
```

The layout engine:
1. Splits each story's body into paragraphs
2. Measures every paragraph at the column width using Pretext
3. Builds a flat array of lines with paragraph tracking
4. Distributes lines across 3 columns, preferring paragraph-boundary breaks within ±3 lines of the ideal split point
5. Splits the body at the midpoint for the pull quote, re-measures both halves independently
6. CSS handles justification and hyphens — Pretext handles the math

The result: columns that balance to within a few lines of each other, a pull quote that never orphans a paragraph, and instant reflow when the window resizes (Pretext re-measures in ~0.09ms for 500 texts).

![Mobile view](assets/hero-mobile.png)

## The content pipeline

The hard part isn't layout — it's getting GPT-4o to write like a journalist instead of a press release.

```bash
node generate-from-bookmarks.js 30
```

This reads `x-bookmarks.jsonl`, takes the top 40 by engagement, and sends them to GPT-4o with:

- A **few-shot example** showing the exact tone (specific numbers, named people, sharp opinions)
- A **banned phrases list** — 22 patterns like "the implications are profound," "as the landscape continues to evolve," "positions it as a critical tool"
- Rules: every paragraph must contain a specific fact, never end with a vague forward-looking sentence

After generation, a **regex scanner** checks the output against the banned list. If any slop is detected, it warns:

```
⚠️  SLOP in "The Number": "underscores the"
⚠️  1 slop phrases detected. Consider regenerating.
```

The output is 4 stories:

| Story | Columns | Pull quote | Hero image |
|-------|---------|------------|------------|
| Lead | 3 | yes | yes |
| Secondary | 2 | yes | optional |
| Briefing sidebar | 1 | no | no |
| "The Number" sidebar | 1 | no | no |

## The quality verifier

```bash
node verify.js
```

10 automated checks via Puppeteer:

```
✅ 1. Hierarchy: lead=34px, secondary=22px, delta=12px — PASS
✅ 2. Density: no gaps > 80px — PASS
✅ 3. Readability: body=14.5px, 10 columns — PASS
✅ 4. Hero image: img height=260px, caption present — PASS
✅ 5. Pull quote: size=18px, font="Playfair Display" — PASS
✅ 6. Sources: 4 stories, 4 with sources — PASS
✅ 7. Typography: Playfair/Baskerville/Inconsolata confirmed — PASS
✅ 8. Mobile: scrollWidth=390px, fits — PASS
⚠️  9. No jank: no jank detected (skipped 2 external images) — PASS
✅ 10. Newspaper feel: screenshots saved — PASS
```

The verifier checks visual hierarchy (headline sizes), density (no dead whitespace), readability (font sizes and column widths), typography (correct font families), responsive fit, and captures 2x screenshots for review. Deploy only happens after 10/10.

## Quick start

```bash
git clone https://github.com/jmilinovich/daily-paper
cd daily-paper
npm install

# Set your OpenAI key for story generation
export OPENAI_API_KEY=sk-...

# Point at your bookmarks (JSONL format — one tweet per line)
# Default path: ~/life/Sources/x-bookmarks.jsonl
# Edit BOOKMARKS_PATH in generate-from-bookmarks.js to change

# Generate stories from last 30 days
node generate-from-bookmarks.js 30

# Preview
npx vite --port 5177
open http://localhost:5177

# Verify quality
node verify.js

# Deploy
npx vite build
npx vercel --prod
```

## Bookmark format

Each line of your JSONL file should have:

```json
{
  "id": "2038588654625722876",
  "text": "The full tweet text...",
  "createdAt": "Mon Mar 30 12:06:25 +0000 2026",
  "author": { "username": "handle", "name": "Display Name" },
  "likeCount": 658,
  "retweetCount": 50,
  "media": [{ "type": "photo", "url": "https://pbs.twimg.com/..." }],
  "url": "https://x.com/handle/status/2038588654625722876"
}
```

## Stack

- **[Pretext](https://github.com/chenglou/pretext)** — text measurement and column layout
- **[Vite](https://vite.dev)** — dev server and build
- **[Puppeteer](https://pptr.dev)** — quality verification
- **OpenAI GPT-4o** — story generation
- **Vanilla JS/CSS** — no framework

Typography: [Playfair Display](https://fonts.google.com/specimen/Playfair+Display) (headlines, pull quotes), [Libre Baskerville](https://fonts.google.com/specimen/Libre+Baskerville) (body), [Inconsolata](https://fonts.google.com/specimen/Inconsolata) (labels, captions, sources).

## Credits

- [Cheng Lou](https://x.com/_chenglou) for Pretext — the library that makes this possible
- [Sagar Siwach's newspaper demo](https://x.com/SagarSiwach14/status/2038588654625722876) that inspired this project
- Built with [Claude Code](https://claude.ai/code)

## License

MIT
