// Render a fixed disclosure immediately above the address.
export function outlines({run,scale,left},x,y,fill) {
  let dx=0,dy=0;
  const paths=run.glyphs.map((g,i)=>{
    const p=run.positions[i],d=g.path.toSVG();
    const result=d ? `<path transform="translate(${dx+p.xOffset} ${dy+p.yOffset})" d="${d}"/>` : '';
    dx+=p.xAdvance; dy+=p.yAdvance;
    return result;
  });
  return `<g fill="${fill}" transform="translate(${x-left} ${y}) scale(${scale} ${-scale})">${paths.join('')}</g>`;
}
export const body={left:266,top:1090,width:817,height:266};
export function bodySVG({rows,header}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${body.width}" height="${body.height}">${outlines(header.shaped,header.x-body.left,header.baseline-body.top,'#8e391e')}${rows.map(r=>outlines(r.shaped,r.x-body.left,r.baseline-body.top,'#172628')).join('')}</svg>`;
}
