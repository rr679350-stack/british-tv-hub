// Settles axe "needs review" items that axe cannot judge from code alone:
//  - color-contrast over gradients or photos: compares the text color with the pixels really drawn behind it
//  - label-content-name-mismatch on icon-only links: there are no visible words to match
//  - placeholder text, which axe does not check
// Anything that cannot be measured stays in the manual-review list.
import { PNG } from 'pngjs';

const BAND = 4000;
const lin = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// Hides text and borders only while pixels are sampled, then puts the page back.
const HIDE = `*,*::before,*::after{transition:none!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important;border-color:transparent!important}
::placeholder{-webkit-text-fill-color:transparent!important}
[data-a11y-fixed]{visibility:hidden!important}
[data-a11y-sticky]{position:relative!important;inset:auto!important}`;

function describe(selectors) {
  const one = (e, placeholder) => {
    const s = getComputedStyle(e, placeholder ? '::placeholder' : null);
    let opacity = placeholder ? +s.opacity : 1, fixed = false;
    for (let a = e; a; a = a.parentElement) { const k = getComputedStyle(a); opacity *= +k.opacity; if (k.position === 'fixed') fixed = true; }
    const rects = [];
    const add = q => { if (q.width > 1 && q.height > 1) rects.push([q.left + scrollX, q.top + scrollY, q.width, q.height]); };
    if (placeholder) { const q = e.getBoundingClientRect(); add({ left: q.left + 6, top: q.top + 4, width: q.width - 12, height: q.height - 8 }); }
    else for (const n of e.childNodes) {
      if (n.nodeType !== 3 || !n.data.trim()) continue;
      const g = document.createRange(); g.selectNodeContents(n); [...g.getClientRects()].forEach(add);
    }
    // Text covered by something else, such as an open menu, is not on show, so its pixels mean nothing.
    let covered = false;
    if (rects.length && !fixed) {
      const [x, y, w, h] = rects[0], left = scrollX, top = scrollY;
      scrollTo({ left: 0, top: y - innerHeight / 2, behavior: 'instant' });
      const hit = document.elementFromPoint(x + w / 2 - scrollX, y + h / 2 - scrollY);
      covered = !!hit && !hit.contains(e) && !e.contains(hit) && getComputedStyle(e).pointerEvents !== 'none';
      scrollTo({ left, top, behavior: 'instant' });
    }
    const measurable = rects.length > 0 && !covered && !fixed && opacity > 0 && s.visibility !== 'hidden' && s.webkitBackgroundClip !== 'text';
    return { color: s.color.match(/[\d.]+/g).map(Number), size: parseFloat(s.fontSize), weight: +s.fontWeight, opacity, rects, measurable };
  };
  const items = selectors.map(t => { const e = document.querySelector(t); return e ? one(e, false) : { measurable: false }; });
  const hints = [...document.querySelectorAll('input[placeholder],textarea[placeholder]')].filter(e => !e.value && e.offsetWidth > 20)
    .map(e => ({ ...one(e, true), html: e.outerHTML.slice(0, 300), selector: e.id ? '#' + CSS.escape(e.id) : `[placeholder=${JSON.stringify(e.placeholder)}]` }));
  for (const e of document.querySelectorAll('*')) {
    const p = getComputedStyle(e).position;
    if (p === 'fixed' || p === 'sticky') e.setAttribute(`data-a11y-${p}`, '');
  }
  return { items, hints };
}

async function measure(q, band, width) {
  const alpha = (q.color[3] ?? 1) * q.opacity, values = [];
  for (const [x, y, w, h] of q.rects) {
    const step = Math.max(1, Math.floor(Math.sqrt(w * h / 3000)));
    for (let yy = Math.ceil(y + h * 0.1); yy < y + h * 0.9; yy += step) for (let xx = Math.ceil(x); xx < x + w; xx += step) {
      if (xx < 0 || xx >= width || yy < 0) continue;
      const image = await band(Math.floor(yy / BAND));
      const k = ((yy % BAND) * image.width + xx) * 4;
      if (k + 2 >= image.data.length) continue;
      const bg = [image.data[k], image.data[k + 1], image.data[k + 2]];
      values.push(ratio(q.color.map((v, i) => i < 3 ? v * alpha + bg[i] * (1 - alpha) : v), bg));
    }
  }
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const large = q.size >= 24 || (q.size >= 18.66 && q.weight >= 700);
  // The weakest 2% is ignored: single stray pixels do not decide whether a word can be read.
  return { ratio: values[Math.floor(values.length * 0.02)], need: large ? 3 : 4.5 };
}

