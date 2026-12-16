import { fileURLToPath } from 'node:url';
import { openSync } from 'fontkit';
import LineBreaker from 'linebreak';

const font = openSync(fileURLToPath(new URL('./assets/SourceHanSansSC-Medium.otf', import.meta.url)));
const segmenter = new Intl.Segmenter('zh-Hans', { granularity: 'grapheme' });
const heading = '地址已编辑 · 非平台凭证';
const fields = ['address', 'name', 'phone'];
export const width = 1179, height = 2556;
const right = 1074, leading = 47;
const reject = reason => { throw Object.assign(new Error(reason), { statusCode: 422 }); };

export function shape(text, size) {
  const run = font.layout(text);
  if (run.glyphs.some(g => !g.id)) reject('Character unavailable in bundled font');
  const scale = size / font.unitsPerEm;
  // An explicit empty row consumes line height but has no ink.
  if (!run.glyphs.length) return { run, scale, width: 0, left: 0, above: 0, below: 0 };
  const box = run.bbox;
  const left = Math.min(0, box.minX) * scale;
  const width = Math.max(run.advanceWidth, box.maxX) * scale - left;
  return { run, scale, width, left, above: box.maxY * scale, below: -box.minY * scale };
}
const headingShape = shape(heading, 40);
const textWidth = right - 280;

function validate(input) {
  if (!input || typeof input !== 'object' ||
      Reflect.ownKeys(input).some(k => !fields.includes(k))) reject('Expected only name, phone and address');
  const data = {};
  for (const key of fields) {
    let value = input[key];
    if (typeof value !== 'string' || !value.trim()) reject('Missing ' + key);
    if (value.length > 4096) reject(key + ' exceeds input capacity');
    value = value.replace(/\r\n?/g, '\n');
    for (const ch of value) {
      if (ch === '\n') continue;
      if (/[\p{C}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}]/u.test(ch) || !font.hasGlyphForCodePoint(ch.codePointAt(0)))
        reject('Unsupported character in ' + key);
    }
    data[key] = value;
  }
  return data;
}

// Prefer Unicode line-break opportunities; split a single overwide token only
// between graphemes. Re-shape candidates because kerning depends on neighbors.
function wrap(paragraph, size, add) {
  if (!paragraph) { add('', shape('',size)); return; }
  const ends = [...segmenter.segment(paragraph)].map(g => g.index + g.segment.length);
  const breaker = new LineBreaker(paragraph);
  const breaks = new Set();
  for (let b; (b = breaker.nextBreak());) breaks.add(b.position);
  let i = 0;
  while (i < ends.length) {
    const start = i ? ends[i-1] : 0;
    let preferred, last;
    for (let j = i; j < ends.length; j++) {
      const text = paragraph.slice(start, ends[j]);
      const candidate = shape(text, size);
      if (candidate.width > textWidth) break;
      last = { next: j+1, text, candidate };
      if (breaks.has(ends[j])) preferred = last;
    }
    const fit = preferred ?? last;
    if (!fit) reject('A grapheme exceeds the row width');
    add(fit.text, fit.candidate);
    i = fit.next;
  }
}

export function layout(input) {
  const { address, name, phone } = validate(input);
  const rows = [];
  const paragraphs = address.trimEnd().split('\n');
  paragraphs.forEach(p => wrap(p,40,(text,shaped)=>{
    if(rows.length >= 3 || shaped.above > 40 || shaped.below > 7)
      reject('Content exceeds the address panel');
    rows.push({kind:'address',text,shaped,right,x:right-shaped.width});
  }));
  rows.forEach((row,i)=>{row.baseline=1194+i*leading});
  const contact=name+'，'+phone;
  if(contact.includes('\n')) reject('Contact must fit one row');
  const shaped=shape(contact,39);
  if(shaped.width>textWidth || shaped.above>44 || shaped.below>12)
    reject('Contact exceeds the address panel');
  rows.push({kind:'contact',text:contact,shaped,right,x:right-shaped.width,baseline:rows.at(-1).baseline+53});
  return {rows,header:{text:heading,shaped:headingShape,x:right-headingShape.width,baseline:1141}};
}
