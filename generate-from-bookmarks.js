#!/usr/bin/env node
// Reads x-bookmarks.jsonl, clusters by topic via GPT-4o, writes stories.json
// Output: exactly 4 stories matching the clean schema (no embeds, no afterParagraph)

import { readFileSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'

const BOOKMARKS_PATH = join(homedir(), 'life/Sources/x-bookmarks.jsonl')
const STORIES_PATH = join(import.meta.dirname, 'stories.json')
const DAYS = parseInt(process.argv[2] || '14')
const OPENAI_API_KEY = process.env.OPENAI_API_KEY

if (!OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY not set')
  process.exit(1)
}

// -- Load recent bookmarks --

const cutoff = Date.now() - DAYS * 86400000
const lines = readFileSync(BOOKMARKS_PATH, 'utf-8').trim().split('\n')
const bookmarks = []

for (const line of lines) {
  try {
    const d = JSON.parse(line)
    const dt = new Date(d.createdAt).getTime()
    if (isNaN(dt) || dt < cutoff) continue
    if (!d.text || d.text.length < 20) continue

    // Skip bookmarks that are just a URL with no real content
    const stripped = d.text.replace(/https?:\/\/\S+/g, '').trim()
    if (stripped.length < 10) continue

    const media = d.media || []

    // Image selection: prefer photos, skip video thumbnails
    let imageUrl = null
    const photo = media.find(m => m.type === 'photo' && m.url && !m.url.includes('amplify_video_thumb'))
    if (photo) {
      imageUrl = photo.url
    } else {
      // Fall back to other media but still skip amplify_video_thumb
      const other = media.find(m => m.url && !m.url.includes('amplify_video_thumb'))
      if (other) imageUrl = other.url
    }

    bookmarks.push({
      id: d.id,
      author: d.author?.username || '?',
      authorName: d.author?.name || d.author?.username || '?',
      text: d.text.slice(0, 600),
      likes: d.likeCount || 0,
      retweets: d.retweetCount || 0,
      date: d.createdAt,
      url: d.url || `https://x.com/${d.author?.username}/status/${d.id}`,
      imageUrl,
    })
  } catch {}
}

bookmarks.sort((a, b) => b.likes - a.likes)

// Deduplicate by media URL
const seenMedia = new Set()
const deduped = []
for (const b of bookmarks) {
  if (b.imageUrl && seenMedia.has(b.imageUrl)) continue
  if (b.imageUrl) seenMedia.add(b.imageUrl)
  deduped.push(b)
}

const top = deduped.slice(0, 40)

console.log(`Found ${bookmarks.length} bookmarks in last ${DAYS} days, using top ${top.length}`)

// -- Build bookmark reference for the LLM --

const bookmarkRef = top.map((b, i) => {
  let entry = `[${i + 1}] @${b.author} "${b.authorName}" (${b.likes}♥) — ${b.text}`
  if (b.imageUrl) entry += `\n    IMAGE: ${b.imageUrl}`
  entry += `\n    URL: ${b.url}`
  return entry
}).join('\n\n')

// -- Prompt --

const prompt = `You are a sharp, opinionated tech reporter writing for a personal broadsheet newspaper. Your beat: the X/Twitter bookmarks of a tech executive. Find the stories in the noise — connect dots, identify trends, write insider dispatches.

EXAMPLE of the quality I expect (this is a fictional example, do NOT copy it — match the TONE):

"Karpathy's autoresearch repo hit 28,000 likes in 48 hours — not because the code is complex (it's 630 lines), but because it makes a mass bet legible. The bet: that a single GPU running five-minute training loops in a git repo, with an agent deciding what to try next, will outperform a team of grad students within the year.

Chris Worsey pointed the same loop at financial markets. 378 iterations later, his agents were debating macro rates and commodity plays, using Sharpe ratios as the loss function. The setup is almost parodically simple — prompts as weights, returns as gradients — but the results are apparently real enough that he's trading on them.

What's striking isn't any single project. It's the speed at which 'autoresearch' went from Karpathy's side experiment to a pattern with a name, a community, and derivatives. Varun Mathur generalized it into a domain-agnostic swarm within a week. Tobi Lütke built a QMD researcher variant before going to bed. The loop is simple enough that anyone can fork it, specific enough that the forks are useful."

Notice: specific numbers, named people, concrete details, opinions, short paragraphs, no filler sentences.

BOOKMARKS (sorted by engagement, most popular first):
${bookmarkRef}

Write a JSON array of EXACTLY 4 stories with this structure:

1. LEAD STORY (column: "lead", section: pick from TECHNOLOGY/BUSINESS/CULTURE/SCIENCE)
   - 5-7 paragraphs of rich, analytical prose
   - MUST have heroImage set to one of the IMAGE URLs from the bookmarks used (pick the best photo)
   - MUST have heroCaption (describe the image + credit @handle)
   - MUST have pullQuote (punchiest 1-2 sentence excerpt from a tweet, with attribution)
   - MUST have 2-5 sources

2. SECONDARY STORY (column: "secondary", section: pick appropriately)
   - 3-4 paragraphs
   - heroImage optional but preferred if a good photo is available
   - MUST have pullQuote
   - MUST have 2-5 sources

3. BRIEFING SIDEBAR (column: "sidebar", section: "BRIEFING", headline: something like "What We're Bookmarking")
   - Flowing prose covering 4-5 bookmarks that didn't fit the main stories
   - 2-3 paragraphs, weaving multiple items together
   - No pullQuote required
   - sources: list all handles covered

4. DATA SIDEBAR (column: "sidebar", section: "DATA", headline: "The Number")
   - 1-2 paragraphs about one striking statistic or number from the bookmarks
   - No pullQuote required
   - sources: 1-2 handles

SCHEMA for each story:
{
  "headline": "Declarative Punchy Headline",
  "subhead": "One-sentence elaboration with context",
  "byline": "From the bookmarks desk",
  "body": "paragraph 1...\\n\\nparagraph 2...",
  "section": "TECHNOLOGY",
  "column": "lead|secondary|sidebar",
  "heroImage": "https://pbs.twimg.com/..." or null,
  "heroCaption": "Description. @handle" or null,
  "pullQuote": {"text": "Actual quoted words.", "attribution": "@handle"} or null,
  "sources": [{"handle": "karpathy", "url": "https://x.com/karpathy/status/123"}]
}

CRITICAL RULES:
- NEVER reuse the same bookmark across stories. Each bookmark appears in at most one story.
- NEVER reuse the same media URL across stories.
- heroImage must be an actual IMAGE URL from the bookmarks (starting with https://pbs.twimg.com/ or similar). NEVER invent URLs.
- pullQuote.text must be actual human words from a tweet. Never a URL. Never invented.
- Lead MUST have a heroImage. If no bookmark has a good image, use the best available.
- Skip any bookmark whose text is just a URL.
- Headlines are declarative and punchy: "Agents Learn to Research Themselves" not "The Rise of AI Agents"
- Lead with insights, not attributions. Bad: "@karpathy shared..." Good: "The autoresearch paradigm crystallized when..."
- Weave @handles naturally into sentences
- No emoji, no markdown, no bullet points in body text
- sources array: each entry has "handle" (no @) and "url" (the tweet URL)

WRITING QUALITY — THIS IS THE MOST IMPORTANT RULE:
Write like a senior NYT tech reporter with 20 years of experience, not like a content mill. Every sentence must earn its place. Specifically:

BANNED PHRASES (using any of these is a failure):
- "The implications are profound" or any variant of "profound implications"
- "As the [X] landscape continues to evolve"
- "exemplifies the potential" / "showcases the power"
- "revolutionize the way" / "transform the way"
- "breaking down barriers"
- "democratize access"
- "paradigm shift" (unless quoting someone)
- "game-changer" / "groundbreaking" / "cutting-edge"
- "In today's rapidly evolving"
- "It remains to be seen"
- "across various domains"
- "paving the way for"
- "the future of [X]" as a sentence ender
- Any sentence that could appear in a corporate press release

INSTEAD:
- Be SPECIFIC. Name the person, the repo, the star count, the technique. "Karpathy's repo hit 28,000 stars in 48 hours" not "it gained significant traction."
- Have an OPINION. "This is elegant but fragile" not "this presents both opportunities and challenges."
- Use CONCRETE DETAILS from the tweets. Quote actual numbers, actual words, actual projects.
- Write SHORT paragraphs. 2-4 sentences max. Newspaper paragraphs are tight.
- End stories with a sharp observation, not a vague gesture at the future.
- If you catch yourself writing a sentence that says nothing specific, delete it.
- NEVER end a story with a vague forward-looking sentence. End with a sharp, specific observation or a witty line. Bad: "As companies continue to explore autonomous operations, Paperclip's feature set positions it as a critical tool." Good: "Whether Paperclip survives contact with real payroll is another question."
- The DATA/Number sidebar must use a DIFFERENT fact than the other stories. Don't repeat star counts or metrics already covered.
- Every paragraph must contain at least one specific fact: a name, a number, a project name, or a direct quote.

Output ONLY valid JSON. No markdown fences, no commentary.`

async function generate() {
  console.log('Generating stories via GPT-4o...')

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.8,
      max_tokens: 6000,
    }),
  })

  const data = await res.json()
  if (!res.ok) {
    console.error('OpenAI error:', data.error?.message)
    process.exit(1)
  }

  let content = data.choices[0].message.content.trim()
  content = content.replace(/^```json?\n?/, '').replace(/\n?```$/, '')

  const stories = JSON.parse(content)

  // -- Validate output --
  if (!Array.isArray(stories) || stories.length !== 4) {
    console.error(`Expected 4 stories, got ${stories?.length}`)
    process.exit(1)
  }

  const requiredFields = ['headline', 'subhead', 'byline', 'body', 'section', 'column', 'sources']
  for (const story of stories) {
    for (const field of requiredFields) {
      if (!(field in story)) {
        console.error(`Story "${story.headline}" missing field: ${field}`)
      }
    }
    // Ensure nullable fields exist even if null
    if (!('heroImage' in story)) story.heroImage = null
    if (!('heroCaption' in story)) story.heroCaption = null
    if (!('pullQuote' in story)) story.pullQuote = null

    // Normalize sources to {handle, url} format
    if (Array.isArray(story.sources)) {
      story.sources = story.sources.map(s => {
        if (typeof s === 'string') {
          const handle = s.replace(/^@/, '')
          return { handle, url: `https://x.com/${handle}` }
        }
        if (s.handle) s.handle = s.handle.replace(/^@/, '')
        return s
      })
    }
  }

  // Validate lead has heroImage
  const lead = stories.find(s => s.column === 'lead')
  if (lead && !lead.heroImage) {
    console.warn('WARNING: Lead story has no heroImage')
  }

  // Slop detection
  const slopPatterns = [
    /implications are profound/i,
    /landscape continues to evolve/i,
    /exemplifies the potential/i,
    /showcases the power/i,
    /revolutionize the way/i,
    /transform the way/i,
    /breaking down barriers/i,
    /democratize access/i,
    /game.changer/i,
    /groundbreaking/i,
    /cutting.edge/i,
    /rapidly evolving/i,
    /it remains to be seen/i,
    /across various domains/i,
    /paving the way/i,
    /the future of \w+ is/i,
    /is likely to continue growing/i,
    /positions it as a critical/i,
    /underscores the/i,
    /highlights a broader trend/i,
    /is not merely a testament/i,
    /the next generation of/i,
  ]

  let slopCount = 0
  for (const story of stories) {
    for (const pattern of slopPatterns) {
      const match = story.body.match(pattern)
      if (match) {
        console.warn(`⚠️  SLOP in "${story.headline}": "${match[0]}"`)
        slopCount++
      }
    }
  }
  if (slopCount > 0) {
    console.warn(`\n⚠️  ${slopCount} slop phrases detected. Consider regenerating.`)
  }

  writeFileSync(STORIES_PATH, JSON.stringify(stories, null, 2) + '\n')
  console.log(`Wrote ${stories.length} stories to stories.json`)

  for (const s of stories) {
    const srcCount = s.sources?.length || 0
    const hasImage = s.heroImage ? '🖼' : '  '
    const hasPQ = s.pullQuote ? 'PQ' : '  '
    console.log(`  [${s.column.padEnd(9)}] ${hasImage} ${hasPQ} ${s.headline} (${srcCount} sources)`)
  }
}

generate().catch(e => {
  console.error(e)
  process.exit(1)
})
