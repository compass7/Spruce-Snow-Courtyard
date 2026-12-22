# 技术实现文档（Tech Spec）：北欧雪域圣诞树与互动滑雪页面

> **文档目标**：明确前端 3D 渲染架构、核心 Shader 方案、昼夜四季插值引擎、滑雪游戏物理与无限地形实现、性能优化策略及研发排期。

---

## 1. 技术栈选型与决策依据

### 1.1 推荐技术栈

| 层级 | 选型方案 | 选型理由 |
| :--- | :--- | :--- |
| **构建与框架** | `Vite 6` + `React 19` + `TypeScript` | 极速热更新、完善的类型约束，适合管理复杂的 3D 场景参数与 HUD 状态 |
| **3D 渲染核心** | `Three.js` + `@react-three/fiber (R3F)` | 社区生态最成熟；R3F 让 3D 场景具备声明式组件结构，同时在 `useFrame` 中保持原生 Three.js 零开销渲染循环 |
| **3D 辅助库** | `@react-three/drei` + `maath` | 提供 `OrbitControls`、`Environment`、`Instances`、以及帧率无关的平滑阻尼插值函数（`damp` / `dampC`） |
| **后期处理** | `@react-three/postprocessing` (`postprocessing`) | 实现选择性泛光（**Bloom**，让圣诞彩灯、树顶星、木屋暖窗、北欧极光产生真实辉光）与色调映射（ACES Filmic） |
| **状态管理** | `Zustand` | 支持**瞬态订阅（`useStore.getState()`）**，在 60fps 渲染循环中读写时间、滑雪速度、分数时不触发 React 重渲染 |
| **数学与噪声** | `simplex-noise` | 用于生成加拿大/北欧山脉轮廓、滑雪道自然起伏地形、以及微缩地块的坡度与积雪分布 |
| **UI 样式** | `Tailwind CSS` + `Lucide React` | 快速构建毛玻璃 HUD 控制面板与轻量游戏结算界面 |
| **音频引擎** | Web Audio API（封装轻量 SoundManager） | 支持程序化风声/滑雪滤波噪声（随滑行速度动态改变滤波频率与音量），零外部重依赖 |

### 1.2 关键架构取舍说明
- **为什么采用“程序化几何 + 自定义 Shader”而非重型 GLTF 模型？**
  - 本项目核心特色是**四季渐变与昼夜积雪变化**。程序化生成的地形、松树、枫树、圣诞树可直接共享自定义着色逻辑（按海拔/法线动态积雪、按季节变色），且总包体可控制在 1–2MB 内，秒开无等待。
- **为什么滑雪模式采用“自定义运动学物理”而非引入 Rapier / Cannon 刚体物理引擎？**
  - 街机滑雪讲究**可控的丝滑刻滑手感、稳定的贴地与抛物线跳跃**。引入完整刚体引擎不仅增加数 MB WASM 体积，还容易在拼接地形缝隙处出现“卡脚/乱弹”等物理穿帮。通过确定性高度函数 $y = H(x, z)$ 精确采样地面高度与法线，配合轻量圆/胶囊体碰撞，帧率稳定且手感极佳。

---

## 2. 系统总体架构设计

### 2.1 分层架构图

