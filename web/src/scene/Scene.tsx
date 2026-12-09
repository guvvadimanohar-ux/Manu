import { Suspense, useMemo, useRef, useEffect, type MutableRefObject } from 'react'
import { useThree, useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { EffectComposer, Bloom, DepthOfField, SMAA } from '@react-three/postprocessing'
import * as THREE from 'three'
import Env from './Env'
import { FOCUS_POINTS, FRAMES_PER_NODE } from '../data/focusPoints'

useGLTF.setDecoderPath(`${import.meta.env.BASE_URL}draco/`)
useGLTF.preload(`${import.meta.env.BASE_URL}models/me.glb`)
useGLTF.preload(`${import.meta.env.BASE_URL}models/figure.glb`)

// 聚焦锚点（glb 内 focus-* 空对象），顺序对应履历节点；名单是唯一真源，见 data/focusPoints.ts
const POINTS = FOCUS_POINTS as readonly string[]
const M = POINTS.length // 时间轴节点数（= 履历条数），从名单推导，不写死
const RESUME_FRAMES = M * FRAMES_PER_NODE // 履历区帧数：每节点 FRAMES_PER_NODE 帧（节点 k → 第 k·50 帧）
const WORKS_ENTRANCE = 50 // 作品区"入场"（画廊屏幕从底部滑入覆盖）占的帧数
const FPS = 24 // 所有 clip @24fps 共享时间轴；相机动画总帧数运行时从 CameraAction clip 读（见 totalFrames）
const NODE_LINE = 0.3 // 节点"终点"参考线：条目顶部到达视口该高度(从上 30%)时锁定为该节点

// 上下渐变背景球（包裹相机），两端颜色可调
function GradientBackground() {
  // glb 相机视角很窄(~23°)，只看到渐变中间一条；陡度把可见窄带拉伸出完整过渡
  const top = '#6f906f'
  const bottom = '#dbd3b5'
  const steep = 1.4

  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color() },
      uBottom: { value: new THREE.Color() },
      uSteep: { value: 1 },
    }),
    []
  )
  uniforms.uTop.value.set(top)
  uniforms.uBottom.value.set(bottom)
  uniforms.uSteep.value = steep

  return (
    <mesh scale={100}>
      <sphereGeometry args={[1, 32, 32]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={/* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={/* glsl */ `
          uniform vec3 uTop;
          uniform vec3 uBottom;
          uniform float uSteep;
          varying vec3 vDir;
          void main() {
            // 以地平线(y=0)为中心按陡度拉伸，narrow-fov 下也能看到完整过渡
            float t = clamp(vDir.y * uSteep * 0.5 + 0.5, 0.0, 1.0);
            gl_FragColor = vec4(mix(uBottom, uTop, t), 1.0);
          }
        `}
      />
    </mesh>
  )
}

// 所有光源（HDRI 环境 + 半球 + 主/补方向光）
function Lights() {
  const isMobile = useThree(
    (state) =>
      state.size.width <= 640 ||
      (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true)
  )
  const c = {
    envIntensity: 0.85,
    hemiIntensity: 1.15,
    hemiSky: '#ffffff',
    hemiGround: '#404040',
    keyIntensity: 2.35,
    keyColor: '#ffd9c6',
    keyPos: [5, 8, 5] as [number, number, number],
    fillIntensity: 2.25,
    fillColor: '#9fc6ff',
    fillPos: [-5, 4, -4] as [number, number, number],
  }

  return (
    <>
      <Env
        intensity={c.envIntensity}
        rotationX={0}
        rotationY={0}
        rotationZ={0}
        asBackground={false}
        bgIntensity={0.4}
        bgBlur={0}
      />
      <hemisphereLight args={[c.hemiSky, c.hemiGround, c.hemiIntensity]} />
      <directionalLight
        position={c.keyPos}
        intensity={c.keyIntensity}
        color={c.keyColor}
        castShadow={!isMobile}
        shadow-mapSize={isMobile ? [512, 512] : [1024, 1024]}
      />
      <directionalLight position={c.fillPos} intensity={c.fillIntensity} color={c.fillColor} />
    </>
  )
}

// ── Tunable Eye, Head, Blink & Saccade Constants ────────────────────────────
const EYE_CFG = {
  enabled: true,
  maxYaw: 27, // deg horizontal clamp per eye (±25–30° keeps iris inside eyelids)
  maxPitch: 17, // deg vertical clamp per eye (±15–20°)
  eyeSpeed: 15, // exponential damping k for eyes (12–18 fast)
  headSpeed: 5, // exponential damping k for head follow (4–6 slower)
  headShare: 0.35, // head takes ~35% of gaze; eyes lead with remaining ~65%
  headMaxYaw: 11, // deg max bust/head yaw
  headMaxPitch: 6.5, // deg max bust/head pitch
  targetDepth: 7.8, // shared 3D gaze target distance in world space (near screen distance for ~2° resting vergence)
  targetRangeX: 5.7, // world-space horizontal span at targetDepth
  targetRangeY: 3.0, // world-space vertical span at targetDepth
  deadZone: 0.012, // soft pointer NDC dead zone to prevent micro-jitter
  saccadeAmount: 0.9, // deg micro-saccade amplitude (0.5–1.5°)
  saccadeMinInterval: 0.5, // s min interval between saccades
  saccadeMaxInterval: 2.0, // s max interval between saccades
  blinkMinInterval: 2.2, // s min interval between random blinks (2–6 s)
  blinkMaxInterval: 5.8, // s max interval between random blinks
  blinkDuration: 0.145, // s per blink (120–180 ms)
  doubleBlinkChance: 0.18, // probability of an occasional double-blink
  jumpBlinkDeg: 14, // deg sudden gaze jump threshold to trigger a brief blink
  jumpBlinkCooldown: 0.9, // s cooldown between gaze-jump blinks
  idleTimeout: 3.0, // s stillness / pointer-leave before easing to center + wander
  idleWanderDeg: 3.5, // deg gentle idle wandering amplitude
  lidPitchFollow: 1.0, // upper eyelid vertical-gaze follow strength
} as const

// Anatomical eyeball pivots in figure.glb local space (eyeball radius ≈ 0.050 behind cornea surface)
const FIGURE_EYEBALL_RADIUS = 0.05
const FIGURE_EYE_PIVOTS = [
  new THREE.Vector3(-0.1358, 0.2995, 0.3212 - FIGURE_EYEBALL_RADIUS),
  new THREE.Vector3(0.1287, 0.2995, 0.3214 - FIGURE_EYEBALL_RADIUS),
]
const FIGURE_HEAD_PIVOT = new THREE.Vector3(0, 0.2, 0)
const FIGURE_FACE_CENTER = new THREE.Vector3(-0.0035, 0.2995, 0.3213)

