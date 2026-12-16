# 整页模板与字体

[English](../en/RENDERER.md) · [Return Address Card](../../README.md)

1179 × 2556 无透明度 PNG。固定「地址已编辑 · 非平台凭证」。Fontkit 按字形测宽，地址区 794 px、40 px 字号、最多三行；联系信息单行。超界或缺字返回 422，无静默裁剪。Sharp 合成。以下命令读取固定底图，生成短地址、多行及分机示例：

```bash
npm run samples --prefix render
npm test --prefix render
```

![多行](../../render/samples/multiline.png)
