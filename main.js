import {
  prepareWithSegments,
  layout,
  layoutWithLines,
} from '@chenglou/pretext'
import stories from './stories.json'

// These MUST match the CSS in style.css exactly
const FONTS = {
  lead:      { font: '14.5px "Libre Baskerville", serif', lineHeight: 23, cols: 3, cssClass: 'body-lead' },
  secondary: { font: '13.5px "Libre Baskerville", serif', lineHeight: 21, cols: 2, cssClass: 'body-secondary' },
  tertiary:  { font: '13px "Libre Baskerville", serif', lineHeight: 20, cols: 2, cssClass: 'body-tertiary' },
  sidebar:   { font: '12px "Libre Baskerville", serif', lineHeight: 18, cols: 1, cssClass: 'body-sidebar' },
}

const COL_GAP = 18 // matches .columns-wrapper gap
const MIN_COL_WIDTH = 200 // px — below this, reduce column count

// Responsive: clamp column count based on available width
function getColCount(desiredCols, availableWidth) {
  let cols = desiredCols
  while (cols > 1) {
    const gaps = (cols - 1) * COL_GAP
    const colW = (availableWidth - gaps) / cols
    if (colW >= MIN_COL_WIDTH) break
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
  mast.appendChild(el('div', 'masthead-subtitle', 'Curated by hand \u00b7 Laid out by Pretext'))
  const rule = el('div', 'masthead-rule')
  rule.appendChild(el('span', null, formatDate()))
  rule.appendChild(el('span', 'dot', '\u2022'))
  rule.appendChild(el('span', null, 'San Francisco'))
  rule.appendChild(el('span', 'dot', '\u2022'))
  rule.appendChild(el('span', null, 'Vol. I, No. 1'))
  mast.appendChild(rule)
  return mast
}

// ── Core: Pretext-powered column balancing with line-level distribution ──
//
// 1. Split body into paragraphs
// 2. Use Pretext layoutWithLines() on each paragraph at column width
// 3. Build a flat list of { text, paraIndex, isLastLineOfPara }
// 4. Distribute lines evenly across columns
// 5. Reconstruct paragraphs per column and render as justified DOM text

function renderStoryBody(story) {
  const config = FONTS[story.column] || FONTS.sidebar
  const container = el('div', 'story-text-container')

  container._lazyRender = function () {
    const availableWidth = container.offsetWidth
    if (availableWidth <= 0) return

    const numCols = getColCount(config.cols, availableWidth)
    if (numCols === 1) {
      renderSingleColumn(container, story, config)
      return
    }

    const totalGaps = (numCols - 1) * COL_GAP
    const colWidth = Math.floor((availableWidth - totalGaps) / numCols)

    const paragraphs = story.body.split('\n\n').map(p => p.trim()).filter(Boolean)

    // Build flat line array with paragraph tracking
    const allLines = [] // { text, paraIndex, isLast }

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

    // Distribute lines evenly — use balanced partitioning
    // Prefer breaking at paragraph boundaries when close to target
    const totalLines = allLines.length
    const targetPerCol = totalLines / numCols

    // Smart column breaks: try to break at paragraph boundaries
    const breakPoints = [0]
    let cursor = 0
    for (let c = 0; c < numCols - 1; c++) {
      const ideal = Math.round(targetPerCol * (c + 1))
      // Look for nearest paragraph boundary within ±3 lines of ideal
      let best = ideal
      for (let offset = 0; offset <= 3; offset++) {
        for (const d of [offset, -offset]) {
          const idx = ideal + d
          if (idx > cursor && idx < totalLines && allLines[idx - 1]?.isLastLineOfPara) {
            best = idx
            break
          }
        }
        if (best !== ideal) break
      }
      breakPoints.push(Math.min(best, totalLines))
      cursor = best
    }
    breakPoints.push(totalLines)

    // Build DOM
    const wrapper = el('div', 'columns-wrapper')

    for (let c = 0; c < numCols; c++) {
      if (c > 0) wrapper.appendChild(el('div', 'col-rule-line'))

      const colDiv = el('div', 'text-column')
      const start = breakPoints[c]
      const end = breakPoints[c + 1]

      if (start >= allLines.length) {
        wrapper.appendChild(colDiv)
        continue
      }

      // Group consecutive lines by paragraph
      let currentParaIdx = allLines[start].paraIndex
      let currentTexts = []
      let isFirstParaInCol = true

      const flushPara = (isFirst) => {
        if (!currentTexts.length) return
        const pText = currentTexts.join('').trim()
        if (!pText) return

        const p = el('p', `pretext-justified ${config.cssClass}`)

        // Drop cap: first paragraph of lead story, first column
        if (story.column === 'lead' && c === 0 && isFirst && currentParaIdx === 0) {
          const cap = el('span', 'drop-cap', pText[0])
          p.appendChild(cap)
          p.appendChild(document.createTextNode(pText.slice(1)))
        } else {
          // Text indent for paragraph continuation (not first para in column)
          if (!isFirst) p.style.textIndent = '1.5em'
          p.textContent = pText
        }

        colDiv.appendChild(p)
      }

      for (let i = start; i < end; i++) {
        const line = allLines[i]

        if (line.paraIndex !== currentParaIdx) {
          flushPara(isFirstParaInCol)
          isFirstParaInCol = false
          currentParaIdx = line.paraIndex
          currentTexts = []
        }

        currentTexts.push(line.text)
      }
      flushPara(isFirstParaInCol)

      wrapper.appendChild(colDiv)
    }

    container.innerHTML = ''
    container.appendChild(wrapper)
  }

  return container
}

function renderSingleColumn(container, story, config) {
  const paragraphs = story.body.split('\n\n').map(p => p.trim()).filter(Boolean)
  container.innerHTML = ''

  for (let pi = 0; pi < paragraphs.length; pi++) {
    const p = el('p', `pretext-justified ${config.cssClass}`)
    if (pi > 0) p.style.textIndent = '1.5em'
    p.textContent = paragraphs[pi]
    container.appendChild(p)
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

  // Image placement varies by story role
  if (story.image) {
    const figure = el('figure', `story-image story-image-${story.column}`)
    const img = document.createElement('img')
    img.src = story.image
    img.alt = story.imageCaption || story.headline
    img.loading = 'lazy'
    figure.appendChild(img)
    if (story.imageCaption) {
      figure.appendChild(el('figcaption', 'story-image-caption', story.imageCaption))
    }
    article.appendChild(figure)
  }

  const bodyEl = renderStoryBody(story)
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
    lazyRenderers.push(bodyEl)
    paper.appendChild(el('div', 'section-divider'))
  }

  if (secondary || sidebars.length) {
    const row = el('div', 'middle-row')

    if (secondary) {
      const wrap = el('div', 'middle-main')
      const { article, bodyEl } = buildStory(secondary)
      wrap.appendChild(article)
      row.appendChild(wrap)
      lazyRenderers.push(bodyEl)
    }

    if (secondary && sidebars.length) row.appendChild(el('div', 'col-rule-line'))

    if (sidebars.length) {
      const sideWrap = el('div', 'middle-side')
      for (let i = 0; i < sidebars.length; i++) {
        if (i > 0) sideWrap.appendChild(el('div', 'section-divider'))
        const { article, bodyEl } = buildStory(sidebars[i])
        sideWrap.appendChild(article)
        lazyRenderers.push(bodyEl)
      }
      row.appendChild(sideWrap)
    }

    paper.appendChild(row)
    paper.appendChild(el('div', 'section-divider'))
  }

  if (tertiary) {
    const { article, bodyEl } = buildStory(tertiary)
    paper.appendChild(article)
    lazyRenderers.push(bodyEl)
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
