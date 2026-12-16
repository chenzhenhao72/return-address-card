# Rendering

[中文](../zh-CN/RENDERER.md) · [Return Address Card](../../README.en.md)

1200 × 800 opaque PNG with the fixed label 退件地址信息 · 用户整理. Fontkit measures glyphs; the 794 px column fits up to three lines at 40 px plus one contact row. Unsupported glyphs or overflow return 422 without clipping. Sharp composites the result. Regenerate base, short, multiline and extension samples:

```bash
npm run samples --prefix render
npm test --prefix render
```

![Multiline](../../render/samples/multiline.png)
