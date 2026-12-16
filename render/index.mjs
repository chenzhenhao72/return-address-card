import sharp from 'sharp';
import {readFileSync} from 'node:fs';
import {layout} from './layout.mjs';
import {body, bodySVG} from './page.mjs';
const base=readFileSync(new URL('./assets/address-card-base.png',import.meta.url));
export async function renderPNG(input) {
  const overlay=Buffer.from(bodySVG(layout(input)));
  return sharp(base).composite([{input:overlay,left:body.left,top:body.top}]).removeAlpha().png().toBuffer();
}
