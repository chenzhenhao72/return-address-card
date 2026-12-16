import sharp from 'sharp';
import {writeFile} from 'node:fs/promises';
import {shape,width,height,heading} from '../layout.mjs';
import {outlines} from '../page.mjs';
import * as fixtures from './fixtures.mjs';
const ink='#173c3a', rust='#a33e26';
const text=(s,x,y,size,color=ink)=>outlines(shape(s,size),x,y,color);
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
<rect width="1200" height="800" fill="#efeade"/>
<rect x="42" y="42" width="1116" height="716" rx="36" fill="#fffdf8"/>
<g transform="translate(110 103)" fill="none" stroke="${rust}" stroke-width="6" stroke-linejoin="round">
<path d="M0 17L38 0 76 17V62L38 80 0 62Z M0 17L38 35 76 17M38 35V80 M19 9L57 26V44"/></g>
${text(heading,222,160,50)}
${text('RETURN  /  01',900,155,26,rust)}
<path d="M110 232H1090 M110 494H1090" stroke="#c6d1c9" stroke-width="2" stroke-dasharray="10 9"/>
${text('地 址',110,325,32,rust)}
${text('收件人',110,589,32,rust)}
<path d="M110 657H1090" stroke="#c6d1c9" stroke-width="2"/>
${text('退件手记   /   RETURN ADDRESS CARD',110,716,23)}
${text('寄件前请核对信息',888,716,25)}
</svg>`;
await writeFile(new URL('../assets/address-card-base.png',import.meta.url),await sharp(Buffer.from(svg)).removeAlpha().png().toBuffer());
const {renderPNG}=await import('../index.mjs');
for(const [name,input] of Object.entries(fixtures))
  await writeFile(new URL(name+'.png',import.meta.url),await renderPNG(input));
