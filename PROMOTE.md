# Promoting The Daily Paper

## What It Is Now

A personal daily newspaper generated from your X bookmarks. Pretext handles all text measurement — 3-column justified body with balanced line distribution, pull quotes splitting the flow, drop caps on the lead. Content pipeline clusters bookmarks via GPT-4o with anti-slop detection, writes in sharp newspaper prose. 10/10 on automated quality verifier. Deployed at https://daily-paper-theta.vercel.app.

Key differentiators from other Pretext demos:
- **Not a toy** — an actual useful thing (your bookmarks as a newspaper)
- **Uses Pretext for the "boring" use case** Den Odell wrote about — height prediction, column balancing, line distribution — not flashy animations
- **Full content pipeline** — bookmarks → GPT-4o clustering → newspaper rendering → deploy
- **Pull quotes** split the body at midpoint with Pretext re-measuring both halves
- **Quality verification** — automated Puppeteer checks for hierarchy, density, typography, responsiveness
- **Open source** — public GitHub repo for maximum reach and stars

## The Hook

Everyone built flashy Pretext demos — dragons, particles, animations. You built the thing Pretext was *actually designed for*: a real newspaper layout engine that measures text mathematically and flows it across columns. The "boring" use case is the real one.

## GitHub Strategy (get stars)

The repo needs to be optimized for discovery and stars:

1. **README.md** — the star-getter. Must include:
   - Hero screenshot (desktop + mobile side by side)
   - One-line pitch: "A personal daily newspaper generated from your X bookmarks, laid out by Pretext"
   - "How it works" section with the architecture diagram (bookmarks → GPT-4o → Pretext → newspaper)
   - Live demo link prominently placed
   - Quick start instructions (clone, npm install, set OPENAI_API_KEY, run)
   - Feature list: Pretext multi-column layout, pull quotes, drop caps, anti-slop detection, automated quality verifier
   - Screenshot gallery showing responsive reflow
   - Credit @_chenglou and Pretext

2. **Repo name**: `daily-paper` — clean, memorable

3. **Topics/tags**: `pretext`, `newspaper`, `typography`, `text-layout`, `ai`, `bookmarks`

4. **Submit to**:
   - Pretext's community showcase (if they have one)
   - awesome-pretext list (if it exists)
   - Hacker News as "Show HN"
   - r/SideProject, r/webdev, r/reactjs

## The Tweet

**Option A — Quote tweet @_chenglou's original Pretext announcement:**

> Built a daily newspaper from my X bookmarks using Pretext.
>
> 3-column justified text, pull quotes, drop caps — all measured mathematically. Zero DOM reads. Resize and every column rebalances instantly.
>
> GPT-4o clusters the bookmarks into stories. Automated quality checks verify the layout.
>
> [video] [github link]

**Option B — Standalone (broader reach):**

> I turned my X bookmarks into a daily broadsheet newspaper.
>
> @_chenglou's Pretext computes every line break and column split in pure math — no DOM, no reflow. Pull quotes split the body at the midpoint and both halves re-measure. Drop cap on the lead.
>
> Content pipeline: bookmarks → GPT-4o → newspaper.
> Open source: [github link]
>
> [video]

**Option C — Short, let the video do the work:**

> My X bookmarks → a daily newspaper.
>
> Layout: @_chenglou's Pretext (zero DOM measurement)
> Content: GPT-4o with anti-slop detection
> Quality: automated Puppeteer verifier
>
> [video] [github link]

Go with **B** — specific, technical, tags Cheng Lou, includes GitHub link for stars.

## The Video (~15-20 seconds)

1. **Open shot** (2-3 sec) — full desktop newspaper at 1200px. Masthead, hero image, 3-column lead story visible.
2. **Slow scroll** (5-6 sec) — scroll through the lead story showing justified columns, the pull quote with thin rules, the sources line. Continue to the secondary story and sidebar.
3. **The money shot** (5-6 sec) — slowly drag browser window narrower. Columns reflow 3→2→1 as Pretext recalculates in real time. Middle row unstacks.
4. **End on mobile** (2-3 sec) — clean single-column layout, everything readable.

**How to record:** Cmd+Shift+5 → "Record Selected Portion" → select browser. Export MP4. Keep under 30 seconds for autoplay.

## Timing

Pretext was announced March 28. The wave is still building but cooling. Post ASAP — Monday morning 8-10am PT is peak tech Twitter engagement.

## Tags & Mentions

- **@_chenglou** — mandatory. He's been RTing Pretext builders.
- **@SagarSiwach14** — the newspaper layout tweet that started this.
- No hashtag spam.

## Reply Thread (if it gets traction)

1. "How it works: Pretext's `layoutWithLines()` computes line breaks at the exact column width. I distribute lines across 3 columns, preferring paragraph boundary breaks. Pull quotes split the body at the midpoint — both halves get re-measured independently."

2. "The content pipeline reads X bookmarks from a local JSONL, sends the top 40 to GPT-4o with a banned-phrases list and few-shot example. Post-generation regex scanner catches any AI slop. Regenerates until clean."

3. "I also wrote an automated quality verifier — 10 Puppeteer checks: visual hierarchy, density, readability, pull quote presence, source links, typography, mobile fit, and jank detection. Ships with the repo."

4. "Built with Claude Code using parallel sub-agents in worktrees: one for the content pipeline, one for the frontend, one for the verifier. Merged and verified autonomously."

5. "Open source — star the repo if this is useful: [github link]"

## Before You Post

- [ ] Create GitHub repo: `gh repo create daily-paper --public --source=. --push`
- [ ] Write README.md with hero screenshot, architecture, quickstart
- [ ] Verify deploy is current: `node generate-from-bookmarks.js 30 && npx vite build && npx vercel --prod`
- [ ] Run verifier: `node verify.js` — confirm 10/10
- [ ] Record screen capture video
- [ ] Test live link on phone
- [ ] Add OG meta tags for link preview

## Cross-Posting

- **Hacker News** — "Show HN: A daily newspaper laid out by Pretext, generated from X bookmarks" with GitHub link
- **Reddit** — r/SideProject, r/webdev, r/reactjs — link to GitHub
- **Bluesky** — dev community, less competition
- **Product Hunt** — if you want to go bigger (might be overkill for a side project)