```mermaid
flowchart TD
    subgraph UI["UI / HUD 表现层 (React + Tailwind)"]
        HUD1["观赏控制台 (时间轴 / 四季 / 镜头)"]
        HUD2["滑雪游戏 HUD (速度 / 距离 / 连击 / 结算)"]
        HUD3["模式切换按钮 & 音频/画质设置"]
    end

    subgraph State["全局状态中心 (Zustand)"]
        StoreEnv["EnvStore (timeOfDay, season, snowCover, autoPlay)"]
        StoreMode["ModeStore (mode: showcase / transition / skiing)"]
        StoreGame["GameStore (score, distance, speed, combo, hp, highScore)"]
    end

    subgraph Engine["Three.js / R3F 3D 场景引擎"]
        Director["SceneDirector (相机状态机 & 转场编排)"]
        EnvSys["EnvironmentSystem (天空盒 / 日月光影 / 极光 Shader / 雾效)"]
        WeatherSys["WeatherParticles (雪花 / 枫叶 / 花粉 / 萤火虫 GPU 粒子)"]

        subgraph Showcase["微缩雪域模块 (Showcase)"]
            Land["核心地块地形 (动态积雪 Shader)"]
            Tree["主角圣诞树 (层级树冠 + 发光彩灯 InstancedMesh)"]
            Props["北欧木屋 / 冰川湖 / 森林 / 远景雪山"]
        end

        subgraph SkiGame["滑雪游戏引擎 (Skiing)"]
            Track["ChunkManager (无限雪道循环池)"]
            Skier["SkierController (运动学物理 + 角色动画 + 头灯)"]
            TrackFX["雪板划痕 Ribbon + 刻滑雪雾粒子"]
            Collide["SpatialCollision (障碍 / 旗门 / 跳台 / 收集物)"]
        end
    end

    subgraph Post["后处理与音频"]
        PP["EffectComposer (Selective Bloom + ToneMapping)"]
        Audio["AudioEngine (环境风声 / 滑雪滤波音效 / 交互音效)"]
    end

    UI <--> State
    State --> Director
    State --> EnvSys
    State --> WeatherSys
    Director --> Showcase
    Director --> SkiGame
    Engine --> PP
    State --> Audio
```

### 2.2 场景状态机（模式切换流转）

```mermaid
stateDiagram-v2
    [*] --> Showcase: 页面加载完成
    Showcase --> EnteringSki: 点击「开始滑雪」
    EnteringSki --> Skiing: 相机俯冲到位 & 寒霜转场完成 (1.2s)
    Skiing --> Paused: 按 Esc / 点击暂停
    Paused --> Skiing: 继续游戏
    Skiing --> GameOver: 撞击耗尽耐久
    GameOver --> Skiing: 再来一局 (重置 Chunk)
    GameOver --> ExitingSki: 返回圣诞树
    Paused --> ExitingSki: 返回观赏模式
    ExitingSki --> Showcase: 相机拉升归位 & 恢复原季节 (1.0s)
```

---

## 3. 推荐目录结构

```text
src/
├── main.tsx
├── App.tsx
├── config/
│   ├── seasons.ts             # 春夏秋冬四套色彩、积雪、粒子、湖面配置表
│   ├── dayNight.ts            # 24h 关键帧表（天空色、太阳色、环境光、雾色、极光强度）
│   └── skiConfig.ts           # 滑雪速度曲线、重力、刻滑阻力、障碍生成权重
├── store/
│   ├── useWorldStore.ts       # 环境状态（时间、季节、天气、画质、静音）
│   └── useGameStore.ts        # 模式状态与滑雪游戏局内数据（含 localStorage 最高分）
├── shaders/
│   ├── skyShader.ts           # 自定义大气渐变天空 + 星星闪烁 GLSL
│   ├── auroraShader.ts        # 北欧极光流动光幕 GLSL（多层 FBM 噪声）
│   ├── snowTerrainPatch.ts    # 基于坡度/高度/uSnowCover 的地表动态积雪着色注入
│   └── waterIceShader.ts      # 湖泊水波 <-> 冰封反射平滑过渡 GLSL
├── scene/
│   ├── Experience.tsx         # R3F 根场景组装与后处理
│   ├── CameraDirector.tsx     # OrbitControls 与滑雪追随相机无缝插值切换
│   ├── environment/
│   │   ├── SkyAndAurora.tsx   # 天空、太阳、月亮、极光丝带
│   │   ├── DynamicLights.tsx  # 方向光（带阴影防抖）、半球光、夜间点光源
│   │   └── WeatherSystem.tsx  # GPU 粒子系统（雪/枫叶/花瓣/萤火虫）
│   ├── showcase/
│   │   ├── AlpineTerrain.tsx  # 核心地块 + 冰川湖 + 远景落基山脉环
│   │   ├── ChristmasTree.tsx  # 主角圣诞树、彩灯串、挂饰、礼盒与点击交互
│   │   ├── NordicCabin.tsx    # 北欧木屋、暖光窗户、烟囱炊烟粒子
│   │   └── ForestField.tsx    # InstancedMesh 针叶林 + 红枫/白桦林
│   └── skiing/
│       ├── SkiWorld.tsx       # 滑雪主容器与循环驱动
│       ├── TerrainHeight.ts   # 确定性雪道高度函数 H(x, z) 与法线采样
│       ├── ChunkManager.tsx   # 4 块雪道 Chunk 对象池与障碍/收集物生成器
│       ├── Skier.tsx          # 滑雪者模型、骨骼/姿态倾斜、夜间头灯、雪雾粒子
│       └── SkiTrails.tsx      # 动态双板雪痕 Ribbon Mesh
├── audio/
│   └── SoundManager.ts        # Web Audio 程序化环境音与滑雪音效引擎
└── components/
    ├── ShowcaseHUD.tsx        # 时间轴、四季切换器、镜头预设、模式入口
    ├── SkiHUD.tsx             # 速度表、分数、Combo 提示、暂停/结算弹窗
    └── LoadingScreen.tsx      # 极简开屏加载动画
```

