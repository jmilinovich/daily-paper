import {
  prepareWithSegments,
  layout,
  layoutWithLines,
} from '@chenglou/pretext'
import stories from './stories.json'

// These MUST match the CSS in style.css exactly
const FONTS = {
  lead:      { font: '14.5px "Libre Baskerville", serif', lineHeight: 23, cols: 2, cssClass: 'body-lead' },
  secondary: { font: '13.5px "Libre Baskerville", serif', lineHeight: 21, cols: 2, cssClass: 'body-secondary' },
  tertiary:  { font: '13px "Libre Baskerville", serif', lineHeight: 20, cols: 1, cssClass: 'body-tertiary' },
  sidebar:   { font: '12px "Libre Baskerville", serif', lineHeight: 18, cols: 1, cssClass: 'body-sidebar' },
}

const COL_GAP = 18
const MIN_COL_WIDTH = 200

function getColCount(desiredCols, availableWidth) {
  let cols = desiredCols
  while (cols > 1) {
    const gaps = (cols - 1) * COL_GAP
    if ((availableWidth - gaps) / cols >= MIN_COL_WIDTH) break
    cols--
  }
  return cols
}

function formatDate() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  })
}

function el(tag, cls, text) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}

// ── Masthead ──

function buildMasthead() {
  const mast = el('header', 'masthead')
  mast.appendChild(el('h1', 'masthead-title', 'The Daily Paper'))
  mast.appendChild(el('div', 'masthead-subtitle', 'Curated from bookmarks \u00b7 Laid out by Pretext'))
  const rule = el('div', 'masthead-rule')
  rule.appendChild(el('span', null, formatDate()))
  rule.appendChild(el('span', 'dot', '\u2022'))
  rule.appendChild(el('span', null, 'San Francisco'))
  rule.appendChild(el('span', 'dot', '\u2022'))
  rule.appendChild(el('span', null, 'Vol. I, No. 1'))
  mast.appendChild(rule)
  return mast
}

// ── Embed card (inline tweet quote with image) ──

function buildEmbed(embed) {
  const card = el('a', 'embed-card')
  card.href = embed.tweetUrl
  card.target = '_blank'
  card.rel = 'noopener'

  // If there's an image, show it
  if (embed.imageUrl) {
    const imgWrap = el('div', 'embed-image')
    const img = document.createElement('img')
    img.src = embed.imageUrl
    img.alt = ''
    img.loading = 'lazy'
    imgWrap.appendChild(img)
    card.appendChild(imgWrap)
  }

  const body = el('div', 'embed-body')

  // Pull quote
  const quote = el('blockquote', 'embed-quote', embed.pullQuote)
  body.appendChild(quote)

  // Attribution line
  const attr = el('div', 'embed-attr')
  const name = el('span', 'embed-author', embed.authorName)
  const handle = el('span', 'embed-handle', `@${embed.author}`)
  const likes = el('span', 'embed-likes', `${formatNum(embed.likes)} \u2665`)
  attr.appendChild(name)
  attr.appendChild(handle)
  attr.appendChild(likes)
  body.appendChild(attr)

  card.appendChild(body)
  return card
}

function formatNum(n) {
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k'
  return String(n)
}

// ── Pretext multi-column body (for stories without embeds) ──