export async function resolveReviews(page, axe) {
  const stats = { contrastPasses: 0, contrastFailures: 0, iconLinks: 0 };
  const own = n => n.target.length === 1 && typeof n.target[0] === 'string';

  const names = axe.incomplete.find(v => v.id === 'label-content-name-mismatch');
  if (names) {
    const texts = await page.evaluate(ts => ts.map(t => t && document.querySelector(t)?.innerText), names.nodes.map(n => own(n) ? n.target[0] : null));
    names.nodes = names.nodes.filter((n, i) => {
      const iconOnly = typeof texts[i] === 'string' && (texts[i].match(/[\p{L}\p{N}]/gu) || []).length <= 1 && /aria-label="[^"]+"/.test(n.html);
      if (iconOnly) stats.iconLinks++;
      return !iconOnly;
    });
  }

  const contrast = axe.incomplete.find(v => v.id === 'color-contrast');
  const nodes = contrast ? contrast.nodes.filter(own) : [];
  const { items, hints } = await page.evaluate(describe, nodes.map(n => n.target[0]));
  const style = await page.addStyleTag({ content: HIDE });
  const failures = [], settled = new Set();
  try {
    const { width } = page.viewportSize(), bands = new Map();
    const band = async i => {
      if (!bands.has(i)) {
        const total = await page.evaluate(() => document.documentElement.scrollHeight);
        bands.set(i, PNG.sync.read(await page.screenshot({ fullPage: true, clip: { x: 0, y: i * BAND, width, height: Math.min(BAND, total - i * BAND) } })));
      }
      return bands.get(i);
    };
    const judge = async (q, target, html, node) => {
      const m = q.measurable ? await measure(q, band, width) : null;
      if (!m) return;
      if (m.ratio < m.need && node) {
        // The page can shift between reading positions and taking the picture. If this text moved, leave it for review.
        const top = await page.evaluate(t => {
          const e = document.querySelector(t), n = e && [...e.childNodes].find(c => c.nodeType === 3 && c.data.trim());
          if (!n) return null;
          const g = document.createRange(); g.selectNodeContents(n); return g.getClientRects()[0]?.top + scrollY;
        }, target);
        if (top === null || Math.abs(top - q.rects[0][1]) > 1) return;
      }
      if (node) settled.add(node);
      if (m.ratio >= m.need) { stats.contrastPasses++; return; }
      stats.contrastFailures++;
      failures.push({ target: [target], html, failureSummary: `Measured contrast ${m.ratio.toFixed(2)}:1, needs ${m.need}:1` });
    };
    for (let i = 0; i < nodes.length; i++) await judge(items[i], nodes[i].target[0], nodes[i].html, nodes[i]);
    for (const h of hints) await judge(h, h.selector + '::placeholder', h.html, null);
  } finally {
    await style.evaluate(e => e.remove());
    await page.evaluate(() => document.querySelectorAll('[data-a11y-fixed],[data-a11y-sticky]').forEach(e => { e.removeAttribute('data-a11y-fixed'); e.removeAttribute('data-a11y-sticky'); }));
    await page.waitForTimeout(700); // let any color fades finish before the next scan
  }
  if (contrast) contrast.nodes = contrast.nodes.filter(n => !settled.has(n));
  if (failures.length) axe.violations.push({ id: 'measured-contrast', impact: 'serious', help: 'Text must stand out from the background drawn behind it', helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html', nodes: failures });
  axe.incomplete = axe.incomplete.filter(v => v.nodes.length);
  return stats;
}