---

## 4. 核心模块技术方案详解

### 4.1 四季平滑插值系统（Season Morphing Engine）

为了避免切换季节时出现画面突变，定义一套**连续插值的运行时环境结构体 `CurrentSeasonVisuals`**，在每帧 `useFrame` 中使用 `maath/easing` 的 `damp` / `dampC` 向目标季节参数平滑逼近（阻尼时间约 0.8s）：

```ts
interface SeasonPreset {
  snowCoverage: number;      // 积雪覆盖率: 春 0.15, 夏 0.0, 秋 0.05, 冬 1.0
  iceFreeze: number;         // 湖面结冰度: 春 0.2, 夏 0.0, 秋 0.0, 冬 1.0
  grassColor: string;        // 地表基色
  deciduousColor: string;    // 阔叶树色（春嫩绿 -> 夏深绿 -> 秋枫红/金黄 -> 冬枯枝）
  pineTint: string;          // 针叶树色调
  waterColor: string;        // 湖水色彩（夏为班夫松石绿 #2ca6a4）
  particleType: 'petals' | 'fireflies' | 'leaves' | 'snow';
  particleDensity: number;
  fogDensity: number;
  auroraMultiplier: number;  // 冬季极光最强烈，其余季节柔和或关闭
}
```

#### 地表动态积雪着色（Shader 注入方案）
在标准 `MeshStandardMaterial` 上通过 `onBeforeCompile` 注入 uniforms（`uSnowCover`, `uGrassColor`, `uRockColor`），结合世界法线 $N_y$ 与高度 $y$ 决定每个片元的材质混合：

1. **坡度判据**：陡峭崖壁（$N_y < 0.65$）裸露加拿大落基山深灰岩石；平缓坡面（$N_y \ge 0.65$）呈现草地或积雪。
2. **动态雪线**：计算平滑阈值：
   $$\text{snowMask} = \text{smoothstep}(1.0 - u_{\text{snowCover}} - 0.15,\; 1.0 - u_{\text{snowCover}} + 0.1,\; N_y \cdot 0.7 + \text{heightFactor} \cdot 0.3 + \text{noise} \cdot 0.15)$$
3. **雪面闪光细节（Snow Sparkle）**：在片元着色器中用高频 3D 网格哈希点乘视线方向，模拟阳光或圣诞灯光照在雪晶上闪烁的微粒高光。

---

### 4.2 昼夜循环与北欧极光（Day-Night & Aurora Borealis）

#### 1. 太阳/月亮轨道与关键帧插值
- 统一时间标量 `t = timeOfDay`（范围 `[0, 24)`）。
- 太阳高度角计算：
  $$\theta_{\text{sun}} = \frac{t - 6}{24} \cdot 2\pi$$
  太阳位置 $P_{\text{sun}} = (R\cos\theta,\; R\sin\theta \cdot \sin\phi,\; -R\sin\theta \cdot \cos\phi)$，其中 $\phi \approx 55^\circ$ 模拟**北欧/加拿大高纬度斜射低角度阳光**，拉长树影，营造独特氛围。