interface EyeShaderUniforms {
  uEyeDirL: { value: THREE.Vector3 }
  uEyeDirR: { value: THREE.Vector3 }
  uBlink: { value: number }
  uLidPitch: { value: number }
  uPupilScale: { value: number }
}

/**
 * Patches figure.glb's standard material so both eyes rotate in true 3D around
 * their eyeball pivots toward uEyeDirL / uEyeDirR, with blinking & lid follow.
 */
function applyFigureEyeShader(mat: THREE.Material, uniforms: EyeShaderUniforms) {
  mat.customProgramCacheKey = () => 'figure-eye-gaze-v2'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uEyeDirL = uniforms.uEyeDirL
    shader.uniforms.uEyeDirR = uniforms.uEyeDirR
    shader.uniforms.uBlink = uniforms.uBlink
    shader.uniforms.uLidPitch = uniforms.uLidPitch
    shader.uniforms.uPupilScale = uniforms.uPupilScale
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFigureObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFigureObjPos = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vFigureObjPos;
uniform vec3 uEyeDirL;
uniform vec3 uEyeDirR;
uniform float uBlink;
uniform float uLidPitch;
uniform float uPupilScale;

vec3 renderFigureEye(
  vec3 pos,
  vec3 eyeSurf,
  vec3 eyePivot,
  float sx,
  vec3 gazeDir,
  vec3 baseLin
) {
  vec2 d = pos.xy - eyeSurf.xy;
  float u = d.x / 0.044;
  if (abs(u) >= 1.05) return baseLin;

  float tilt = 0.0018 * sx * u;
  float au = max(abs(u), 1e-4);
  float yTopOpen = 0.0175 * (1.0 - pow(au, 2.1)) + tilt;
  float yBotOpen = -0.0225 * (1.0 - pow(au, 2.4));

  float openMask = smoothstep(-0.0010, 0.0020, min(yTopOpen - d.y, d.y - yBotOpen));
  if (openMask <= 0.001) return baseLin;

  // Protect surrounding warm skin & lower-eyelid rim using approximate sRGB warmth
  vec3 srgb = pow(max(baseLin, vec3(0.0)), vec3(1.0 / 2.2));
  float skinWarmth = smoothstep(0.15, 0.205, srgb.r - srgb.b) * smoothstep(0.41, 0.53, srgb.r);
  openMask *= (1.0 - skinWarmth);
  if (openMask <= 0.001) return baseLin;

  // Eyelids follow vertical gaze slightly + close naturally during blink (~82% upper, ~18% lower)
  float lidOffset = uLidPitch < 0.0 ? uLidPitch * 0.0040 : uLidPitch * 0.0018;
  float yTopGaze = yTopOpen + lidOffset;
  float yMeet = mix(yBotOpen, yTopGaze, 0.16);
  float yTopCur = mix(yTopGaze, yMeet, uBlink);
  float yBotCur = mix(yBotOpen, yMeet, uBlink);

  float dTop = yTopCur - d.y;
  float dBot = d.y - yBotCur;
  float aperture = smoothstep(-0.0008, 0.0018, min(dTop, dBot));

  // Eyelid skin tone + subtle upper lash-line crease for closed/blinking state
  float lidShade = 0.86 + 0.14 * (1.0 - abs(u) * 0.5);
  vec3 lidLin = vec3(0.32, 0.135, 0.065) * lidShade;
  float lashDist = (d.y - yTopCur) / 0.0018;
  float lash = exp(-lashDist * lashDist) * 0.72;
  lidLin *= (1.0 - lash);

  // Spherical ray from eyeball pivot -> true 3D gaze projection & foreshortening
  vec3 pDir = normalize(pos - eyePivot);
  vec3 fwd = normalize(gazeDir);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = cross(fwd, right);
  float gx = dot(pDir, right);
  float gy = dot(pDir, up);
  float gz = dot(pDir, fwd);

  float lidAo = 0.65 + 0.35 * smoothstep(0.0, 0.008, dTop);
  float botAo = 0.85 + 0.15 * smoothstep(0.0, 0.005, dBot);
  float cornerAo = 0.84 + 0.16 * (1.0 - u * u);
  vec3 scleraLin = vec3(0.632, 0.482, 0.415) * (lidAo * botAo * cornerAo);

  float sinTheta = gz > 0.0 ? length(vec2(gx, gy)) : 1.0;
  float irisMask = 1.0 - smoothstep(0.39, 0.45, sinTheta);
  float limbal = smoothstep(0.32, 0.41, sinTheta);
  float irAo = 0.72 + 0.28 * smoothstep(0.0, 0.007, dTop);
  vec3 irisLin = mix(vec3(0.053, 0.024, 0.010), vec3(0.008, 0.003, 0.001), limbal) * irAo;

  float pScale = clamp(uPupilScale, 0.88, 1.12);
  float pupilMask = 1.0 - smoothstep(0.155 * pScale, 0.195 * pScale, sinTheta);
  vec3 colLin = mix(irisLin, vec3(0.003, 0.0015, 0.001), pupilMask);

  // Specular cornea catchlight shifts subtly with 3D surface orientation
  float specD = length(vec2(gx + 0.10, gy - 0.11));
  float spec = (1.0 - smoothstep(0.025, 0.068, specD)) * 0.50;
  colLin += vec3(0.45, 0.42, 0.40) * spec;

  vec3 eyeLin = mix(scleraLin, colLin, irisMask);
  vec3 finalEye = mix(lidLin, eyeLin, aperture);
  return mix(baseLin, finalEye, openMask);
}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
if (vFigureObjPos.z > 0.24 && vFigureObjPos.y > 0.26 && vFigureObjPos.y < 0.34 && abs(vFigureObjPos.x) < 0.22) {
  diffuseColor.rgb = renderFigureEye(
    vFigureObjPos,
    vec3(-0.1358, 0.2995, 0.3212),
    vec3(-0.1358, 0.2995, 0.2712),
    -1.0,
    uEyeDirL,
    diffuseColor.rgb
  );
  diffuseColor.rgb = renderFigureEye(
    vFigureObjPos,
    vec3(0.1287, 0.2995, 0.3214),
    vec3(0.1287, 0.2995, 0.2714),
    1.0,
    uEyeDirR,
    diffuseColor.rgb
  );
}`
      )
  }
  mat.needsUpdate = true
}

// Compute natural blink curve [0..1] over normalized blink progress t in [0..1]
function evalBlinkCurve(t: number): number {
  if (t <= 0 || t >= 1) return 0
  if (t < 0.38) {
    // Fast natural eyelid close
    const k = t / 0.38
    return k * k * (3 - 2 * k)
  }
  if (t < 0.48) return 1
  // Slightly softer eyelid reopen
  const k = 1 - (t - 0.48) / 0.52
  return k * k * (3 - 2 * k)
}

// me.glb：模型 + glb 自带相机动画（滚动分 5 段擦除）+ 自动对焦 + 眼睛跟随
function Man2({
  focusRef,
  frameRef,
  dofBokehRef,
  dofRangeRef,
}: {
  focusRef: MutableRefObject<THREE.Vector3>
  frameRef: MutableRefObject<number>
  dofBokehRef: MutableRefObject<number>
  dofRangeRef: MutableRefObject<number>
}) {
  const posX = 0
  const posY = 0.4
  const posZ = -0.7
  const scale = 2.25
  const rotationY = 0

  // mobilePullback：移动端相机沿「焦点→相机」方向拉远的倍率（1 = 不变，1.2 = 远 20%）
  // mobileTimelineShift：移动端「时间轴阶段」相机水平位移，单位=视距占比（正=左移，负=右移，0=关）
  const cam = {
    damping: 0.1,
    dwell: 0.35,
    parallax: 3,
    parallaxEase: 0.1,
    mobilePullback: 1.2,
    mobileTimelineShift: 0.12,
  }

  const get = useThree((s) => s.get)
  const { scene, animations } = useGLTF(`${import.meta.env.BASE_URL}models/me.glb`)
  const { scene: figureScene } = useGLTF(`${import.meta.env.BASE_URL}models/figure.glb`)
  const eyeShaderUniforms = useMemo<EyeShaderUniforms>(
    () => ({
      uEyeDirL: { value: new THREE.Vector3(0, 0, 1) },
      uEyeDirR: { value: new THREE.Vector3(0, 0, 1) },
      uBlink: { value: 0 },
      uLidPitch: { value: 0 },
      uPupilScale: { value: 1 },
    }),
    []
  )

  // 克隆模型；保留 me.glb 相机/锚点/动画，用 figure.glb 替换人物网格并挂载 headPivot
  const { model, eyes, headPivot, headRestPos, figureNode, points, startPoint, glbCam, focusNode, dof } =
    useMemo(() => {
      const clone = scene.clone(true)
      const figureClone = figureScene.clone(true)
      const eyes: any[] = []
      const pmap: Record<string, any> = {}
      let startPoint: any = null
      let glbCam: any = null
      let focusNode: any = null
      let manNode: any = null
      clone.traverse((o: any) => {
        if (o.isCamera) glbCam = o
        // 首页锚点：兼容旧名 focus-start 与 intro3d 统一命名 focus-0
        if (o.name === 'focus-start' || o.name === 'focus-0') startPoint = o
        if (o.name === 'focus-works') focusNode = o
        if (POINTS.includes(o.name)) pmap[o.name] = o
        if (o.name === 'man') {
          manNode = o
          // 保留 man 节点作为动画与锚点父级，清空原人物几何体
          if (o.isMesh) {
            o.geometry = new THREE.BufferGeometry()
            o.castShadow = false
            o.receiveShadow = false
          }
        } else if (/^sticker/i.test(o.name) || /eye/i.test(o.name)) {
          // 隐藏旧人物附属贴纸与眼球
          o.visible = false
        } else if (o.isMesh) {
          o.castShadow = true
          o.receiveShadow = true
        }
      })

      // Pivot the figure around neck/upper-chest height so head-follow tilts naturally
      const headPivotGroup = new THREE.Group()
      headPivotGroup.name = 'figureHeadPivot'
      headPivotGroup.position.copy(FIGURE_HEAD_PIVOT)
      figureClone.position.copy(FIGURE_HEAD_PIVOT).negate()

      const eyeMeshes: any[] = []
      figureClone.traverse((o: any) => {
        if (o.isMesh) {
          o.castShadow = true
          o.receiveShadow = true
          if (o.material) {
            if (Array.isArray(o.material)) {
              o.material = o.material.map((m: THREE.Material) => {
                const clonedMat = m.clone()
                applyFigureEyeShader(clonedMat, eyeShaderUniforms)
                return clonedMat
              })
            } else {
              const clonedMat = o.material.clone()
              applyFigureEyeShader(clonedMat, eyeShaderUniforms)
              o.material = clonedMat
            }
          }
        }
        if (/eye/i.test(o.name)) {
          eyeMeshes.push(o)
        }
      })

      // Ensure legacy separate eye meshes rotate around their own geometry center
      for (const o of eyeMeshes) {
        if (o.isMesh) {
          o.geometry.computeVertexNormals()
          const mats = Array.isArray(o.material) ? o.material : [o.material]
          mats.forEach((m: any) => {
            m.flatShading = false
            m.needsUpdate = true
          })
          o.geometry.computeBoundingBox()
          const bb = o.geometry.boundingBox
          if (bb && o.parent) {
            const center = new THREE.Vector3()
            bb.getCenter(center)
            if (center.lengthSq() > 1e-6) {
              const pivot = new THREE.Group()
              pivot.position.copy(o.position).add(center)
              o.position.copy(center).negate()
              o.parent.add(pivot)
              pivot.add(o)
              eyes.push({ obj: pivot, base: pivot.quaternion.clone() })
              continue
            }
          }
        }
        eyes.push({ obj: o, base: o.quaternion.clone() })
      }

      headPivotGroup.add(figureClone)
      ;(manNode || clone).add(headPivotGroup)

      const pts = POINTS.map((n) => pmap[n] || null)
      // 作品区锚点：优先 focus-works（旧 glb）；缺省（intro3d 统一命名不导）则复用末时间轴节点 focus-M。
      const works = focusNode || pts[pts.length - 1] || null
      // 首页锚点：focus-start / focus-0；都没有则回退首个时间轴节点。
      const start = startPoint || pts[0] || null
      // 逐锚点景深参数（intro3d 导出写入 userData/extras）：dofBokeh 虚化强度、dofFocusRange 清晰范围、
      // dofEnabled 开关（关→有效 bokeh 记 0）。has=false（老 glb 无这些字段）→ Post2 走原全局帧混合，行为不变。
      const ud = (o: any): any => o?.userData ?? {}
      const hasDofParams = [...pts, start, works].some((o) => ud(o).dofBokeh !== undefined)
      const effBokeh = (o: any): number => (ud(o).dofEnabled === false ? 0 : (ud(o).dofBokeh ?? 0))
      const effRange = (o: any): number => ud(o).dofFocusRange ?? 0
      return {
        model: clone,
        eyes,
        headPivot: headPivotGroup,
        headRestPos: manNode || clone,
        figureNode: figureClone,
        points: pts,
        startPoint: start,
        glbCam,
        focusNode: works,
        dof: {
          has: hasDofParams,
          bokeh: pts.map(effBokeh),
          range: pts.map(effRange),
          startBokeh: effBokeh(start),
          startRange: effRange(start),
          worksBokeh: effBokeh(works),
          worksRange: effRange(works),
        },
      }
    }, [scene, figureScene, eyeShaderUniforms])

  // 相机动画总帧数：从 CameraAction clip 读（回退到最长 clip / 默认履历+入场+横移），不写死。
  // 作品区帧段 = [RESUME_FRAMES, totalFrames]，长度随 glb 而定（当前 me.glb 为 100 帧）。
  const totalFrames = useMemo(() => {
    const clips: any[] = animations || []
    const cam = clips.find((c: any) => c.name === 'CameraAction')
    const clip = cam || (clips.length ? clips.reduce((a, b) => (b.duration > a.duration ? b : a)) : null)
    return clip ? Math.round(clip.duration * FPS) : RESUME_FRAMES + 2 * WORKS_ENTRANCE
  }, [animations])

  // 动画混合器：把全部 clip（manAction + CameraAction）都挂上，逐帧设 time + update(0) 擦除
  const mixer = useMemo(() => new THREE.AnimationMixer(model), [model])
  const actions = useRef<any[]>([])
  useEffect(() => {
    if (!animations || animations.length === 0) return
    mixer.stopAllAction()
    actions.current = animations.map((clip) => {
      const a = mixer.clipAction(clip)
      a.play()
      a.paused = true
      return { action: a, duration: clip.duration }
    })
    return () => {
      mixer.stopAllAction()
      actions.current = []
    }
  }, [mixer, animations])

  // 不切换激活相机（避免后处理 CoC 缓存旧相机 near/far 导致整体糊）。
  // 改为每帧把 glb 相机的世界变换 + fov 拷到默认相机上。

  // Throttled pointer/touch input: event handlers only store latest NDC + timestamp
  const pointer = useRef({
    x: 0,
    y: 0,
    active: false,
    lastMoveAt: 0,
    lastCommittedX: 0,
    lastCommittedY: 0,
  })
  const smouse = useRef({ x: 0, y: 0 })
  const tabHidden = useRef(typeof document !== 'undefined' ? document.hidden : false)
  const reducedMotion = useRef(
    typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  )

  useEffect(() => {
    const updatePointer = (clientX: number, clientY: number) => {
      const nx = (clientX / Math.max(1, window.innerWidth)) * 2 - 1
      const ny = -((clientY / Math.max(1, window.innerHeight)) * 2 - 1)
      const p = pointer.current
      p.x = THREE.MathUtils.clamp(nx, -1, 1)
      p.y = THREE.MathUtils.clamp(ny, -1, 1)
      p.active = true
      if (Math.hypot(p.x - p.lastCommittedX, p.y - p.lastCommittedY) >= EYE_CFG.deadZone) {
        p.lastCommittedX = p.x
        p.lastCommittedY = p.y
        p.lastMoveAt = performance.now() * 0.001
      }
    }
    const onPointerMove = (e: PointerEvent) => updatePointer(e.clientX, e.clientY)
    const onPointerDown = (e: PointerEvent) => updatePointer(e.clientX, e.clientY)
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) updatePointer(e.touches[0].clientX, e.touches[0].clientY)
    }
    const onPointerLeave = () => {
      pointer.current.active = false
    }
    const onVisibilityChange = () => {
      tabHidden.current = document.hidden
    }
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion.current = e.matches
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    document.addEventListener('pointerleave', onPointerLeave)
    window.addEventListener('blur', onPointerLeave)
    document.addEventListener('visibilitychange', onVisibilityChange)
    mq?.addEventListener?.('change', onMotionChange)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('touchmove', onTouchMove)
      document.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('blur', onPointerLeave)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      mq?.removeEventListener?.('change', onMotionChange)
    }
  }, [])

  // 移动端 / 触屏判定（仅用于相机布局拉远与时间轴偏移；眼睛与头部现在同样支持触屏跟随）
  const isMobile = useRef(
    typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches === true ||
        window.innerWidth <= 640)
  )

  // 履历锚点与作品画廊几何信息缓存（在 resize / layout 变化时更新，避免 useFrame 每帧触发同步布局读取）
  const layoutCache = useRef<{
    anchorTops: number[]
    galleryDocTop: number
    galleryHeight: number
    hasGallery: boolean
    vw: number
    vh: number
  }>({
    anchorTops: [],
    galleryDocTop: 0,
    galleryHeight: 0,
    hasGallery: false,
    vw: typeof window !== 'undefined' ? window.innerWidth : 1280,
    vh: typeof window !== 'undefined' ? window.innerHeight : 800,
  })

  useEffect(() => {
    const measureLayout = () => {
      const sy = window.scrollY
      const els = POINTS.map((n) => document.querySelector(`[data-point="${n}"]`))
      const anchorTops =
        els.length === M && els.every(Boolean)
          ? els.map((el) => (el as HTMLElement).getBoundingClientRect().top + sy)
          : []
      const gallery = document.querySelector('.wk-gallery') as HTMLElement | null
      layoutCache.current = {
        anchorTops,
        galleryDocTop: gallery ? gallery.getBoundingClientRect().top + sy : 0,
        galleryHeight: gallery ? gallery.offsetHeight : 0,
        hasGallery: Boolean(gallery),
        vw: window.innerWidth,
        vh: window.innerHeight,
      }
      isMobile.current =
        window.matchMedia?.('(pointer: coarse)').matches === true || window.innerWidth <= 640
    }

    measureLayout()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureLayout) : null
    ro?.observe(document.body)
    const gallery = document.querySelector('.wk-gallery')
    if (gallery) ro?.observe(gallery)
    window.addEventListener('resize', measureLayout, { passive: true })
    document.fonts?.ready?.then(measureLayout).catch(() => {})

    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measureLayout)
    }
  }, [])

  // Pre-allocated animation state & scratch math objects (zero allocations in useFrame)
  const frameSmooth = useRef(0)
  const posA = useRef(new THREE.Vector3())
  const posB = useRef(new THREE.Vector3())

  const tmpEuler = useRef(new THREE.Euler(0, 0, 0, 'YXZ'))
  const tmpQuat = useRef(new THREE.Quaternion())
  const desiredQuat = useRef(new THREE.Quaternion())
  const tmpVec = useRef(new THREE.Vector3())
  const gazeTargetWorld = useRef(new THREE.Vector3())
  const gazeTargetLocal = useRef(new THREE.Vector3())
  const headOriginWorld = useRef(new THREE.Vector3())
  const headFwdWorld = useRef(new THREE.Vector3())
  const headRightWorld = useRef(new THREE.Vector3())
  const headUpWorld = useRef(new THREE.Vector3())
  const headQuat = useRef(new THREE.Quaternion())
  const headTargetQuat = useRef(new THREE.Quaternion())
  const eyeQuatL = useRef(new THREE.Quaternion())
  const eyeQuatR = useRef(new THREE.Quaternion())
  const eyeDirTmp = useRef(new THREE.Vector3())
  const eyeFwdRef = useRef(new THREE.Vector3(0, 0, 1))
  const eyeState = useRef({
    elapsed: 0,
    prevTargetYaw: 0,
    prevTargetPitch: 0,
    saccadeYaw: 0,
    saccadePitch: 0,
    nextSaccadeAt: 1.1,
    blinkTimer: 0,
    blinkActive: false,
    nextBlinkAt: 3.2,
    pendingDoubleBlink: false,
    lastJumpBlinkAt: -10,
    curYawL: 0,
    curPitchL: 0,
    curYawR: 0,
    curPitchR: 0,
    pupilScale: 1,
  })

  // 拷贝 glb 相机世界变换用
  const camPos = useRef(new THREE.Vector3())
  const camQuat = useRef(new THREE.Quaternion())
  const camScl = useRef(new THREE.Vector3())
  const paraEuler = useRef(new THREE.Euler(0, 0, 0, 'YXZ'))
  const paraQuat = useRef(new THREE.Quaternion())

  useFrame((_, rawDt) => {
    if (tabHidden.current) return
    const dt = Math.min(rawDt, 0.05)
    const a = 1 - Math.pow(cam.damping, dt)

    // 1) 由履历锚点（文档坐标）算连续索引 s：
    //    顶部 s≈-1，sysu 居中 s=0，hotsar=1 … zooop=4
    const lc = layoutCache.current
    const scrollY = window.scrollY
    const ih = lc.vh
    const iw = lc.vw
    const tops = lc.anchorTops
    // 节点停顿：对每段滚动做停顿重映射——靠近某节点的一段滚动里 s 保持不变（停顿），
    // 段中部快速过渡到下一节点。只改"滚动→s"的节奏，glb 动画仍是 s 的线性函数。
    const d = THREE.MathUtils.clamp(cam.dwell, 0, 0.49)
    const dwell = (t: number) => {
      if (d <= 0) return t
      if (t < d) return 0
      if (t > 1 - d) return 1
      return THREE.MathUtils.smoothstep((t - d) / (1 - 2 * d), 0, 1)
    }
    let sTarget = THREE.MathUtils.clamp(frameSmooth.current / FRAMES_PER_NODE - 1, -1, M - 1)
    if (tops.length === M) {
      // 参考线在视口 NODE_LINE 高度；锚点用条目顶部（文字位置，不含底部大 padding）
      const refLine = scrollY + ih * NODE_LINE
      if (refLine <= tops[0]) {
        // 顶部 → sysu 的渐入段：scrollY=0 时 s=-1（第 0 帧），sysu 到达参考线时 s=0
        const heroScroll = Math.max(1, tops[0] - ih * NODE_LINE)
        sTarget = -1 + dwell(THREE.MathUtils.clamp(scrollY / heroScroll, 0, 1))
      } else if (refLine >= tops[M - 1]) {
        sTarget = M - 1
      } else {
        for (let i = 0; i < M - 1; i++) {
          if (refLine <= tops[i + 1]) {
            const t = (refLine - tops[i]) / Math.max(1, tops[i + 1] - tops[i])
            sTarget = i + dwell(t)
            break
          }
        }
      }
    }
    // 2) 帧驱动：先算"目标帧"（履历/作品统一，交界处两侧都是 RESUME_FRAMES → 连续），
    //    再对最终帧做一次缓动——避免之前"平滑 s + 直读 rectTop"两路径不一致导致的瞬跳。
    //    履历区 0–RESUME_FRAMES（节点 i→(i+1)·50）；作品区 = 入场（屏幕滑入）+ 首板块横移，直到末帧
    let frameTarget = THREE.MathUtils.clamp((sTarget + 1) * FRAMES_PER_NODE, 0, RESUME_FRAMES)
    let inWorks = false
    if (lc.hasGallery) {
      const rectTop = lc.galleryDocTop - scrollY
      const range = Math.max(0, lc.galleryHeight - ih)
      if (rectTop < ih) {
        inWorks = true
        // 入场段结束帧（作品屏幕完全覆盖时）：履历末尾 + 入场帧数，钳到总帧
        const entranceEnd = Math.min(RESUME_FRAMES + WORKS_ENTRANCE, totalFrames)
        if (rectTop > 0) {
          // 作品屏幕从底部(rectTop=ih)滑到完全覆盖(rectTop=0)：入场帧段
          const pA = THREE.MathUtils.clamp(1 - rectTop / ih, 0, 1)
          frameTarget = RESUME_FRAMES + (entranceEnd - RESUME_FRAMES) * pA
        } else {
          // 已钉住，首板块水平移入（前一整屏 100vw 横移）：入场结束 → 末帧，之后定格末帧
          // 竖滚与横移 1:1（px）；横移 100vw = innerWidth px
          const scrolled = THREE.MathUtils.clamp(-rectTop, 0, range)
          const pB = THREE.MathUtils.clamp(scrolled / Math.max(1, iw), 0, 1)
          frameTarget = entranceEnd + (totalFrames - entranceEnd) * pB
        }
      }
    }
    // 缓动程度随目标帧过渡：≤RESUME_FRAMES 正常平滑；入场段渐关；入场后 a=1（直接跟手、无 smooth）
    const smoothOff = THREE.MathUtils.smoothstep(frameTarget, RESUME_FRAMES, RESUME_FRAMES + WORKS_ENTRANCE)
    const aEff = THREE.MathUtils.lerp(a, 1, smoothOff)
    frameSmooth.current += (frameTarget - frameSmooth.current) * aEff
    const frame = frameSmooth.current
    // 所有 clip 共享时间轴：time = frame/FPS，各自钳到自身时长
    // （较短的 clip 播完后保持末帧，相机 clip CameraAction 走满 totalFrames）
    if (actions.current.length) {
      const t = frame / FPS
      for (const { action: act, duration } of actions.current) {
        act.time = Math.min(t, duration)
      }
      mixer.update(0)
    }
    if (frameRef) frameRef.current = frame

    // 履历段用于对焦的连续索引：由平滑后的帧反推，确保对焦与镜头同步
    const s = THREE.MathUtils.clamp(frame / FRAMES_PER_NODE - 1, -1, M - 1)

    // 3) 自动对焦：作品区跟随 glb focus-works 空对象；履历区按 focus 锚点插值
    //    （在 mixer.update 之后取世界坐标，保证与当前帧一致）
    if (focusRef) {
      if (inWorks && focusNode) {
        focusNode.getWorldPosition(focusRef.current)
      } else if (s < 0 && startPoint && points[0]) {
        startPoint.getWorldPosition(posA.current)
        points[0].getWorldPosition(posB.current)
        focusRef.current.lerpVectors(posA.current, posB.current, THREE.MathUtils.clamp(s + 1, 0, 1))
      } else {
        const sc = THREE.MathUtils.clamp(s, 0, M - 1)
        const iA = Math.floor(sc)
        const iB = Math.min(iA + 1, M - 1)
        const f = sc - iA
        if (points[iA] && points[iB]) {
          points[iA].getWorldPosition(posA.current)
          points[iB].getWorldPosition(posB.current)
          focusRef.current.lerpVectors(posA.current, posB.current, f)
        }
      }
    }

    // 3b) 景深：glb 带逐锚点参数（intro3d 导出）时，沿当前连续索引在相邻锚点间插值 bokeh/focusRange，
    //     写入 refs 供 Post2 直接采用（忠实还原 intro3d）；无参数（老 glb）则写哨兵 -1 → Post2 走原全局帧混合。
    if (dofBokehRef && dofRangeRef) {
      if (!dof.has) {
        dofBokehRef.current = -1
      } else {
        const sample = (arr: number[], sv: number, wv: number): number => {
          if (inWorks) return wv
          if (s < 0) return THREE.MathUtils.lerp(sv, arr[0] ?? sv, THREE.MathUtils.clamp(s + 1, 0, 1))
          const sc = THREE.MathUtils.clamp(s, 0, M - 1)
          const iA = Math.floor(sc)
          const iB = Math.min(iA + 1, M - 1)
          return THREE.MathUtils.lerp(arr[iA] ?? 0, arr[iB] ?? 0, sc - iA)
        }
        dofBokehRef.current = sample(dof.bokeh, dof.startBokeh, dof.worksBokeh)
        // focusRange 按模型 group 缩放折算到世界单位（scene 被放大 scale 倍，清晰范围需同比放大才与 intro3d 观感一致）。
        dofRangeRef.current = sample(dof.range, dof.startRange, dof.worksRange) * scale
      }
    }

    // 2b) 拷贝 glb 相机世界变换到默认相机，并绕焦点做轨道式鼠标视差（焦点屏幕位置不变）
    const camera: any = get().camera
    if (glbCam && camera.isPerspectiveCamera) {
      glbCam.updateWorldMatrix(true, false)
      glbCam.matrixWorld.decompose(camPos.current, camQuat.current, camScl.current)
      // 鼠标缓动：无限趋近目标值（空闲或离窗时平滑回中）
      const nowS = performance.now() * 0.001
      const isPtrIdle = !pointer.current.active || nowS - pointer.current.lastMoveAt > EYE_CFG.idleTimeout
      const tgtPx = isPtrIdle ? 0 : pointer.current.lastCommittedX
      const tgtPy = isPtrIdle ? 0 : pointer.current.lastCommittedY
      const me = 1 - Math.exp(-EYE_CFG.headSpeed * dt)
      smouse.current.x += (tgtPx - smouse.current.x) * me
      smouse.current.y += (tgtPy - smouse.current.y) * me
      const ax = THREE.MathUtils.degToRad(cam.parallax)
      paraEuler.current.set(-smouse.current.y * ax, -smouse.current.x * ax, 0)
      paraQuat.current.setFromEuler(paraEuler.current)
      // 绕焦点旋转相机位置 + 同步旋转朝向 → 焦点不动，仅四周产生视差
      tmpVec.current
        .copy(camPos.current)
        .sub(focusRef.current)
        .applyQuaternion(paraQuat.current)
      // 移动端沿「焦点→相机」方向整体拉远：焦点屏幕位置不变，主体更小、留白更多
      if (isMobile.current) tmpVec.current.multiplyScalar(cam.mobilePullback)
      tmpVec.current.add(focusRef.current)
      camera.position.copy(tmpVec.current)
      camera.quaternion.multiplyQuaternions(paraQuat.current, camQuat.current)
      // 移动端「时间轴阶段」把镜头整体左移，让主体从满宽文字后错开。
      // 权重：从 Hero 渐入(s: -0.8→0.3)、进入作品区随 smoothOff 渐出 → 无跳变。
      if (isMobile.current && cam.mobileTimelineShift !== 0) {
        const tlWeight = THREE.MathUtils.smoothstep(s, -0.8, 0.3) * (1 - smoothOff)
        if (tlWeight > 0) {
          // translateX 沿局部 +X（屏幕右）；取负 → 相机左移
          const dist = camera.position.distanceTo(focusRef.current)
          camera.translateX(-dist * cam.mobileTimelineShift * tlWeight)
        }
      }
      if (camera.fov !== glbCam.fov) {
        camera.fov = glbCam.fov
        camera.updateProjectionMatrix()
      }
    }

    // 4) Unified 3D gaze target + head/eye coordination + saccades + blinking
    if (!EYE_CFG.enabled) return

    const st = eyeState.current
    st.elapsed += dt
    const nowSec = performance.now() * 0.001
    const isReduced = reducedMotion.current
    const isIdle = !pointer.current.active || nowSec - pointer.current.lastMoveAt > EYE_CFG.idleTimeout

    // Effective pointer NDC with soft dead zone, idle return-to-center, and gentle wander
    let targetNdcX = isIdle ? 0 : pointer.current.lastCommittedX
    let targetNdcY = isIdle ? 0 : pointer.current.lastCommittedY
    if (isIdle && !isReduced) {
      const wanderScale = EYE_CFG.idleWanderDeg / EYE_CFG.maxYaw
      targetNdcX += (Math.sin(st.elapsed * 0.7) * 0.6 + Math.sin(st.elapsed * 1.13 + 1.2) * 0.4) * wanderScale
      targetNdcY += (Math.cos(st.elapsed * 0.55 + 0.4) * 0.6 + Math.sin(st.elapsed * 0.91) * 0.4) * wanderScale * 0.6
    }

    // Quick ocular micro-saccades (0.5–1.5° every 0.5–2 s)
    if (!isReduced) {
      if (st.elapsed >= st.nextSaccadeAt) {
        const amp = EYE_CFG.saccadeAmount * (isIdle ? 1.0 : 0.65)
        st.saccadeYaw = (Math.random() * 2 - 1) * amp
        st.saccadePitch = (Math.random() * 2 - 1) * amp * 0.6
        st.nextSaccadeAt =
          st.elapsed +
          EYE_CFG.saccadeMinInterval +
          Math.random() * (EYE_CFG.saccadeMaxInterval - EYE_CFG.saccadeMinInterval)
      }
    } else {
      st.saccadeYaw = 0
      st.saccadePitch = 0
    }

    // Build ONE shared 3D gaze target point in front of the resting head frame (depth ≈ targetDepth)
    headRestPos.updateWorldMatrix(true, false)
    headOriginWorld.current.copy(FIGURE_FACE_CENTER)
    headRestPos.localToWorld(headOriginWorld.current)

    // Transform resting head axes (+Z forward, +X right, +Y up) into world space
    headFwdWorld.current.set(0, 0, 1).transformDirection(headRestPos.matrixWorld).normalize()
    headRightWorld.current.set(1, 0, 0).transformDirection(headRestPos.matrixWorld).normalize()
    headUpWorld.current.set(0, 1, 0).transformDirection(headRestPos.matrixWorld).normalize()

    const saccadeOffX = Math.tan(THREE.MathUtils.degToRad(st.saccadeYaw)) * EYE_CFG.targetDepth
    const saccadeOffY = Math.tan(THREE.MathUtils.degToRad(st.saccadePitch)) * EYE_CFG.targetDepth

    gazeTargetWorld.current
      .copy(headOriginWorld.current)
      .addScaledVector(headFwdWorld.current, EYE_CFG.targetDepth)
      .addScaledVector(headRightWorld.current, targetNdcX * EYE_CFG.targetRangeX + saccadeOffX)
      .addScaledVector(headUpWorld.current, targetNdcY * EYE_CFG.targetRangeY + saccadeOffY)

    // Desired total gaze angles in resting head space (used for head share & gaze-jump blink)
    headRestPos.worldToLocal(gazeTargetLocal.current.copy(gazeTargetWorld.current)).sub(FIGURE_FACE_CENTER)
    const totalYawRad = Math.atan2(gazeTargetLocal.current.x, Math.max(0.1, gazeTargetLocal.current.z))
    const totalPitchRad = Math.atan2(
      gazeTargetLocal.current.y,
      Math.max(0.1, Math.hypot(gazeTargetLocal.current.x, gazeTargetLocal.current.z))
    )

    // Trigger a brief natural blink on sudden large gaze jumps
    const jumpDeg = Math.hypot(
      THREE.MathUtils.radToDeg(totalYawRad) - st.prevTargetYaw,
      THREE.MathUtils.radToDeg(totalPitchRad) - st.prevTargetPitch
    )
    st.prevTargetYaw = THREE.MathUtils.radToDeg(totalYawRad)
    st.prevTargetPitch = THREE.MathUtils.radToDeg(totalPitchRad)
    if (!st.blinkActive && jumpDeg > EYE_CFG.jumpBlinkDeg && st.elapsed - st.lastJumpBlinkAt > EYE_CFG.jumpBlinkCooldown) {
      st.blinkActive = true
      st.blinkTimer = 0
      st.lastJumpBlinkAt = st.elapsed
    }

    // Random blink timer + occasional double-blink
    if (!st.blinkActive && st.elapsed >= st.nextBlinkAt) {
      st.blinkActive = true
      st.blinkTimer = 0
      st.pendingDoubleBlink = Math.random() < EYE_CFG.doubleBlinkChance
      st.nextBlinkAt =
        st.elapsed +
        EYE_CFG.blinkMinInterval +
        Math.random() * (EYE_CFG.blinkMaxInterval - EYE_CFG.blinkMinInterval)
    }
    let blinkAmount = 0
    if (st.blinkActive) {
      st.blinkTimer += dt
      const tNorm = st.blinkTimer / EYE_CFG.blinkDuration
      if (tNorm >= 1) {
        st.blinkActive = false
        st.blinkTimer = 0
        if (st.pendingDoubleBlink) {
          st.pendingDoubleBlink = false
          st.nextBlinkAt = st.elapsed + 0.14
        }
      } else {
        blinkAmount = evalBlinkCurve(tNorm)
      }
    }

    // Head follows slowly (~35% share); suppressed under prefers-reduced-motion
    const headShareEff = isReduced ? 0 : EYE_CFG.headShare
    const maxHeadYawRad = THREE.MathUtils.degToRad(EYE_CFG.headMaxYaw)
    const maxHeadPitchRad = THREE.MathUtils.degToRad(EYE_CFG.headMaxPitch)
    const targetHeadYaw = THREE.MathUtils.clamp(totalYawRad * headShareEff, -maxHeadYawRad, maxHeadYawRad)
    const targetHeadPitch = THREE.MathUtils.clamp(-totalPitchRad * headShareEff, -maxHeadPitchRad, maxHeadPitchRad)
    tmpEuler.current.set(targetHeadPitch, targetHeadYaw, 0)
    headTargetQuat.current.setFromEuler(tmpEuler.current)
    const headAlpha = 1 - Math.exp(-(isReduced ? 2.5 : EYE_CFG.headSpeed) * dt)
    headQuat.current.slerp(headTargetQuat.current, headAlpha)
    headPivot.quaternion.copy(headQuat.current)
    headPivot.updateWorldMatrix(true, false)

    // Eyes aim at the SAME shared 3D target in head-local space (no double-application)
    const maxEyeYawRad = THREE.MathUtils.degToRad(EYE_CFG.maxYaw)
    const maxEyePitchRad = THREE.MathUtils.degToRad(EYE_CFG.maxPitch)
    const eyeAlpha = 1 - Math.exp(-(isReduced ? 7.0 : EYE_CFG.eyeSpeed) * dt)

    if (eyes.length === 0) {
      figureNode.worldToLocal(gazeTargetLocal.current.copy(gazeTargetWorld.current))

      // Left eye spherical yaw/pitch from its own anatomical pivot
      eyeDirTmp.current.copy(gazeTargetLocal.current).sub(FIGURE_EYE_PIVOTS[0])
      const rawYawL = THREE.MathUtils.clamp(
        Math.atan2(eyeDirTmp.current.x, Math.max(0.05, eyeDirTmp.current.z)),
        -maxEyeYawRad,
        maxEyeYawRad
      )
      const rawPitchL = THREE.MathUtils.clamp(
        Math.atan2(eyeDirTmp.current.y, Math.max(0.05, Math.hypot(eyeDirTmp.current.x, eyeDirTmp.current.z))),
        -maxEyePitchRad,
        maxEyePitchRad
      )

      // Right eye spherical yaw/pitch from its own anatomical pivot
      eyeDirTmp.current.copy(gazeTargetLocal.current).sub(FIGURE_EYE_PIVOTS[1])
      const rawYawR = THREE.MathUtils.clamp(
        Math.atan2(eyeDirTmp.current.x, Math.max(0.05, eyeDirTmp.current.z)),
        -maxEyeYawRad,
        maxEyeYawRad
      )
      const rawPitchR = THREE.MathUtils.clamp(
        Math.atan2(eyeDirTmp.current.y, Math.max(0.05, Math.hypot(eyeDirTmp.current.x, eyeDirTmp.current.z))),
        -maxEyePitchRad,
        maxEyePitchRad
      )

      // Smooth via quaternion slerp so eye orientation never snaps or uses Euler shortcuts
      tmpEuler.current.set(-rawPitchL, rawYawL, 0)
      desiredQuat.current.setFromEuler(tmpEuler.current)
      eyeQuatL.current.slerp(desiredQuat.current, eyeAlpha)
      eyeShaderUniforms.uEyeDirL.value.copy(eyeFwdRef.current).applyQuaternion(eyeQuatL.current).normalize()

      tmpEuler.current.set(-rawPitchR, rawYawR, 0)
      desiredQuat.current.setFromEuler(tmpEuler.current)
      eyeQuatR.current.slerp(desiredQuat.current, eyeAlpha)
      eyeShaderUniforms.uEyeDirR.value.copy(eyeFwdRef.current).applyQuaternion(eyeQuatR.current).normalize()

      st.curPitchL += (rawPitchL - st.curPitchL) * eyeAlpha
      st.curPitchR += (rawPitchR - st.curPitchR) * eyeAlpha
      const avgPitchNorm = THREE.MathUtils.clamp(((st.curPitchL + st.curPitchR) * 0.5) / maxEyePitchRad, -1, 1)

      eyeShaderUniforms.uBlink.value = blinkAmount
      eyeShaderUniforms.uLidPitch.value = avgPitchNorm * EYE_CFG.lidPitchFollow
      // Subtle organic pupil constriction when focused near center, wider at periphery/idle
      const gazeEccentricity = Math.min(1, Math.hypot(targetNdcX, targetNdcY))
      const targetPupil = 0.96 + gazeEccentricity * 0.06 + Math.sin(st.elapsed * 1.4) * 0.015
      st.pupilScale += (targetPupil - st.pupilScale) * (1 - Math.exp(-3.0 * dt))
      eyeShaderUniforms.uPupilScale.value = st.pupilScale
      return
    }

    // Legacy separate-mesh eyeball fallback (same single 3D target, clamping & exp damping)
    for (const e of eyes) {
      if (!e.obj.parent) continue
      e.obj.parent.updateWorldMatrix(true, false)
      e.obj.parent.worldToLocal(gazeTargetLocal.current.copy(gazeTargetWorld.current))
      eyeDirTmp.current.copy(gazeTargetLocal.current).sub(e.obj.position)
      const yaw = THREE.MathUtils.clamp(
        Math.atan2(eyeDirTmp.current.x, Math.max(0.05, eyeDirTmp.current.z)),
        -maxEyeYawRad,
        maxEyeYawRad
      )
      const pitch = THREE.MathUtils.clamp(
        -Math.atan2(eyeDirTmp.current.y, Math.max(0.05, Math.hypot(eyeDirTmp.current.x, eyeDirTmp.current.z))),
        -maxEyePitchRad,
        maxEyePitchRad
      )
      tmpEuler.current.set(pitch, yaw, 0)
      tmpQuat.current.setFromEuler(tmpEuler.current)
      desiredQuat.current.copy(tmpQuat.current).multiply(e.base)
      e.obj.quaternion.slerp(desiredQuat.current, eyeAlpha)
    }
  })

  return (
    <group
      position={[posX, posY, posZ]}
      rotation={[0, (rotationY * Math.PI) / 180, 0]}
      scale={scale}
    >
      <primitive object={model} />
    </group>
  )
}

// 后处理：DepthOfField → Bloom → SMAA。
// DoF 焦点逐帧跟随 focusRef（自动对焦）；30–220 帧间收紧清晰范围、加大虚化。
function Post2({
  focusRef,
  frameRef,
  dofBokehRef,
  dofRangeRef,
}: {
  focusRef: MutableRefObject<THREE.Vector3>
  frameRef: MutableRefObject<number>
  dofBokehRef: MutableRefObject<number>
  dofRangeRef: MutableRefObject<number>
}) {
  const isMobile = useThree(
    (state) =>
      state.size.width <= 640 ||
      (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true)
  )
  const post = {
    bloomIntensity: 0.6,
    bloomThreshold: 0.82,
    dof: !isMobile,
    startBokeh: 7.4,
    startRange: 2.0,
    focusBokeh: 11.0,
    focusRange: 0.15,
    startBlendFrame: 48,
    endBlendFrame: RESUME_FRAMES - 50, // 末节点附近回到"起始帧"景深档（原 250−50=200）
  }

  const dofRef = useRef<any>(null)
  useFrame(() => {
    const e = dofRef.current
    if (!e) return
    if (e.target && focusRef) e.target.copy(focusRef.current)
    // 权重 w=1 用"开始帧档"，w=0 用"聚焦点档"。
    // 开头(f→0)和末节点(f→RESUME_FRAMES)都取开始帧档；中间各节点取聚焦点档。
    const f = frameRef ? frameRef.current : 0
    const wStart = 1 - THREE.MathUtils.smoothstep(f, 0, post.startBlendFrame)
    const wEnd = THREE.MathUtils.smoothstep(f, post.endBlendFrame, RESUME_FRAMES)
    const w = Math.max(wStart, wEnd)
    if (dofBokehRef && dofBokehRef.current >= 0) {
      // glb 自带逐锚点景深参数（intro3d 导出）：直接采用，忠实还原 intro3d 的虚化强度/清晰范围（bokeh=0 即该点关景深）。
      e.bokehScale = dofBokehRef.current
      if (e.cocMaterial) e.cocMaterial.focusRange = Math.max(1e-4, dofRangeRef ? dofRangeRef.current : post.focusRange)
    } else {
      // 老 glb（无逐锚点参数）：沿用原全局帧混合档位。
      e.bokehScale = THREE.MathUtils.lerp(post.focusBokeh, post.startBokeh, w)
      if (e.cocMaterial) e.cocMaterial.focusRange = THREE.MathUtils.lerp(post.focusRange, post.startRange, w)
    }
  })

  return (
    <EffectComposer multisampling={0} stencilBuffer={false} depthBuffer>
      {(post.dof ? (
        <DepthOfField
          ref={dofRef}
          target={[0, 1.3, 0]}
          worldFocusRange={post.focusRange}
          bokehScale={post.focusBokeh}
          height={360}
        />
      ) : null) as any}
      <Bloom
        mipmapBlur
        intensity={post.bloomIntensity}
        luminanceThreshold={post.bloomThreshold}
        luminanceSmoothing={0.3}
      />
      {!isMobile && <SMAA />}
    </EffectComposer>
  )
}

// 场景根组件：展示 me.glb（相机由 glb 动画 + 滚动驱动）
export default function Scene() {
  const focusRef = useRef(new THREE.Vector3(0, 1.3, 0))
  const frameRef = useRef(0)
  // 逐锚点景深（intro3d 导出的 glb 携带）：Man2 每帧写、Post2 读。dofBokeh=-1 表示无参数 → Post2 走旧全局混合。
  const dofBokehRef = useRef(-1)
  const dofRangeRef = useRef(0.15)
  return (
    <>
      <GradientBackground />

      <Suspense fallback={null}>
        <Lights />
        <Man2 focusRef={focusRef} frameRef={frameRef} dofBokehRef={dofBokehRef} dofRangeRef={dofRangeRef} />
      </Suspense>

      <Post2 focusRef={focusRef} frameRef={frameRef} dofBokehRef={dofBokehRef} dofRangeRef={dofRangeRef} />
    </>
  )
}