function renderMultiColBody(container, story, config) {
  const availableWidth = container.offsetWidth
  if (availableWidth <= 0) return

  const numCols = getColCount(config.cols, availableWidth)
  const paragraphs = story.body.split('\n\n').map(p => p.trim()).filter(Boolean)

  if (numCols === 1) {
    container.innerHTML = ''
    for (let pi = 0; pi < paragraphs.length; pi++) {
      const p = el('p', `pretext-justified ${config.cssClass}`)
      if (pi > 0) p.style.textIndent = '1.5em'
      if (story.column === 'lead' && pi === 0) {
        p.appendChild(el('span', 'drop-cap', paragraphs[pi][0]))
        p.appendChild(document.createTextNode(paragraphs[pi].slice(1)))
      } else {
        p.textContent = paragraphs[pi]
      }
      container.appendChild(p)
    }
    return
  }

  const totalGaps = (numCols - 1) * COL_GAP
  const colWidth = Math.floor((availableWidth - totalGaps) / numCols)
  const allLines = []

  for (let pi = 0; pi < paragraphs.length; pi++) {
    const prepared = prepareWithSegments(paragraphs[pi], config.font)
    const result = layoutWithLines(prepared, colWidth, config.lineHeight)
    for (let li = 0; li < result.lines.length; li++) {
      allLines.push({
        text: result.lines[li].text,
        paraIndex: pi,
        isLastLineOfPara: li === result.lines.length - 1,
      })
    }
  }

  const totalLines = allLines.length
  const targetPerCol = totalLines / numCols
  const breakPoints = [0]
  let cursor = 0
  for (let c = 0; c < numCols - 1; c++) {
    const ideal = Math.round(targetPerCol * (c + 1))
    let best = ideal
    for (let offset = 0; offset <= 3; offset++) {
      for (const d of [offset, -offset]) {
        const idx = ideal + d
        if (idx > cursor && idx < totalLines && allLines[idx - 1]?.isLastLineOfPara) {
          best = idx; break
        }
      }
      if (best !== ideal) break
    }
    breakPoints.push(Math.min(best, totalLines))
    cursor = best
  }
  breakPoints.push(totalLines)

  const wrapper = el('div', 'columns-wrapper')
  for (let c = 0; c < numCols; c++) {
    if (c > 0) wrapper.appendChild(el('div', 'col-rule-line'))
    const colDiv = el('div', 'text-column')
    const start = breakPoints[c], end = breakPoints[c + 1]
    if (start >= allLines.length) { wrapper.appendChild(colDiv); continue }

    let currentParaIdx = allLines[start].paraIndex
    let currentTexts = []
    let isFirstInCol = true

    const flush = (isFirst) => {
      if (!currentTexts.length) return
      const pText = currentTexts.join('').trim()
      if (!pText) return
      const p = el('p', `pretext-justified ${config.cssClass}`)
      if (story.column === 'lead' && c === 0 && isFirst && currentParaIdx === 0) {
        p.appendChild(el('span', 'drop-cap', pText[0]))
        p.appendChild(document.createTextNode(pText.slice(1)))
      } else {
        if (!isFirst) p.style.textIndent = '1.5em'
        p.textContent = pText
      }
      colDiv.appendChild(p)
    }

    for (let i = start; i < end; i++) {
      const line = allLines[i]
      if (line.paraIndex !== currentParaIdx) {
        flush(isFirstInCol); isFirstInCol = false
        currentParaIdx = line.paraIndex; currentTexts = []
      }
      currentTexts.push(line.text)
    }
    flush(isFirstInCol)
    wrapper.appendChild(colDiv)
  }

  container.innerHTML = ''
  container.appendChild(wrapper)
}

// ── Build story with interleaved embeds ──