- 在 `dayNight.ts` 中定义 6 个关键时段节点（00:00 午夜、05:30 破晓、07:30 清晨、12:30 正午、17:30 阿尔卑斯日落、20:00 蓝调暮色），每帧对天空顶色、地平线色、雾色、太阳光色与强度做循环线性插值。
- **阴影防抖（Shadow Texel Snapping）**：当太阳缓慢移动时，为防止低多边形阴影边缘产生锯齿闪烁，可控制方向光位置按微小步长量化，或适当增大 `shadow-bias` 与 PCFSoftShadowMap 半径。

#### 2. 夜间灯光自动唤醒与选择性 Bloom
- 定义夜间系数：`nightFactor = smoothstep(0.15, -0.1, sunDir.y)`（0 为白昼，1 为黑夜）。
- 所有夜间光源（圣诞树彩灯 `emissiveIntensity`、木屋窗户暖光、路灯点光源）均乘以 `nightFactor`。
- 开启 `@react-three/postprocessing` 的 `<Bloom luminanceThreshold={1.0} mipmapBlur intensity={0.8} />`：普通雪地反射亮度不超过 1.0 不会糊成一片，只有设置了 `toneMapped={false}` 且 RGB > 1.0 的圣诞灯珠、树顶星与极光才会泛出柔和光晕。

#### 3. 北欧极光 GLSL Shader
- 在场景北部高空放置 2–3 条弯曲的弧形丝带网格（`PlaneGeometry` 经顶点弯曲成波浪弧面，开启 `AdditiveBlending`、禁用深度写入 `depthWrite: false`）。
- 片元着色器核心逻辑：
  - 使用多层滚动的 Simplex Noise 构造垂直条纹光幕（幕帘褶皱效果）；
  - 沿 UV 垂直方向 $v \in [0, 1]$ 做颜色渐变：底部锐利翠绿 `#2bff88` → 中段冰青 `#00d2ff` → 顶部柔和紫红 `#8f3dff`，底部与顶部做平滑淡出避免硬边；
  - 整体透明度乘以 `nightFactor * seasonAuroraMultiplier`。

---

### 4.3 圣诞树与北欧林海构建方案

- **主角圣诞树（`ChristmasTree.tsx`）**：
  - **树体**：6–7 层圆锥叠加（每层顶点加径向锯齿扰动，模拟真实云杉下垂枝条），自带雪盖混合 Shader。
  - **螺旋彩灯串**：沿圆锥螺旋参数方程：
    $$x(s) = r(s)\cos(\omega s),\quad y(s) = h_{\min} + s \cdot H,\quad z(s) = r(s)\sin(\omega s)$$
    生成约 120 颗小灯珠，使用**单个 `InstancedMesh`** 渲染，每帧在 GPU/CPU 更新少量实例色相或相位，实现呼吸灯、暖金常亮、七彩跑马灯等模式。
  - **挂球与树顶星**：使用另一个 `InstancedMesh` 渲染金属质感彩球；树顶放置高亮度金星几何体 + 局部暖色 `PointLight`。
- **千棵林海批量渲染（`ForestField.tsx`）**：
  - 利用 `InstancedMesh` 将树干、针叶树冠、落叶树冠分别合批。即便场景中有 600+ 棵树，整体仅占用 **3 个 Draw Calls**，保证极高帧率。

---

### 4.4 滑雪游戏引擎实现（Skiing Engine）

