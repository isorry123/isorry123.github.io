/*
  A small Markdown renderer for the essays, so the reading page needs no
  outside library. It handles what essays use:

    # headings            **bold**  *italic*  ~~struck~~  `code`
    paragraphs            [link](https://…)   ![photo](/archive/assets/images/x.jpg "caption")
    > quotes              - lists / 1. lists (one level of nesting)
    ```code blocks```     ---  (a section break)
    footnotes[^1]         [^1]: The note text, at the bottom.

  A line ending in two spaces or a backslash breaks the line. An image on a
  line of its own becomes a figure, with its "title" as the caption.
  Front matter between --- lines at the very top is read as key: value pairs.
*/

const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const safeUrl = u => (/^(https?:|mailto:|\/|#|\.{0,2}\/|[\w-]+(\.[\w-]+)*(\/|$|\?|#))/i.test(u.trim()) && !/^\s*javascript:/i.test(u) ? u.trim() : '#');
export const slugify = s => String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/&\w+;/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60);

export function frontMatter(src) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(src);
  if (!m) return { meta: {}, body: src };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([\w-]+)\s*:\s*(.*)$/.exec(line);
    if (kv) meta[kv[1]] = kv[2].replace(/^["']|["']$/g, '');
  }
  return { meta, body: src.slice(m[0].length) };
}

function inline(text, notes) {
  // Pull code spans out first so nothing inside them is touched.
  const codes = [];
  text = text.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  text = esc(text);
  text = text
    .replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^"]*?)&quot;)?\)/g, (_, alt, src, title) =>
      `<img src="${esc(safeUrl(src.replace(/&amp;/g, '&')))}" alt="${alt}" loading="lazy"${title ? ` title="${title}"` : ''} />`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
      const url = safeUrl(href.replace(/&amp;/g, '&'));
      const ext = /^https?:/i.test(url) && !url.startsWith(location.origin);
      return `<a href="${esc(url)}"${ext ? ' rel="noopener" target="_blank"' : ''}>${label}</a>`;
    })
    .replace(/\[\^([\w-]+)\]/g, (_, id) => {
      if (!notes.order.includes(id)) notes.order.push(id);
      const n = notes.order.indexOf(id) + 1;
      return `<sup class="fn-ref"><a href="#fn-${esc(id)}" id="fnref-${esc(id)}" aria-label="Footnote ${n}">${n}</a></sup>`;
    })
    .replace(/\*\*([^*]+?)\*\*|__([^_]+?)__/g, (_, a, b) => `<strong>${a || b}</strong>`)
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)|(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, (_, p1, a, p2, b) => `${p1 ?? p2 ?? ''}<em>${a || b}</em>`)
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/ --- /g, ' &mdash; ').replace(/ -- /g, ' &ndash; ')
    .replace(/(\s{2,}|\\)\n/g, '<br>\n');
  return text.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
}

/* Renders Markdown to HTML. Returns { html, headings, words }. */
export function renderMarkdown(src) {
  const notes = { order: [], text: {} };
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out = [], headings = [];
  let i = 0, words = 0;

  // Footnote definitions can sit anywhere; collect them first.
  for (let k = 0; k < lines.length; k++) {
    const m = /^\[\^([\w-]+)\]:\s?(.*)$/.exec(lines[k]);
    if (m) {
      let t = m[2];
      lines[k] = '\u0001'; // consumed
      while (k + 1 < lines.length && /^ {2,}\S/.test(lines[k + 1])) { t += ' ' + lines[++k].trim(); lines[k] = '\u0001'; }
      notes.text[m[1]] = t;
    }
  }
  const isBlank = l => l == null || /^\s*$/.test(l) || l === '\u0001';
  const listRe = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) { i++; continue; }

    let m;
    if ((m = /^```\s*([\w-]*)\s*$/.exec(line))) {           // fenced code
      const buf = []; i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code${m[1] ? ` class="lang-${esc(m[1])}"` : ''}>${esc(buf.join('\n'))}</code></pre>`);
      continue;
    }
    if ((m = /^(#{1,4})\s+(.*?)\s*#*\s*$/.exec(line))) {      // heading
      const level = Math.min(4, m[1].length + 1);              // # in an essay is a section, not a second title
      const html = inline(m[2], notes), id = slugify(m[2]);
      words += m[2].split(/\s+/).length;
      if (level === 2) headings.push({ id, text: m[2] });
      out.push(`<h${level} id="${id}">${html}</h${level}>`); i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.push('<hr />'); i++; continue; } // section break
    if (/^>/.test(line)) {                                     // quote
      const buf = [];
      while (i < lines.length && !isBlank(lines[i]) && /^>/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      const inner = renderMarkdown(buf.join('\n'));
      words += inner.words;
      out.push(`<blockquote>${inner.html}</blockquote>`);
      continue;
    }
    if (listRe.test(line)) {                                   // list
      const ordered = /\d/.test(listRe.exec(line)[2]);
      const items = [];
      while (i < lines.length && !isBlank(lines[i])) {
        const lm = listRe.exec(lines[i]);
        if (lm && lm[1].length < 2) items.push({ text: lm[3], sub: [] });
        else if (lm && items.length) items[items.length - 1].sub.push(lm);
        else if (items.length) items[items.length - 1].text += '\n' + lines[i].trim();
        i++;
        // A blank line followed by another item keeps the list going.
        if (isBlank(lines[i]) && listRe.test(lines[i + 1] || '') && listRe.exec(lines[i + 1])[1].length < 2) i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map(it => {
        words += it.text.split(/\s+/).length;
        const sub = it.sub.length ? `<${/\d/.test(it.sub[0][2]) ? 'ol' : 'ul'}>${it.sub.map(s => `<li>${inline(s[3], notes)}</li>`).join('')}</${/\d/.test(it.sub[0][2]) ? 'ol' : 'ul'}>` : '';
        return `<li>${inline(it.text, notes)}${sub}</li>`;
      }).join('')}</${tag}>`);
      continue;
    }
    // Paragraph: runs until a blank line or the start of another block.
    const buf = [];
    while (i < lines.length && !isBlank(lines[i]) && !/^(#{1,4}\s|```|>|\s*([-*_])(\s*\2){2,}\s*$)/.test(lines[i]) && !(buf.length && listRe.test(lines[i]))) buf.push(lines[i++]);
    const text = buf.join('\n');
    words += text.split(/\s+/).filter(Boolean).length;
    const img = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/.exec(text.trim());
    if (img) {
      out.push(`<figure>${inline(text.trim(), notes)}${img[3] ? `<figcaption>${inline(img[3], notes)}</figcaption>` : ''}</figure>`);
    } else {
      out.push(`<p>${inline(text, notes)}</p>`);
    }
  }

  if (notes.order.length) {
    out.push(`<section class="footnotes" aria-label="Footnotes"><hr /><ol>${notes.order.map(id =>
      `<li id="fn-${esc(id)}">${inline(notes.text[id] || '', { order: [], text: {} })} <a href="#fnref-${esc(id)}" class="fn-back" aria-label="Back to the text">&#8617;</a></li>`).join('')}</ol></section>`);
  }
  return { html: out.join('\n'), headings, words };
}
