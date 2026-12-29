# 映光 · Yingguang Relight

**在浏览器里，给一张人像重新布光。** 拖动光源，对比脸颊的明暗和鼻影的方向。照片在本机处理，模型随项目提供，无需申请密钥。

[在线体验](https://eugnelnc.github.io/yingguang-relight/) · [作者 @EugneLNC](https://github.com/EugneLNC) · [许可 CPAL-1.0](LICENSE) · [English](#english)

![同一张生成的示例人像，依次为原片、贝壳光、分割光、冷暖双色](assets/lighting.webp)

从左到右依次为 **原片、贝壳光、分割光、冷暖双色**。四幅图使用同一个示例，后三幅由项目内的布光引擎直接渲染。

## 试一次侧光

1. 打开示例，或拖入一张正面、轻微侧转的单人照片。开启「跟随脸向」，让灯位参考面部朝向。
2. 选择「单灯 → 侧光投影」，点击「左右换边」。看受光面是否移向另一侧，再拖动灯的高度，观察鼻下和眼窝的变化。
3. 切到「双灯 → 贝壳光」试试补光。若原来的暗面仍很重，逐步增加「原光校正」，按住空格查看原片。
4. 在「俯视」或「侧面」视图调节距离。用「双图」比较后导出 PNG。照片不加水印，长边最多 6000 像素，总像素上限 1600 万。

## 本地运行

安装 Python 3 后，在终端执行以下命令。网站本身是静态文件，无需编译或推理服务器。

```sh
git clone https://github.com/EugneLNC/yingguang-relight.git
cd yingguang-relight
python -m http.server 8080 --bind 127.0.0.1 --directory docs
```

用现代浏览器访问 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)。直接双击 HTML 可能导致浏览器阻止模型加载。静态托管时发布整个 `docs/` 目录，保留子目录结构。GitHub Pages 可选择 `main` 分支的 `/docs` 目录。

## 光影从哪里来

- **几何与遮挡** · [mesh.js](docs/mesh.js) 用 MediaPipe 人脸关键点估计面部的三维形状，再用人像分割区分人物和背景。模型通过 LiteRT 与 WebAssembly 在浏览器中运行。
- **估计原光** · [inverse.js](docs/inverse.js) 从画面估算缓慢变化的照明分布。校正过强可能让脸变平，建议从轻微调整开始。
- **实时打光** · [light.js](docs/light.js) 根据灯位、表面朝向与遮挡计算受光量。引擎限制细小区域的明暗反差，用原图中的纹理生成最终照片。
- **预设** · [setups.js](docs/setups.js) 提供 7 种单灯、6 种双灯、6 种三灯方案。[rig3d.js](docs/rig3d.js) 控制三维灯位。X 向右，Y 向上，Z 朝向镜头，距离以脸宽为单位。

**局限**　单张照片只能估计可见表面的形状和照明。大侧脸、镜面反光、刘海遮挡、强烈旧阴影和死白高光可能让结果偏离实拍。识别偏移时可用「面部范围」校准面框和鼻尖。

**隐私**　导入、模型推理和导出在本机完成。保存布光只记录灯位与参数，分享按钮仅复制工具地址。仓库只包含一张 AI 生成的示例和它的渲染对照图。

## 测试与复现

使用 Node.js 22.12 或更新版本。开发依赖只用于离线测试与生成预览图。

```sh
npm ci
npm test
npm run preview:strip
```

测试覆盖静态资源、项目子路径、界面署名、头部姿态、19 种预设、投影开关、左右换灯、预览和导出一致性。最后一条命令用公开示例重新生成首页对照图。反馈效果问题时，请附上预设、浏览器版本和复现步骤，避免提交私人照片。

## 署名与源码

**[Yingguang Relight · © 2026 EugneLNC](https://github.com/EugneLNC/yingguang-relight)**

项目许可见 [LICENSE](LICENSE) 第 3、14、15 条及附录 A、B。请保留首次使用时可见的作者署名和项目链接，集成到其他软件时同样适用。对外提供修改版时，请按许可向使用者提供相关源码。模型、推理组件及所采用的标准人脸数据另见[第三方声明](docs/engine/NOTICE.txt)和[组件许可](docs/engine/LICENSE.txt)。

## English

Yingguang Relight is an in-browser portrait lighting editor by [EugneLNC](https://github.com/EugneLNC). Move up to three lights in 3D or try 19 pose-aware presets. Hold Space to compare with the original. Images stay on the device. Estimated geometry cannot recover occluded surfaces or clipped detail.

Serve the entire `docs/` directory over HTTP. The runtime and models are bundled. Node.js is only needed for tests. See [LICENSE](LICENSE) for CPAL-1.0, including the interface credit in Exhibit B and source availability for external deployments. Third-party components have [separate notices](docs/engine/NOTICE.txt).