#### 1. 无缝模式转场设计
为了避免“硬切换网页”或“卸载重建卡顿”：
- **场景共存 + 雾效掩护**：观赏场景与滑雪雪道位于同一 WebGL Canvas 中（滑雪赛道在未激活时 `visible={false}` 且暂停更新）。
- 点击「开始滑雪」后进入 1.2 秒 `EnteringSki` 状态：
  1. 相机平滑插值飞向主角圣诞树后的山脊起跳点；
  2. 若当前非冬季，`snowCoverage` 在 1 秒内急速拉升至 `1.0`（触发“寒霜覆雪”视觉效果）；
  3. 远景雾效短暂拉近过渡，瞬间激活滑雪雪道 Chunk 与滑雪者，相机锁定至第三人称追随视角，正式开滑！

#### 2. 无限雪道 Chunk 循环池与确定性高度函数
滑雪者沿 $-Z$ 方向持续向下滑行（或雪道相对向 $+Z$ 移动；**推荐固定雪道相对坐标或在每跑完 2000m 做一次原点重定位 Floating Origin**，防止远距离浮点数精度抖动）：

- **确定性地形高度函数 $H(x, z)$**：
  $$H(x, z) = -z \cdot \tan(\alpha) + A_1 \sin(k_1 z) + A_2 \cdot \text{simplex2D}(x \cdot s_x,\; z \cdot s_z) + B(x)$$
  - $-z \cdot \tan(\alpha)$：基础下坡倾角（约 $14^\circ \sim 18^\circ$）；
  - $\text{simplex2D}$：平滑雪丘起伏；
  - $B(x)$：雪道两侧自然抬升的“U型山谷护壁”（当 $|x| > W_{\text{track}}/2$ 时陡然抬高，自然约束玩家不滑出边界，两侧种满密林）。
- **Chunk 池管理**：
  - 维护 **4 块长度为 120m、宽度为 90m** 的地形 Chunk（网格分段 `36 × 48`）。
  - 当滑雪者超过最旧 Chunk 尾部 20m 时，直接将该 Chunk 移至最前端，更新其顶点高度属性 `position.needsUpdate = true`，同时在该 Chunk 区域内按当前难度重新洗牌生成：
    - 障碍树群与岩石（通过 `InstancedMesh` 更新矩阵，零 GC 分配）
    - 跳台（Ramp）
    - 旗门（Slalom Gate）与收集物（礼盒/星星）
    - **圣诞树检查点（Christmas Tree Checkpoint）**：每间隔固定距离（如每 400m / 每 3–4 个 Chunk）在雪道中轴两侧或拱门位置生成一座标志性亮灯圣诞树与检查点光门，滑过时触发得分暴击、耐久回复（可选）与欢快铃铛提示。

#### 3. 街机滑雪运动学模型（`Skier.tsx`）
在 `useFrame(_, dt)` 中（限制 `dt <= 0.05` 防止切后台穿模）：
- **横向转向与刻滑**：
  - 输入 `steer` $\in [-1, 1]$ 平滑改变偏航角 `yaw`；
  - 角色模型随转向自动倾斜车身（`roll = -steer * 0.45`）增强动感；
  - 大角度刻滑时产生额外横向阻力（Carving Drag），同时触发雪板侧方白色雪粉粒子爆发。
- **纵向加速与重力**：
  - 前进速度 `speed` 在 `[minSpeed, maxSpeed]` 区间随坡度加速、按 `Shift/W` 俯身降低风阻提速、按 `S` 刹车减速。
  - 相机 FOV 随速度在 `55° ~ 72°` 间平滑缩放，营造强烈的速度冲刺感。
- **贴地与跳跃**：
  - 每帧计算地面高度 $y_{\text{ground}} = H(x, z)$；
  - 若处于地面，紧贴雪面并根据地面法线 $\vec{N}$ 对齐滑雪板俯仰角；
  - 触发跳台或按 `Space` 时赋予垂直初速度 $v_y > 0$，进入腾空状态，受重力 $g$ 影响自然抛物线落地，落地时触发缓冲压低动画与雪花溅射。
- **极光夜滑增强**：
  - 当 `nightFactor > 0.3` 时，自动开启挂载在滑雪者头盔上的 `SpotLight` 头灯照亮前方 45m 雪道，同时赛道旗门与圣诞星星呈现自发光效果，体验极具辨识度。

