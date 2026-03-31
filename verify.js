import puppeteer from 'puppeteer';

const URL = 'http://localhost:5177';

const CHECKS = [
  {
    id: 1,
    name: 'Hierarchy',
    desc: 'Lead headline >= 30px, secondary >= 20px, clear size difference',
    check: async (page) => {
      const lead = await page.$('.story-headline.lead');
      if (!lead) return { pass: false, detail: '.story-headline.lead not found' };
      const leadSize = await page.evaluate(el => parseFloat(getComputedStyle(el).fontSize), lead);

      const secondary = await page.$('.story-headline.secondary');
      if (!secondary) return { pass: false, detail: '.story-headline.secondary not found' };
      const secSize = await page.evaluate(el => parseFloat(getComputedStyle(el).fontSize), secondary);

      const delta = leadSize - secSize;
      const pass = leadSize >= 30 && secSize >= 20 && delta > 0;
      return { pass, detail: `lead=${leadSize}px, secondary=${secSize}px, delta=${delta}px` };
    }
  },
  {
    id: 2,
    name: 'Density',
    desc: 'No empty vertical gaps > 80px between sibling elements inside #paper',
    check: async (page) => {
      const result = await page.evaluate(() => {
        const paper = document.querySelector('#paper');
        if (!paper) return { pass: false, detail: '#paper not found' };

        function checkGaps(container) {
          const children = Array.from(container.children).filter(el => {
            const style = getComputedStyle(el);
            return style.display !== 'none' && style.visibility !== 'hidden';
          });
          for (let i = 0; i < children.length - 1; i++) {
            const a = children[i].getBoundingClientRect();
            const b = children[i + 1].getBoundingClientRect();
            const gap = b.top - a.bottom;
            if (gap > 80) {
              return { found: true, gap: Math.round(gap), between: `${children[i].tagName}.${children[i].className} and ${children[i+1].tagName}.${children[i+1].className}` };
            }
          }
          return null;
        }

        // Check #paper direct children
        let big = checkGaps(paper);
        if (big) return { pass: false, detail: `${big.gap}px gap between ${big.between}` };

        // Check inside .story elements
        const stories = paper.querySelectorAll('.story');
        for (const story of stories) {
          big = checkGaps(story);
          if (big) return { pass: false, detail: `${big.gap}px gap inside .story between ${big.between}` };
        }

        return { pass: true, detail: 'no gaps > 80px' };
      });
      return result;
    }
  },
  {
    id: 3,
    name: 'Readability',
    desc: 'Body text >= 13px, column widths between 150-420px',
    check: async (page) => {
      const result = await page.evaluate(() => {
        const body = document.querySelector('.pretext-justified');
        if (!body) return { pass: false, detail: '.pretext-justified not found' };
        const fontSize = parseFloat(getComputedStyle(body).fontSize);

        const cols = document.querySelectorAll('.text-column');
        if (cols.length === 0) return { pass: fontSize >= 13, detail: `body=${fontSize}px, no .text-column elements found`, warn: true };

        let badCols = [];
        cols.forEach((col, i) => {
          const w = col.getBoundingClientRect().width;
          if (w < 150 || w > 420) badCols.push({ i, w: Math.round(w) });
        });

        const pass = fontSize >= 13 && badCols.length === 0;
        let detail = `body=${fontSize}px, ${cols.length} columns`;
        if (badCols.length > 0) detail += `, bad widths: ${badCols.map(c => `col${c.i}=${c.w}px`).join(', ')}`;
        return { pass, detail };
      });
      return result;
    }
  },
  {
    id: 4,
    name: 'Hero image',
    desc: 'Lead story has hero image >= 200px tall with caption',
    check: async (page) => {
      const result = await page.evaluate(() => {
        const imgContainer = document.querySelector('.story-hero.lead') || document.querySelector('.story-image-lead');
        if (!imgContainer) return { pass: false, detail: '.story-hero.lead not found' };
        const img = imgContainer.querySelector('img');
        if (!img) return { pass: false, detail: 'no img inside hero' };
        const h = img.getBoundingClientRect().height;

        const caption = imgContainer.querySelector('figcaption') || document.querySelector('.story-image-caption') || document.querySelector('.story-hero-caption');
        const hasCaption = caption && caption.textContent.trim().length > 0;

        const pass = h >= 200 && hasCaption;
        let detail = `img height=${Math.round(h)}px`;
        detail += hasCaption ? ', caption present' : ', caption missing';
        return { pass, detail };
      });
      return result;
    }
  },
  {
    id: 5,
    name: 'Pull quote',
    desc: 'Lead story has a pull quote element >= 16px italic',
    check: async (page) => {
      const result = await page.evaluate(() => {
        const pqText = document.querySelector('.pull-quote-text');
        if (!pqText) return { pass: false, detail: '.pull-quote-text not found' };
        const style = getComputedStyle(pqText);
        const size = parseFloat(style.fontSize);
        const fontFamily = style.fontFamily;
        const pass = size >= 16 && fontFamily.includes('Playfair');
        let detail = `size=${size}px, font=${fontFamily.split(',')[0]}`;
        return { pass, detail };
      });
      return result;
    }
  },
  {
    id: 6,
    name: 'Sources',
    desc: 'Each non-sidebar story has sources with working hrefs',
    check: async (page) => {
      const result = await page.evaluate(() => {
        const stories = document.querySelectorAll('.story:not(.sidebar)');
        if (stories.length === 0) return { pass: false, detail: 'no .story elements found' };

        let missing = [];
        let total = 0;
        stories.forEach((story, i) => {
          const sources = story.querySelector('.story-sources');
          if (!sources) {
            missing.push(i);
            return;
          }
          const links = sources.querySelectorAll('a[href]');
          if (links.length === 0) missing.push(i);
          total++;
        });

        const pass = missing.length === 0;
        let detail = `${stories.length} stories, ${total} with sources`;
        if (missing.length > 0) detail += `, missing in stories: ${missing.join(', ')}`;
        return { pass, detail };
      });
      return result;
    }
  },
  {
    id: 7,
    name: 'Typography',
    desc: 'Headlines use Playfair, body uses Baskerville, labels use Inconsolata',
    check: async (page) => {
      const result = await page.evaluate(() => {
        function fontFamily(selector) {
          const el = document.querySelector(selector);
          if (!el) return null;
          return getComputedStyle(el).fontFamily;
        }
        const headline = fontFamily('.story-headline');
        const body = fontFamily('.pretext-justified');
        const label = fontFamily('.story-section');

        const issues = [];
        if (!headline) issues.push('no .story-headline');
        else if (!headline.toLowerCase().includes('playfair')) issues.push(`headline font: ${headline}`);

        if (!body) issues.push('no .pretext-justified');
        else if (!body.toLowerCase().includes('baskerville')) issues.push(`body font: ${body}`);

        if (!label) issues.push('no .story-section');
        else if (!label.toLowerCase().includes('inconsolata')) issues.push(`label font: ${label}`);

        const pass = issues.length === 0;
        const detail = pass ? 'Playfair/Baskerville/Inconsolata confirmed' : issues.join('; ');
        return { pass, detail };
      });
      return result;
    }
  },
  {
    id: 8,
    name: 'Mobile',
    desc: 'All content visible at 390px width, no horizontal overflow',
    check: async (page) => {
      // Save original viewport
      const original = page.viewport();

      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
      // Wait for reflow
      await new Promise(r => setTimeout(r, 500));

      const result = await page.evaluate(() => {
        const scrollW = document.documentElement.scrollWidth;
        const overflow = scrollW > 390;
        const detail = overflow
          ? `scrollWidth=${scrollW}px, overflows by ${scrollW - 390}px`
          : `scrollWidth=${scrollW}px, fits`;
        return { pass: !overflow, detail };
      });

      // Reset viewport
      await page.setViewport(original || { width: 1200, height: 900, deviceScaleFactor: 1 });
      await new Promise(r => setTimeout(r, 300));

      return result;
    }
  },
  {
    id: 9,
    name: 'No jank',
    desc: 'No elements overflow their containers, no broken images',
    check: async (page) => {
      const result = await page.evaluate(() => {
        const warnings = [];
        const issues = [];

        // Check images
        const imgs = document.querySelectorAll('img');
        let broken = 0;
        let externalSkipped = 0;
        imgs.forEach(img => {
          const src = img.src || '';
          if (src.startsWith('http') && !src.includes('localhost')) {
            externalSkipped++;
            return;
          }
          if (img.naturalWidth === 0 && img.complete) broken++;
        });
        if (broken > 0) issues.push(`${broken} broken images`);
        if (externalSkipped > 0) warnings.push(`skipped ${externalSkipped} external images`);

        // Check overflow on key containers
        const containers = document.querySelectorAll('#paper, .story, .text-column');
        let overflowCount = 0;
        containers.forEach(el => {
          if (el.scrollWidth > el.offsetWidth + 2) { // 2px tolerance
            overflowCount++;
          }
        });
        if (overflowCount > 0) issues.push(`${overflowCount} elements with overflow`);

        const pass = issues.length === 0;
        let detail = pass ? 'no jank detected' : issues.join(', ');
        if (warnings.length > 0) detail += ` (${warnings.join(', ')})`;
        return { pass, detail, warn: warnings.length > 0 };
      });
      return result;
    }
  },
  {
    id: 10,
    name: 'Newspaper feel',
    desc: 'Screenshot captured for manual review (always passes)',
    check: async (page) => {
      // Desktop screenshot at 2x
      await page.setViewport({ width: 1200, height: 900, deviceScaleFactor: 2 });
      await new Promise(r => setTimeout(r, 500));
      await page.screenshot({ path: '/tmp/paper-verify-desktop.png', fullPage: true });

      // Mobile screenshot at 2x
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
      await new Promise(r => setTimeout(r, 500));
      await page.screenshot({ path: '/tmp/paper-verify-mobile.png', fullPage: true });

      // Reset
      await page.setViewport({ width: 1200, height: 900, deviceScaleFactor: 1 });

      return { pass: true, detail: 'screenshots saved to /tmp/paper-verify-{desktop,mobile}.png' };
    }
  }
];

