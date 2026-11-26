import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { OrbState } from '../types/aether';

interface AetherOrbProps {
  state: OrbState;
  audioLevel?: number;
  size?: 'hero' | 'compact';
  onInteract?: () => void;
}

const STATE_META: Record<
  OrbState,
  { label: string; glyph: string; textClass: string; colorHex: number; secondaryHex: number }
> = {
  idle: {
    label: 'Observatory Ready',
    glyph: '○',
    textClass: 'text-cyan-300',
    colorHex: 0x22d3ee,
    secondaryHex: 0x4f46e5,
  },
  listening: {
    label: 'Listening',
    glyph: '◎',
    textClass: 'text-cyan-200',
    colorHex: 0x38bdf8,
    secondaryHex: 0x06b6d4,
  },
  thinking: {
    label: 'Reasoning',
    glyph: '◈',
    textClass: 'text-indigo-300',
    colorHex: 0x818cf8,
    secondaryHex: 0x22d3ee,
  },
  retrieving: {
    label: 'Retrieving Memory',
    glyph: '◇',
    textClass: 'text-violet-300',
    colorHex: 0xa78bfa,
    secondaryHex: 0x38bdf8,
  },
  speaking: {
    label: 'Speaking',
    glyph: '◉',
    textClass: 'text-cyan-300',
    colorHex: 0x2dd4bf,
    secondaryHex: 0x38bdf8,
  },
  offline: {
    label: 'Offline',
    glyph: '◌',
    textClass: 'text-slate-400',
    colorHex: 0x475569,
    secondaryHex: 0x334155,
  },
  error: {
    label: 'System Warning',
    glyph: '▲',
    textClass: 'text-amber-400',
    colorHex: 0xf59e0b,
    secondaryHex: 0xef4444,
  },
};

const _targetColorA = new THREE.Color();
const _targetColorB = new THREE.Color();
const _dummy = new THREE.Object3D();