function buildStory(story) {
  const article = el('article', 'story')
  const embeds = story.embeds || []
  const hasEmbeds = embeds.length > 0

  if (story.section) article.appendChild(el('div', 'story-section', story.section))
  article.appendChild(el('h2', `story-headline ${story.column}`, story.headline))
  if (story.subhead) article.appendChild(el('div', `story-subhead ${story.column}`, story.subhead))
  if (story.byline) article.appendChild(el('div', 'story-byline', story.byline))
  article.appendChild(el('div', 'story-rule'))

  // Hero image: use the first embed's image if it has one (for lead/secondary)
  if ((story.column === 'lead' || story.column === 'secondary') && embeds.length > 0) {
    const heroEmbed = embeds.find(e => e.imageUrl)
    if (heroEmbed) {
      const figure = el('figure', `story-image story-image-${story.column}`)
      const img = document.createElement('img')
      img.src = heroEmbed.imageUrl
      img.alt = heroEmbed.pullQuote || ''
      img.loading = 'lazy'
      figure.appendChild(img)
      const cap = el('figcaption', 'story-image-caption')
      cap.textContent = `${heroEmbed.authorName} (@${heroEmbed.author})`
      figure.appendChild(cap)
      article.appendChild(figure)
    }
  }

  if (hasEmbeds) {
    // Render body with interleaved embeds (single-column flow)
    const config = FONTS[story.column] || FONTS.sidebar
    const paragraphs = story.body.split('\n\n').map(p => p.trim()).filter(Boolean)

    // Build embed index: afterParagraph -> [embeds]
    const embedsByPara = {}
    for (const emb of embeds) {
      // Skip the hero embed (already shown as main image)
      if (story.column === 'lead' || story.column === 'secondary') {
        const heroEmbed = embeds.find(e => e.imageUrl)
        if (emb === heroEmbed && emb.afterParagraph === 0) continue
      }
      const key = emb.afterParagraph ?? 0
      if (!embedsByPara[key]) embedsByPara[key] = []
      embedsByPara[key].push(emb)
    }

    for (let pi = 0; pi < paragraphs.length; pi++) {
      const p = el('p', `pretext-justified ${config.cssClass}`)
      if (story.column === 'lead' && pi === 0) {
        p.appendChild(el('span', 'drop-cap', paragraphs[pi][0]))
        p.appendChild(document.createTextNode(paragraphs[pi].slice(1)))
      } else if (pi > 0) {
        p.style.textIndent = '1.5em'
        p.textContent = paragraphs[pi]
      } else {
        p.textContent = paragraphs[pi]
      }
      article.appendChild(p)

      // Insert embeds after this paragraph
      if (embedsByPara[pi]) {
        for (const emb of embedsByPara[pi]) {
          article.appendChild(buildEmbed(emb))
        }
      }
    }

    // Any embeds after the last paragraph
    const maxPara = paragraphs.length
    for (let i = maxPara; i < maxPara + 10; i++) {
      if (embedsByPara[i]) {
        for (const emb of embedsByPara[i]) {
          article.appendChild(buildEmbed(emb))
        }
      }
    }

    return { article, bodyEl: null }
  }

  // No embeds: use multi-column Pretext layout
  const bodyEl = el('div', 'story-text-container')
  const config = FONTS[story.column] || FONTS.sidebar
  bodyEl._lazyRender = () => renderMultiColBody(bodyEl, story, config)
  article.appendChild(bodyEl)
  return { article, bodyEl }
}

// ── Compose ──

function compose() {
  const paper = document.getElementById('paper')
  paper.innerHTML = ''

  paper.appendChild(buildMasthead())
  paper.appendChild(el('div', 'section-divider thick'))

  const lead = stories.find(s => s.column === 'lead')
  const secondary = stories.find(s => s.column === 'secondary')
  const tertiary = stories.find(s => s.column === 'tertiary')
  const sidebars = stories.filter(s => s.column === 'sidebar')
  const lazyRenderers = []

  if (lead) {
    const { article, bodyEl } = buildStory(lead)
    paper.appendChild(article)
    if (bodyEl) lazyRenderers.push(bodyEl)
    paper.appendChild(el('div', 'section-divider'))
  }

  if (secondary || sidebars.length) {
    const row = el('div', 'middle-row')

    if (secondary) {
      const wrap = el('div', 'middle-main')
      const { article, bodyEl } = buildStory(secondary)
      wrap.appendChild(article)
      row.appendChild(wrap)
      if (bodyEl) lazyRenderers.push(bodyEl)
    }

    if (secondary && sidebars.length) row.appendChild(el('div', 'col-rule-line'))

    if (sidebars.length) {
      const sideWrap = el('div', 'middle-side')
      for (let i = 0; i < sidebars.length; i++) {
        if (i > 0) sideWrap.appendChild(el('div', 'section-divider'))
        const { article, bodyEl } = buildStory(sidebars[i])
        sideWrap.appendChild(article)
        if (bodyEl) lazyRenderers.push(bodyEl)
      }
      row.appendChild(sideWrap)
    }

    paper.appendChild(row)
    paper.appendChild(el('div', 'section-divider'))
  }

  if (tertiary) {
    const { article, bodyEl } = buildStory(tertiary)
    paper.appendChild(article)
    if (bodyEl) lazyRenderers.push(bodyEl)
  }

  paper.appendChild(el('div', 'section-divider thick'))
  const footer = el('div', 'paper-footer')
  footer.innerHTML = 'Composed with <em>Pretext</em> &middot; Curated by John Milinovich'
  paper.appendChild(footer)

  requestAnimationFrame(() => {
    for (const r of lazyRenderers) {
      if (r._lazyRender) r._lazyRender()
    }
  })
}

compose()

let timer
window.addEventListener('resize', () => {
  clearTimeout(timer)
  timer = setTimeout(compose, 200)
})
