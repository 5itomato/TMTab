# 图片、字体与图标来源

所有界面资源随扩展本地打包。首次打开新标签页不请求图片或字体服务。

## 雾岸 / mist.webp

- 原作：Receding Fog over Lake Altaussee
- 作者：Bernd Thaller
- 来源页：https://commons.wikimedia.org/wiki/File:Receding_Fog_over_Lake_Altaussee.jpg
- 原始发布：https://www.flickr.com/photos/bernd_thaller/51794512164/
- 原图：https://upload.wikimedia.org/wikipedia/commons/3/31/Receding_Fog_over_Lake_Altaussee.jpg
- 许可：Creative Commons Attribution 2.0（CC BY 2.0）https://creativecommons.org/licenses/by/2.0/

## 远山 / mountains.webp

- 原作：Lake in Dome Creek
- 作者：Jakub Fryš
- 来源页：https://commons.wikimedia.org/wiki/File:Lake_in_Dome_Creek.jpg
- 原图：https://upload.wikimedia.org/wikipedia/commons/a/a3/Lake_in_Dome_Creek.jpg
- 许可：Creative Commons Attribution-ShareAlike 4.0（CC BY-SA 4.0）https://creativecommons.org/licenses/by-sa/4.0/

## 林间 / forest.webp

- 原作：Sun getting through fog in the New Zealand bush, Bryant Range
- 作者：Michal Klajban
- 来源页：https://commons.wikimedia.org/wiki/File:Sun_getting_through_fog_in_the_New_Zealand_bush,_Bryant_Range.jpg
- 原图：https://upload.wikimedia.org/wikipedia/commons/7/7a/Sun_getting_through_fog_in_the_New_Zealand_bush%2C_Bryant_Range.jpg
- 许可：Creative Commons Attribution-ShareAlike 4.0（CC BY-SA 4.0）https://creativecommons.org/licenses/by-sa/4.0/

图片处理：根据原图方向校正，保持比例缩小至最长边不超过 2560 像素，转换为 WebP 并移除相机元数据；没有翻转或添加文字。界面显示时使用 cover 裁切、遮罩，以及用户选择的亮度和模糊。派生图片继续采用各自原有许可；作者不表示认可本扩展。以上图片许可仅适用于相应素材。

## Outfit 字体

- 版权：2021 The Outfit Project Authors
- 项目：https://github.com/Outfitio/Outfit-Fonts
- 官方字体记录：https://github.com/google/fonts/tree/main/ofl/outfit
- 下载：https://fonts.gstatic.com/s/outfit/v15/QGYvz_MVcBeNP4NJtEtq.woff2
- 下载声明来源：https://fonts.googleapis.com/css2?family=Outfit:wght@300..500&display=swap
- 本地文件：fonts/outfit-latin.woff2，Latin 字符集，可变字重 300–500。
- 许可：SIL Open Font License 1.1，完整许可证随包提供于 fonts/OFL.txt。
- 字体文件 SHA-256：6c18d579fd87c3776be068b762cbc83fde3acb543d49eabd3ade842eb987e887。

中文使用设备上的系统字体，没有打包或下载系统字体。

## 图标

浏览器标签页的 favicon、扩展图标与页面品牌标识共用 TMTab 番茄图形。随包矢量源为 `assets/tmtab-icon.svg`（512×512、透明背景）与 `assets/tmtab-logo-horizontal.svg`（横版标志与轮廓字标，字标不使用字体）。随包 PNG/ICO 均由同一主图标生成；项目的 `scripts/generate-icons.mjs` 可从该矢量源重建 16、32、48、128 像素扩展 PNG、16/32 像素网页 favicon、180 像素 Apple 图标、192/512 像素 Web App 图标、三帧 `favicon.ico` 与安全区内缩的 512 像素 maskable 图标，并通过 Node.js 内置 zlib 无损压缩。

页面左上角桌面宽度使用横版 Logo，540px 及以下切换为方形图标，以 CSS 高度和等比宽度缩放。`favicon-light.png` 与 `favicon-dark.png` 保留浅深主题的兼容路径，内容有意相同：透明品牌图形在两种浏览器主题下均可辨认，原有主题切换链接继续有效。操作图标使用 Lucide（ISC 许可证，https://lucide.dev/license）；网站标记在本地绘制，仅用于辨识用户的网站入口。