export function AetherOrb({
  state,
  audioLevel = 0,
  size = 'hero',
  onInteract,
}: AetherOrbProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<OrbState>(state);
  const audioRef = useRef<number>(audioLevel);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    audioRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || (size === 'hero' ? 320 : 120);
    const height = container.clientHeight || (size === 'hero' ? 320 : 120);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    const handleContextRestored = () => {
      setWebglFailed(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.25, 5.4);
    camera.lookAt(0, 0, 0);

    // Mandatory studio environment reflections for brushed metal gimbals
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Warm/cool 3-point observatory lighting
    const hemiLight = new THREE.HemisphereLight(0x67e8f9, 0x0f172a, 0.7);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 1.8);
    keyLight.position.set(4, 5, 4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x6366f1, 1.4);
    rimLight.position.set(-4, -2, -3);
    scene.add(rimLight);

    // Composite Multi-Part 3D Intelligence Instrument (THREE.Group)
    const orbGroup = new THREE.Group();
    scene.add(orbGroup);

    // 1. Custom GLSL luminous plasma core
    const coreGeom = new THREE.IcosahedronGeometry(0.95, 5);
    const coreMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uEnergy: { value: 0.2 },
        uAudio: { value: 0 },
        uColorA: { value: new THREE.Color(0x22d3ee) },
        uColorB: { value: new THREE.Color(0x4f46e5) },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uEnergy;
        uniform float uAudio;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        varying float vDisp;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        void main() {
          float n = noise(normal * 2.6 + vec3(uTime * 0.55));
          float n2 = noise(normal * 5.2 - vec3(uTime * 0.85));
          float disp = (n * 0.65 + n2 * 0.35 - 0.5) * (0.08 + uEnergy * 0.16 + uAudio * 0.28);
          vDisp = disp;
          vec3 displaced = position + normal * disp;
          vNormal = normalize(normalMatrix * normal);
          vec4 world = modelMatrix * vec4(displaced, 1.0);
          vWorldPos = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uEnergy;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        varying float vDisp;

        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(0.0, dot(viewDir, vNormal)), 2.4);
          vec3 base = mix(uColorB * 0.45, uColorA, clamp(vDisp * 5.0 + 0.5, 0.0, 1.0));
          vec3 finalColor = mix(base, uColorA * 1.35, fresnel * (0.65 + uEnergy * 0.35));
          gl_FragColor = vec4(finalColor, 0.96);
        }
      `,
      transparent: true,
    });
    const coreMesh = new THREE.Mesh(coreGeom, coreMat);
    orbGroup.add(coreMesh);

    // 2. Geodesic lattice shell
    const latticeBase = new THREE.IcosahedronGeometry(1.26, 1);
    const latticeEdges = new THREE.EdgesGeometry(latticeBase);
    latticeBase.dispose();
    const latticeMat = new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.28,
    });
    const latticeMesh = new THREE.LineSegments(latticeEdges, latticeMat);
    orbGroup.add(latticeMesh);

    // 3. Three calibrated orbital gimbal rings (brushed titanium/silver)
    const ringMatOuter = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.2,
    });
    const ringMatMid = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.85,
      roughness: 0.18,
    });
    const ringMatInner = new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      metalness: 0.88,
      roughness: 0.22,
    });

    const ringOuterGeo = new THREE.TorusGeometry(1.66, 0.022, 16, 96);
    const ringOuter = new THREE.Mesh(ringOuterGeo, ringMatOuter);
    ringOuter.rotation.x = Math.PI * 0.35;
    orbGroup.add(ringOuter);

    const ringMidGeo = new THREE.TorusGeometry(1.48, 0.018, 16, 84);
    const ringMid = new THREE.Mesh(ringMidGeo, ringMatMid);
    ringMid.rotation.y = Math.PI * 0.28;
    orbGroup.add(ringMid);

    const ringInnerGeo = new THREE.TorusGeometry(1.32, 0.014, 14, 72);
    const ringInner = new THREE.Mesh(ringInnerGeo, ringMatInner);
    ringInner.rotation.z = Math.PI * 0.42;
    orbGroup.add(ringInner);

    // 4. Neural orbiting nodes (InstancedMesh)
    const nodeCount = 36;
    const nodeGeo = new THREE.SphereGeometry(0.032, 10, 10);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.5,
    });
    const nodeInstances = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    nodeInstances.frustumCulled = false;
    orbGroup.add(nodeInstances);

    const nodeSeeds = Array.from({ length: nodeCount }, (_, i) => ({
      radius: 1.38 + (i % 5) * 0.11,
      speed: 0.25 + (i % 7) * 0.07,
      phase: (i / nodeCount) * Math.PI * 2,
      inclination: ((i % 9) - 4) * 0.26,
    }));

    // 5. Neural retrieval connection arcs (visible when retrieving / thinking)
    const pathPositions = new Float32Array(nodeCount * 6);
    const pathGeo = new THREE.BufferGeometry();
    pathGeo.setAttribute('position', new THREE.BufferAttribute(pathPositions, 3));
    const pathMat = new THREE.LineBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.0,
    });
    const neuralPaths = new THREE.LineSegments(pathGeo, pathMat);
    orbGroup.add(neuralPaths);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let smoothedEnergy = 0.2;
    let smoothedAudio = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const syncState = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (syncState === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;

      const dt = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();
      const currentState = stateRef.current;
      const meta = STATE_META[currentState];

      const targetEnergy =
        currentState === 'thinking'
          ? 0.85
          : currentState === 'retrieving'
            ? 0.72
            : currentState === 'listening' || currentState === 'speaking'
              ? 0.65
              : currentState === 'offline'
                ? 0.03
                : currentState === 'error'
                  ? 0.55
                  : 0.22;

      const dampFactor = 1 - Math.exp(-5.0 * dt);
      smoothedEnergy = THREE.MathUtils.lerp(smoothedEnergy, targetEnergy, dampFactor);
      const liveAudio =
        currentState === 'listening' || currentState === 'speaking'
          ? Math.max(audioRef.current, 0.14 + Math.sin(elapsed * 7.5) * 0.08)
          : 0;
      smoothedAudio = THREE.MathUtils.lerp(smoothedAudio, liveAudio, dampFactor);

      _targetColorA.setHex(meta.colorHex);
      _targetColorB.setHex(meta.secondaryHex);
      coreMat.uniforms.uColorA.value.lerp(_targetColorA, dampFactor);
      coreMat.uniforms.uColorB.value.lerp(_targetColorB, dampFactor);
      coreMat.uniforms.uTime.value = prefersReducedMotion ? 0 : elapsed;
      coreMat.uniforms.uEnergy.value = smoothedEnergy;
      coreMat.uniforms.uAudio.value = smoothedAudio;

      const spinRate =
        prefersReducedMotion || currentState === 'offline'
          ? 0.05
          : currentState === 'thinking'
            ? 1.5
            : currentState === 'retrieving'
              ? 1.25
              : currentState === 'listening' || currentState === 'speaking'
                ? 0.9
                : 0.35;

      ringOuter.rotation.z += dt * 0.22 * spinRate;
      ringOuter.rotation.y += dt * 0.11 * spinRate;
      ringMid.rotation.x -= dt * 0.31 * spinRate;
      ringMid.rotation.z += dt * 0.14 * spinRate;
      ringInner.rotation.y += dt * 0.42 * spinRate;
      latticeMesh.rotation.y -= dt * 0.18 * spinRate;
      latticeMesh.rotation.x += dt * 0.09 * spinRate;

      const latticeScale = 1 + smoothedAudio * 0.12;
      latticeMesh.scale.setScalar(latticeScale);
      latticeMat.opacity = currentState === 'offline' ? 0.1 : 0.24 + smoothedEnergy * 0.25;

      // Update orbiting neural nodes + retrieval paths
      const posAttr = pathGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < nodeCount; i++) {
        const s = nodeSeeds[i];
        const angle = s.phase + (prefersReducedMotion ? 0 : elapsed * s.speed * spinRate);
        const r = s.radius + smoothedAudio * 0.22;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle * 0.7 + s.inclination) * (r * 0.58);
        const z = Math.sin(angle) * r;

        _dummy.position.set(x, y, z);
        const nodeScale = currentState === 'offline' ? 0.55 : 0.85 + smoothedEnergy * 0.55;
        _dummy.scale.setScalar(nodeScale);
        _dummy.updateMatrix();
        nodeInstances.setMatrixAt(i, _dummy.matrix);

        // Connect node to core or adjacent node
        posAttr.setXYZ(i * 2, x, y, z);
        posAttr.setXYZ(i * 2 + 1, x * 0.48, y * 0.48, z * 0.48);
      }
      nodeInstances.instanceMatrix.needsUpdate = true;
      posAttr.needsUpdate = true;

      const targetPathOpacity =
        currentState === 'retrieving' ? 0.58 : currentState === 'thinking' ? 0.26 : 0.04;
      pathMat.opacity = THREE.MathUtils.lerp(pathMat.opacity, targetPathOpacity, dampFactor);
      nodeMat.emissive.lerp(_targetColorA, dampFactor);

      renderer.render(scene, camera);

      if (prefersReducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || width;
      const h = container.clientHeight || height;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (prefersReducedMotion) renderer.render(scene, camera);
    };

    window.addEventListener('resize', handleResize);
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      coreGeom.dispose();
      coreMat.dispose();
      latticeEdges.dispose();
      latticeMat.dispose();
      ringOuterGeo.dispose();
      ringMidGeo.dispose();
      ringInnerGeo.dispose();
      ringMatOuter.dispose();
      ringMatMid.dispose();
      ringMatInner.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      pathGeo.dispose();
      pathMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [size]);

  const meta = STATE_META[state];
  const dimensions =
    size === 'hero'
      ? 'h-[260px] w-[260px] sm:h-[310px] sm:w-[310px]'
      : 'h-[112px] w-[112px]';

  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <button
        type="button"
        onClick={onInteract}
        aria-label={`AETHER intelligence orb, current state: ${meta.label}`}
        className={`relative ${dimensions} cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-cyan-400`}
      >
        {webglFailed ? (
          <div className="flex h-full w-full items-center justify-center rounded-full border border-cyan-500/30 bg-radial from-cyan-500/20 via-indigo-950/60 to-[#060913]">
            <div className="h-3/5 w-3/5 rounded-full border border-cyan-400/40 bg-cyan-500/10" />
          </div>
        ) : (
          <div ref={mountRef} className="h-full w-full" />
        )}
      </button>

      <div className={`inline-flex items-center gap-2 font-mono text-xs tracking-wide ${meta.textClass}`}>
        <span aria-hidden="true">{meta.glyph}</span>
        <span>{meta.label}</span>
      </div>
    </div>
  );
}