#### 4. 碰撞检测与 Near-Miss 判定
- 所有障碍物按所属 Chunk 存储在轻量数组中（每个 Chunk 仅 20–40 个障碍），每帧只检测玩家当前所在 Chunk 的实体，计算量微乎其微。
- 采用 2D 平面距离 + 高度判据：
  - 若距离 $d < r_{\text{skier}} + r_{\text{obs}}$ 且未越过障碍高度 → **碰撞（Collision）**（扣耐久/触发无敌闪烁或摔倒结算）；
  - 若未碰撞且曾进入 $d < r_{\text{skier}} + r_{\text{obs}} + 1.2\text{m}$ 且速度 $> 18\text{m/s}$ → 触发 **Near-Miss 惊险擦肩奖励**（UI 弹出 `+150 擦肩而过!` 并叠加 Combo）。

---

## 5. 性能优化预算与分级策略

### 5.1 性能目标指标

| 指标 | 目标上限 | 核心保障手段 |
| :--- | :---: | :--- |
| **Draw Calls** | < 80 | 森林、圣诞灯、挂饰、雪道障碍全部采用 `InstancedMesh` 合批 |
| **活跃三角面数** | < 150,000 | 风格化低多边形建模 + 远景雪山低细分 + Chunk 对象池复用 |
| **纹理显存** | < 32 MB | 绝大部分材质由 Shader 程序化着色，仅保留极少量噪声/软粒子贴图 |
| **GC 抖动** | 0 帧内分配 | `useFrame` 内复用预分配的 `THREE.Vector3`、`Matrix4`、`Color` 实例 |

### 5.2 画质自适应分级（High / Medium / Low）
- **High（默认桌面端）**：`dpr={[1, 2]}`、2048×2048 软阴影、Bloom 泛光开启、全量雪花粒子（2000 颗）。
- **Medium（核显/移动端）**：`dpr={[1, 1.5]}`、1024×1024 阴影、轻量 Bloom、粒子减半（800 颗）。
- **Low（省电模式）**：`dpr={1}`、关闭实时阴影仅保留假阴影贴花、关闭后处理 Bloom、粒子 400 颗。

---

## 6. 分阶段开发路线图（Roadmap）

```mermaid
flowchart LR
    P1["Phase 1: 骨架与微缩场景 MVP"] --> P2["Phase 2: 昼夜四季与极光引擎"]
    P2 --> P3["Phase 3: 滑雪游戏核心玩法"]
    P3 --> P4["Phase 4: 音画打磨与移动端适配"]
```

- **Phase 1：基础架构与雪域微缩场景 MVP**
  - 搭建 Vite + React + R3F + Tailwind + Zustand 工程。
  - 完成核心地块地形、远景落基雪山、冰川湖、主角圣诞树（含灯串）、北欧木屋与 InstancedMesh 针叶林。
  - 接入 OrbitControls 与基础毛玻璃控制栏。
- **Phase 2：昼夜循环、四季渐变与北欧极光**
  - 实现 24 小时时间轴、高纬太阳轨迹、阿尔卑斯日落与夜景自动亮灯 + Selective Bloom。
  - 实现地表动态积雪 Shader、湖泊结冰过渡、四季树色变换（含加拿大红枫）及四季 GPU 粒子系统。
  - 完成北欧极光 GLSL Shader 与星空渲染。
- **Phase 3：沉浸式滑雪游戏模式**
  - 实现观赏模式 ↔ 滑雪模式的无缝相机与寒霜转场。
  - 实现无限雪道 Chunk 循环池、滑雪运动学控制、贴地与跳跃、双板雪痕、刻滑雪雾。
  - 实现障碍碰撞、Near-Miss、旗门、收集物、极光夜滑头灯、结算与高分记录。
- **Phase 4：细节润色与体验完善**
  - 接入 Web Audio 程序化风声/滑雪声与圣诞树交互彩蛋（晃树落雪、灯光模式）。
  - 完善移动端触控操作、画质分级切换与首屏加载体验，全端性能压测。
