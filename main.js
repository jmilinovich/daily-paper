import {
  prepareWithSegments,
  layoutWithLines,
} from '@chenglou/pretext'
import stories from './stories.json'

// ── Config ──

const FONTS = {
  lead:      { font: '14.5px "Libre Baskerville", serif', lineHeight: 23, cols: 3, cssClass: 'body-lead' },
  secondary: { font: '13.5px "Libre Baskerville", serif', lineHeight: 21, cols: 2, cssClass: 'body-secondary' },
  sidebar:   { font: '12px "Libre Baskerville", serif',   lineHeight: 18, cols: 1, cssClass: 'body-sidebar' },
}

const COL_GAP = 18
const MIN_COL_WIDTH = 200

function getColCount(desiredCols, availableWidth) {
  let cols = desiredCols
  while (cols > 1) {
    if ((availableWidth - (cols - 1) * COL_GAP) / cols >= MIN_COL_WIDTH) break
    cols--
  }
  return cols
}

// ── Helpers ──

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

// ── Pull quote block ──

function buildPullQuote(pq) {
  const wrap = el('div', 'pull-quote')
  wrap.appendChild(el('div', 'pull-quote-text', pq.text))
  wrap.appendChild(el('div', 'pull-quote-attribution', '\u2014 ' + pq.attribution))
  return wrap
}

// ── Sources line ──

function buildSources(sources) {
  const div = el('div', 'story-sources')
  div.appendChild(document.createTextNode('Sources: '))
  for (let i = 0; i < sources.length; i++) {
    if (i > 0) div.appendChild(document.createTextNode(' \u00b7 '))
    const a = document.createElement('a')
    a.href = sources[i].url
    a.target = '_blank'
    a.rel = 'noopener'
    const handle = sources[i].handle
    a.textContent = handle.startsWith('@') ? handle : '@' + handle
    div.appendChild(a)
  }
  return div
}

// ── Hero image ──

function buildHero(story) {
  const figure = el('figure', `story-hero ${story.column}`)
  const img = document.createElement('img')
  img.src = story.heroImage
  img.alt = ''
  img.loading = 'lazy'
  figure.appendChild(img)
  if (story.heroCaption) {
    figure.appendChild(el('figcaption', 'story-hero-caption', story.heroCaption))
  }
  return figure
}

// ── Pretext multi-column body ──
// Returns a DOM element (or fragment) with the columnar text.
// If pullQuote is provided on the story, the body is split at the midpoint
// with the pull quote rendered as a full-width block between halves.

function renderMultiColBody(container, story, config) {
  const availableWidth = container.offsetWidth
  if (availableWidth <= 0) return

  const numCols = getColCount(config.cols, availableWidth)
  const paragraphs = story.body.split('\n\n').map(p => p.trim()).filter(Boolean)

  // Determine if we split for pull quote
  const hasPQ = story.pullQuote && numCols > 1
  let firstHalf = paragraphs
  let secondHalf = []
  if (hasPQ) {
    const mid = Math.ceil(paragraphs.length / 2)
    firstHalf = paragraphs.slice(0, mid)
    secondHalf = paragraphs.slice(mid)
  }

  container.innerHTML = ''

  // Render a set of paragraphs into columns
  const renderChunk = (paras, isFirst) => {
    if (numCols === 1) {
      for (let pi = 0; pi < paras.length; pi++) {
        const p = el('p', `pretext-justified ${config.cssClass}`)
        if (story.column === 'lead' && isFirst && pi === 0) {
          p.appendChild(el('span', 'drop-cap', paras[pi][0]))
          p.appendChild(document.createTextNode(paras[pi].slice(1)))
        } else {
          if (pi > 0) p.style.textIndent = '1.5em'
          p.textContent = paras[pi]
        }
        container.appendChild(p)
      }
      return
    }

    const totalGaps = (numCols - 1) * COL_GAP
    const colWidth = Math.floor((availableWidth - totalGaps) / numCols)
    const allLines = []

    for (let pi = 0; pi < paras.length; pi++) {
      const prepared = prepareWithSegments(paras[pi], config.font)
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

      const flush = (isFirstP) => {
        if (!currentTexts.length) return
        const pText = currentTexts.join('').trim()
        if (!pText) return
        const p = el('p', `pretext-justified ${config.cssClass}`)
        if (story.column === 'lead' && c === 0 && isFirstP && isFirst && currentParaIdx === 0) {
          p.appendChild(el('span', 'drop-cap', pText[0]))
          p.appendChild(document.createTextNode(pText.slice(1)))
        } else {
          if (!isFirstP) p.style.textIndent = '1.5em'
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

    container.appendChild(wrapper)
  }

  renderChunk(firstHalf, true)
  if (hasPQ) {
    container.appendChild(buildPullQuote(story.pullQuote))
    renderChunk(secondHalf, false)
  }
}

// ── Build story ──

function buildStory(story) {
  const article = el('article', 'story')

  if (story.section) article.appendChild(el('div', 'story-section', story.section))
  article.appendChild(el('h2', `story-headline ${story.column}`, story.headline))
  if (story.subhead) article.appendChild(el('div', `story-subhead ${story.column}`, story.subhead))
  if (story.byline) article.appendChild(el('div', 'story-byline', story.byline))
  article.appendChild(el('div', 'story-rule'))

  // Hero image
  if (story.heroImage && (story.column === 'lead' || story.column === 'secondary')) {
    article.appendChild(buildHero(story))
  }

  // Body text
  const config = FONTS[story.column] || FONTS.sidebar

  if (story.column === 'sidebar') {
    // Sidebar: single-column, no Pretext
    const paragraphs = story.body.split('\n\n').map(p => p.trim()).filter(Boolean)
    for (let pi = 0; pi < paragraphs.length; pi++) {
      const p = el('p', `pretext-justified ${config.cssClass}`)
      if (pi > 0) p.style.textIndent = '1.5em'
      p.textContent = paragraphs[pi]
      article.appendChild(p)
    }

    if (story.sources && story.sources.length) {
      article.appendChild(buildSources(story.sources))
    }
    return { article, bodyEl: null }
  }

  // Multi-column body with lazy Pretext rendering
  const bodyEl = el('div', 'story-text-container')
  bodyEl._lazyRender = () => renderMultiColBody(bodyEl, story, config)
  article.appendChild(bodyEl)

  if (story.sources && story.sources.length) {
    article.appendChild(buildSources(story.sources))
  }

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
  const sidebars = stories.filter(s => s.column === 'sidebar')
  const lazyRenderers = []

  // Lead story — full width
  if (lead) {
    const { article, bodyEl } = buildStory(lead)
    paper.appendChild(article)
    if (bodyEl) lazyRenderers.push(bodyEl)
    paper.appendChild(el('div', 'section-divider'))
  }

  // Middle row: secondary (2fr) | rule | sidebar(s) (1fr)
  if (secondary || sidebars.length) {
    const row = el('div', 'middle-row')

    if (secondary) {
      const wrap = el('div', 'middle-main')
      const { article, bodyEl } = buildStory(secondary)
      wrap.appendChild(article)
      row.appendChild(wrap)
      if (bodyEl) lazyRenderers.push(bodyEl)
    }

    if (secondary && sidebars.length) {
      row.appendChild(el('div', 'col-rule-vert'))
    }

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
  }

  paper.appendChild(el('div', 'section-divider thick'))
  const footer = el('div', 'paper-footer')
  footer.innerHTML = 'Composed with <em>Pretext</em>'
  paper.appendChild(footer)

  // Lazy render after DOM is laid out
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
