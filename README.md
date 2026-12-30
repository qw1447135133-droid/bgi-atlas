# 生命图谱 · 时空组学研究展

[进入在线展屏](https://qw1447135133-droid.github.io/bgi-atlas/) · [单文件离线版](https://qw1447135133-droid.github.io/bgi-atlas/BGI-Atlas.html) · [图谱和论文出处](docs/atlas-sources.md)

<p align="center">
  <a href="https://qw1447135133-droid.github.io/bgi-atlas/">
    <img src="docs/media/atlas-tour.gif?v=bbab800" width="100%" alt="交互演示：双激光扫描后图谱像素重聚、文字逐字解码，连续点选触发重叠扫描，最后旋转 DNA 双螺旋">
  </a>
</p>

这组互动展屏展示华大与合作团队的六项时空组学研究，涵盖小鼠与斑马鱼胚胎发育、果蝇三维发育、拟南芥叶片、猕猴大脑皮层和蝾螈端脑再生。背景中的 DNA 双螺旋沿 ∞ 形路径延伸，打开图谱时分开，关闭时重新接合。

## 展屏截图

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/media/mouse-overview.jpg"><img src="docs/media/mouse-overview.jpg" alt="小鼠胚胎从第 9.5 天到第 16.5 天的八幅矢状切片与研究解读"></a>
      <br>小鼠胚胎发育 · 透光模式
    </td>
    <td width="50%" align="center">
      <a href="docs/media/zebrafish-detail.jpg"><img src="docs/media/zebrafish-detail.jpg" alt="原色模式下放大的斑马鱼胚胎图谱，展示受精后六个关键时点"></a>
      <br>斑马鱼胚胎 · 原色特写
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/media/leaf-section.jpg"><img src="docs/media/leaf-section.jpg" alt="拟南芥叶片横切面及叶脉和叶肉细胞的分布"></a>
      <br>拟南芥叶片 · 细胞分布
    </td>
    <td align="center">
      <a href="docs/media/dna-panorama.jpg"><img src="docs/media/dna-panorama.jpg" alt="沿无穷符号路径缠绕的立体 DNA 双螺旋"></a>
      <br>DNA 双螺旋 · 3D 全景
    </td>
  </tr>
</table>

## 参观指南

- 滚动鼠标滚轮、点击底部书脊，或按方向键和数字键 1–6 切换图谱。自动轮播每 15 秒翻页一次，按空格可暂停或继续。
- 点击主图查看特写，切换透光和原色，或对照完整图像与关联图版。滚轮缩放，拖拽平移，按 0 还原。透光和透明背景是展示效果，核对数据请查看论文原图。
- 进入 3D 全景可拖动旋转，轻触触发脉冲。按 Esc 返回展览。扬声器按钮控制交互音效，自动轮播保持静音。
- 建议使用大屏和支持 WebGL 2 的浏览器。低性能设备可在网址后加 `?q=low` 或用 `?q=paper` 切换到 Canvas 模式。

## 本地开发与发布

使用 Node.js 24 和 npm。

```sh
npm ci
npm run dev
```

运行 `npm run check` 检查类型，`npm run build` 生成静态网站，`npm run exhibit` 生成可复制到展机的 `dist/BGI-Atlas.html`。按此顺序构建可同时保留两个版本。离线展机需要中文字体，访问论文和外部图源需要网络。

推送到 `main` 后，GitHub Actions 检查项目并将 `dist` 部署到 GitHub Pages。发布进度见 [Actions](https://github.com/qw1447135133-droid/bgi-atlas/actions/workflows/pages.yml)。

## 来源和许可

展屏由 [rhine-lock](https://github.com/tmc5csxr9m-cpu/rhine-lock/tree/a4df68c) 前端改编，保留了部分渲染与动效代码。独立版本加入 DNA 场景、科研图谱、交互音效和离线构建，移除了锁屏、认证和系统控制入口。代码采用 [AGPL-3.0-or-later](LICENSE)。

Montserrat 和 JetBrains Mono 字体的许可见 [fonts](public/fonts/)，运行时依赖的声明见 [NOTICE](public/NOTICE.txt)。华大标识和研究图像的权利归各自权利人。此项目为独立制作的展示页面。
