#!/usr/bin/env node
// Reads x-bookmarks.jsonl, clusters by topic via OpenAI, writes stories.json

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
    if (dt > cutoff && d.text && d.text.length > 20) {
      bookmarks.push({
        author: d.author?.username || '?',
        authorName: d.author?.name || d.author?.username || '?',
        text: d.text.slice(0, 500),
        likes: d.likeCount || 0,
        retweets: d.retweetCount || 0,
        replies: d.replyCount || 0,
        date: d.createdAt,
        id: d.id,
        quotedText: d.quotedTweet?.text?.slice(0, 200) || null,
      })
    }
  } catch {}
}

bookmarks.sort((a, b) => b.likes - a.likes)
const top = bookmarks.slice(0, 40)

console.log(`Found ${bookmarks.length} bookmarks in last ${DAYS} days, using top ${top.length}`)

// -- Ask OpenAI to cluster and write newspaper stories --

const prompt = `You are the editor-in-chief of a personal broadsheet newspaper for a tech executive. Your voice is like the best of the NYT technology section crossed with The Economist — authoritative, witty, opinionated. You don't just report what happened; you connect the dots, identify the trend beneath the surface, and tell the reader why it matters.

Given these X/Twitter bookmarks from the reader's recent saves (sorted by engagement), cluster them into themes and write full newspaper stories.

BOOKMARKS:
${top.map((b, i) => `[${i + 1}] @${b.author} (${b.likes}\u2665, ${b.retweets}RT): ${b.text}${b.quotedText ? `\n  QT: ${b.quotedText}` : ''}`).join('\n\n')}

Write a JSON array of exactly 6 stories:

1. **LEAD** (column: "lead") — The biggest theme. 5-7 paragraphs. This is the front-page story that synthesizes the most significant pattern across multiple bookmarks. Go deep. Name people, quote tweets, connect dots. This should feel like a 500-word feature.

2. **SECONDARY** (column: "secondary") — A strong second story. 3-5 paragraphs. Different theme from the lead.

3. **TERTIARY** (column: "tertiary") — A third angle. 3-4 paragraphs. Could be design, culture, or a counter-narrative.

4. **SIDEBAR 1** (column: "sidebar") — A short topical piece. 1-2 paragraphs. Could be an observation, a hot take, or a mini-profile.

5. **SIDEBAR 2: "What We're Bookmarking"** (column: "sidebar", section: "BRIEFING") — A curated list of 4-5 notable bookmarks that didn't fit in the main stories. Write as flowing prose, not bullet points. Mention each @handle and what they shared.

6. **SIDEBAR 3: "The Number"** (column: "sidebar", section: "DATA") — Pick the most striking statistic or number from the bookmarks and write a 1-2 sentence sidebar around it.

Writing rules:
- Write like a journalist, not a summarizer. Don't say "X shared" or "Y announced" as sentence openers — vary your construction. Lead with the insight, not the attribution.
- Weave @handles into sentences naturally: "The autoresearch paradigm, first packaged by Andrej Karpathy and quickly generalized by @varun_mathur into a domain-agnostic swarm, has..."
- Headlines: declarative, punchy, newspaper-style. "Agents Learn to Do Their Own Research" not "The Rise of AI Research Agents"
- Subheads: one line, italic feel, adds context the headline doesn't
- Body paragraphs separated by \\n\\n (literal in JSON)
- No emoji, no markdown, no bullet points in story bodies
- The tone should make the reader feel like an insider who sees the pattern before the crowd does

Output ONLY valid JSON array, no markdown fences, no commentary:
[
  {
    "headline": "...",
    "subhead": "...",
    "byline": "From the bookmarks desk",
    "body": "...",
    "section": "TECHNOLOGY|DESIGN|AI|TOOLS|CULTURE|EDITORIAL|BRIEFING|DATA",
    "column": "lead|secondary|tertiary|sidebar",
    "sources": ["@handle1", "@handle2"]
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
  writeFileSync(STORIES_PATH, JSON.stringify(stories, null, 2) + '\n')
  console.log(`Wrote ${stories.length} stories to stories.json`)

  for (const s of stories) {
    console.log(`  [${s.column}] ${s.headline}`)
    if (s.sources) console.log(`    sources: ${s.sources.join(', ')}`)
  }
}

generate().catch(e => {
  console.error(e)
  process.exit(1)
})