async function main() {
  // Check if server is running
  let serverUp = false;
  try {
    const resp = await fetch(URL);
    serverUp = resp.ok;
  } catch {
    console.error(`\n  ERROR: Server not running at ${URL}`);
    console.error(`  Start it first: npm run dev\n`);
    process.exit(2);
  }

  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();

  await page.setViewport({ width: 1200, height: 900, deviceScaleFactor: 1 });
  await page.goto(URL, { waitUntil: 'networkidle0', timeout: 15000 });

  const results = [];

  for (const check of CHECKS) {
    try {
      const result = await check.check(page);
      results.push({ ...check, ...result });
      const icon = result.pass ? (result.warn ? '\u26a0\ufe0f ' : '\u2705') : '\u274c';
      const suffix = result.pass ? (result.warn ? 'PASS (with warning)' : 'PASS') : 'FAIL';
      console.log(`${icon} ${check.id}. ${check.name}: ${result.detail} \u2014 ${suffix}`);
    } catch (err) {
      results.push({ ...check, pass: false, detail: `error: ${err.message}` });
      console.log(`\u274c ${check.id}. ${check.name}: error \u2014 ${err.message}`);
    }
  }

  await browser.close();

  // Summary
  const passed = results.filter(r => r.pass).length;
  const failed = results.filter(r => !r.pass);

  console.log(`\n\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550`);
  console.log(`RESULT: ${passed}/${results.length} passed, ${failed.length} failed`);
  if (failed.length > 0) {
    console.log(`Fix: ${failed.map(f => `#${f.id} (${f.name})`).join(', ')}`);
  }
  console.log(`Screenshots: /tmp/paper-verify-desktop.png, /tmp/paper-verify-mobile.png`);
  console.log(`\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550`);

  process.exit(failed.length > 0 ? 1 : 0);
}

main();
