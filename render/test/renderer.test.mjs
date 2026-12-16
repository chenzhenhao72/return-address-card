import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { renderPNG } from '../index.mjs';
import { layout } from '../layout.mjs';
import { short, multiline, extension } from '../samples/fixtures.mjs';

test('pinned unmodified Adobe font and accompanying license', async () => {
  const bytes = await readFile(new URL('../assets/SourceHanSansSC-Medium.otf', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '1df61d31687d04fd2f928a3bb6ca6cd61f0e988cc267cf317f32406edbb49f70');
  const license = await readFile(new URL('../assets/LICENSE.txt', import.meta.url));
  assert.equal(createHash('sha256').update(license).digest('hex'), 'fcac737e761ec63dbfbdce11030a1780161920d80315edba9c8beff1c2bac5a2');
});
for (const [key, input] of Object.entries({ short, multiline, extension })) {
  test(key + ': lossless ordered layout, right alignment with a single fixed disclosure', () => {
    const { header, rows } = layout(input);
    assert.equal(header.text, '地址已编辑 · 非平台凭证');
    assert.ok(header.baseline < rows[0].baseline);
    assert.equal(header.x + header.shaped.width, 1074);
    assert.equal(rows.filter(r => r.kind === 'address').map(r => r.text).join(''), input.address.replaceAll('\n', ''));
    assert.equal(rows.at(-1).text, input.name + '，' + input.phone);
    assert.equal(rows.at(-1).kind, 'contact');
    if (key === 'multiline') assert.equal(rows.filter(r => r.kind === 'address').length, 3);
    for (const r of rows) {
      assert.ok(!('label' in r));
      assert.equal(r.right, 1074);
      assert.ok(r.x >= 280);
      assert.equal(r.x + r.shaped.width, 1074);
    }
  });
  test(key + ': actual image preserves annotation and all fixed pixels', async () => {
    const png=await renderPNG(input), {width,height,hasAlpha,format}=await sharp(png).metadata();
    assert.deepEqual([width,height,hasAlpha,format],[1179,2556,false,'png']);
    const raw=await sharp(png).raw().toBuffer(), base=await sharp(await readFile(new URL('../assets/edited-page-base.png',import.meta.url))).raw().toBuffer();
    const ink=(x,y,w,h)=>sharp(png).extract({left:x,top:y,width:w,height:h}).greyscale().raw().toBuffer();
    assert.ok((await ink(540,1090,540,65)).filter(v=>v<120).length>3000);
    for(const row of layout(input).rows)
      assert.ok((await ink(280,row.baseline-40,796,48)).some(v=>v<120));
    for(let y=0;y<height;y++) {
      const start=y*width*3, end=start+width*3;
      if(y<1090||y>=1356) assert.ok(raw.subarray(start,end).equals(base.subarray(start,end)));
      else for(const [a,b] of [[start,start+266*3],[start+1083*3,end]])
        assert.ok(raw.subarray(a,b).equals(base.subarray(a,b)));
    }
  });
}
test('width uses font metrics; punctuation survives and does not lead a soft-wrapped row', () => {
  const rows = address => layout({...short,address}).rows.filter(r=>r.kind==='address');
  assert.ok(rows('W'.repeat(40)).length > rows('i'.repeat(40)).length);
  for(let n=12;n<22;n++) {
    const address='山'.repeat(n)+'，示例（东区）十二号。';
    const lines=rows(address);
    assert.equal(lines.map(r=>r.text).join(''),address);
    assert.ok(lines.every(r=>!/^([，。）])/.test(r.text) && !r.text.endsWith('（')));
  }
});
test('reject overflow for every field, including explicit blank lines, with statusCode 422', async () => {
  for(const field of ['name','phone','address']) await assert.rejects(renderPNG({...short,[field]:'田'.repeat(1000)}),{statusCode:422});
  await assert.rejects(renderPNG({...short,address:'甲'+'\n'.repeat(20)+'乙'}),{statusCode:422});
});
test('invalid inputs, image options, bidi controls and missing glyphs fail explicitly', async () => {
  for(const bad of [null,{...short,name:' '},{...short,overlay:'ignored?'},{...short,address:'a\u202eb'},{...short,address:'\u{10ffff}'}])
    await assert.rejects(renderPNG(bad),{statusCode:422});
});

test('full width and fixed type size across natural line breaks', () => {
  const rows = address => layout({...short,address}).rows.filter(r=>r.kind==='address');
  const lines=rows('田'.repeat(20));
  assert.equal(lines[0].text,'田'.repeat(19)); // 19 × 40 fits the 794 px column
  assert.equal(lines[1].text,'田');
  assert.equal(lines[0].shaped.scale,lines[1].shaped.scale);
  for(const n of [18,19,22,23,46]) {
    const fitted=rows('田'.repeat(n));
    assert.doesNotMatch(fitted.at(-1).text,/（未确认）/);
    assert.equal(fitted.map(r=>r.text).join(''),'田'.repeat(n));
  }
});
test('preserve user content without appending an automatic suffix', () => {
  for(const address of ['甲（未确认）','甲\n  ']) {
    const lines=layout({...short,address}).rows.filter(r=>r.kind==='address');
    assert.deepEqual(lines.map(r=>r.text),[address.trimEnd()]);
  }
});

test('three rows fit, fourth line or multi-line contact rejected',async()=>{
  const address='甲\n乙\n丙';
  assert.equal(layout({...short,address}).rows.length,4);
  await assert.rejects(renderPNG({...short,address:address+'\n丁'}),{statusCode:422});
  await assert.rejects(renderPNG({...short,name:'甲\n乙'}),{statusCode:422});
});
