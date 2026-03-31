#!/usr/bin/env node
// Reads x-bookmarks.jsonl, clusters by topic via OpenAI, writes stories.json
// Stories include embedded quotes, tweet links, and images from the actual bookmarks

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
    const dt_str = d.createdAt
    let dt
    try {
      dt = new Date(dt_str).getTime()
    } catch {
      continue
    }
    if (dt > cutoff && d.text && d.text.length > 20) {
      const media = d.media || []
      const imageUrl = media.find(m => m.type === 'photo')?.url
        || media.find(m => m.type === 'video')?.url  // video thumbnail
        || media.find(m => m.type === 'animated_gif')?.url
        || null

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
        quotedText: d.quotedTweet?.text?.slice(0, 300) || null,
      })
    }
  } catch {}
}

bookmarks.sort((a, b) => b.likes - a.likes)

// Deduplicate bookmarks sharing the same media (e.g. same video retweeted by multiple people)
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
  let entry = `[${i + 1}] @${b.author} "${b.authorName}" (${b.likes}\u2665) [ID:${b.id}]: ${b.text}`
  if (b.imageUrl) entry += `\n  [HAS IMAGE]`
  if (b.quotedText) entry += `\n  QT: ${b.quotedText}`
  return entry
}).join('\n\n')

// -- Build lookup map --
const bookmarkMap = {}
for (const b of top) {
  bookmarkMap[b.id] = b
}

const prompt = `You are a sharp tech reporter writing for a personal broadsheet newspaper. Your beat: the X/Twitter bookmarks of a tech executive. Your job is to find the stories in the noise — connect dots, identify trends, and write pieces that feel like insider dispatches.

BOOKMARKS (sorted by engagement):
${bookmarkRef}

Write a JSON array of exactly 6 stories. Each story MUST include an "embeds" array — these are direct references to specific bookmarks that should appear as visual quotes/cards within the story. The embeds make the paper feel alive and sourced.

STRUCTURE:

1. LEAD (column: "lead") — 5-7 paragraphs, the biggest trend. MUST have 3-4 embeds.
2. SECONDARY (column: "secondary") — 3-5 paragraphs. 2-3 embeds.
3. TERTIARY (column: "tertiary") — 3-4 paragraphs. 1-2 embeds.
4. SIDEBAR (column: "sidebar") — 1-2 paragraphs, a tight observation. 1 embed.
5. SIDEBAR "What We're Bookmarking" (column: "sidebar", section: "BRIEFING") — Flowing prose covering 4-5 bookmarks that didn't fit elsewhere. 3-4 embeds.
6. SIDEBAR "The Number" (column: "sidebar", section: "DATA") — One striking number from the bookmarks. 0-1 embed.

CRITICAL RULES:
- NEVER use the same bookmark ID in more than one story. Each bookmark can only appear once across all stories.
- NEVER repeat the same theme or quote across stories. Each story must cover distinct ground.
- Prefer bookmarks marked [HAS IMAGE] for embeds — images make the paper visual.
- Pull quotes should be the punchiest 1-2 sentences, not bland summaries.
- NEVER use a bookmark whose text is just a URL (e.g. "https://t.co/...") — these have no quotable content.
- Every pullQuote must be actual human-written text, never a URL.

EMBED FORMAT — each embed in the "embeds" array is:
{
  "bookmarkId": "[the ID from the bookmark]",
  "pullQuote": "[a punchy 1-2 sentence excerpt from the tweet to display as a pull quote]",
  "afterParagraph": [0-based index of which paragraph the embed appears after]
}

WRITING RULES:
- Write like the NYT tech section meets The Economist. Authoritative, witty, opinionated.
- Lead with insights, not attributions. Bad: "@karpathy shared..." Good: "The autoresearch paradigm crystallized this month when Karpathy packaged his loop into a standalone repo..."
- Weave @handles naturally into the narrative
- Headlines: declarative and punchy. "Agents Learn to Research Themselves" not "The Rise of AI Agents"
- No emoji, no markdown, no bullet points in story bodies
- Paragraph breaks as \\n\\n in JSON strings
- Pick embeds that are the most visual, quotable, or high-engagement
- For the BRIEFING sidebar, each mentioned bookmark should be an embed

Output ONLY valid JSON, no fences:
[
  {
    "headline": "...",
    "subhead": "...",
    "byline": "From the bookmarks desk",
    "body": "...",
    "section": "...",
    "column": "lead|secondary|tertiary|sidebar",
    "sources": ["@handle1"],
    "embeds": [
      {"bookmarkId": "...", "pullQuote": "...", "afterParagraph": 0}
    ]
  }
]`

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

  // Hydrate embeds with actual bookmark data (images, URLs, author info)
  for (const story of stories) {
    if (!story.embeds) story.embeds = []
    story.embeds = story.embeds.map(embed => {
      const bm = bookmarkMap[embed.bookmarkId]
      if (!bm) return null
      return {
        ...embed,
        author: bm.author,
        authorName: bm.authorName,
        tweetUrl: bm.url,
        imageUrl: bm.imageUrl,
        likes: bm.likes,
        fullText: bm.text.slice(0, 280),
      }
    }).filter(Boolean)
  }

  writeFileSync(STORIES_PATH, JSON.stringify(stories, null, 2) + '\n')
  console.log(`Wrote ${stories.length} stories to stories.json`)

  let totalEmbeds = 0
  let embedsWithImages = 0
  for (const s of stories) {
    const imgs = s.embeds.filter(e => e.imageUrl).length
    totalEmbeds += s.embeds.length
    embedsWithImages += imgs
    console.log(`  [${s.column}] ${s.headline} (${s.embeds.length} embeds, ${imgs} with images)`)
  }
  console.log(`\nTotal: ${totalEmbeds} embeds, ${embedsWithImages} with images`)
}

generate().catch(e => {
  console.error(e)
  process.exit(1)
})
