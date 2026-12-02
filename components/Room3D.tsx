"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const PRESETS = [
  { label: "全景", yaw: 0, pitch: -0.09, zoom: 1.4, fov: 56 },
  { label: "沙发", yaw: 0.34, pitch: -0.03, zoom: 1.0, fov: 46 },
  { label: "电视", yaw: -0.42, pitch: 0.02, zoom: 1.0, fov: 46 },
];

interface Room3DProps {
  /** 可交互：点击茶几触发动作；编辑器里则选中热区元素 */
  interactive: boolean;
  hint?: string;
  onPick?: () => void;
  onSelect?: () => void;
  /** WebGL 不可用时回退到 2D 场景 */
  onFail?: () => void;
}

/**
 * 低多边形客厅：纯 three.js 基础几何体，不依赖外部模型文件。
 * 相机固定在一个“坐在沙发对面”的视角，轻微呼吸感。
 */
export function Room3D({ interactive, hint, onPick, onSelect, onFail }: Room3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [preset, setPreset] = useState<string>("全景");
  const view = useRef({
    yaw: 0,
    pitch: -0.09,
    zoom: 1.4,
    fov: 56,
    goalYaw: 0,
    goalPitch: -0.09,
    goalZoom: 1.4,
    goalFov: 56,
  });
  const cb = useRef({ interactive, onPick, onSelect, onFail });
  cb.current = { interactive, onPick, onSelect, onFail };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = mount.clientWidth || 390;
    const height = mount.clientHeight || 760;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0d0a14, 7, 18);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 60);
    const target = new THREE.Vector3(0.0, 0.92, -1.6);
    const basePos = new THREE.Vector3(0.85, 1.62, 5.0);
    const baseOffset = basePos.clone().sub(target);
    const radius = baseOffset.length();
    const baseTheta = Math.atan2(baseOffset.x, baseOffset.z);
    const basePhi = Math.acos(baseOffset.y / radius);
    camera.fov = PRESETS[0].fov;
    camera.updateProjectionMatrix();
    camera.position.copy(basePos);
    camera.lookAt(target);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (err) {
      console.error("[Room3D] WebGL 不可用，回退 2D", err);
      cb.current.onFail?.();
      return;
    }
    const onContextLost = (e: Event) => {
      e.preventDefault();
      cb.current.onFail?.();
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    renderer.domElement.style.display = "block";
    mount.appendChild(renderer.domElement);

    /* ---------------- 材质 ---------------- */
    const mat = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.02, flatShading: true, ...opts });

    const floorMat = mat(0x3a2c44, { roughness: 0.92 });
    const wallMat = mat(0x2b2138, { roughness: 1 });
    const sofaMat = mat(0x5b4778);
    const cushionMat = mat(0x7d63a8);
    const woodMat = mat(0x5b3a2c);
    const legMat = mat(0x33201a);
    const rugMat = mat(0x4b2d55, { roughness: 1 });

    /* ---------------- 房间 ---------------- */
    const room = new THREE.Group();
    scene.add(room);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    room.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(9, 6, 0.2), wallMat);
    backWall.position.set(0, 3, -3.1);
    backWall.receiveShadow = true;
    room.add(backWall);

    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 6, 7), wallMat);
    sideWall.position.set(-4.4, 3, 0);
    room.add(sideWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 6, 7), wallMat);
    rightWall.position.set(4.4, 3, 0);
    rightWall.receiveShadow = true;
    room.add(rightWall);

    /* ---------------- 地毯 ---------------- */
    const rug = new THREE.Mesh(new THREE.CircleGeometry(2.05, 40), rugMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.15, 0.012, -0.2);
    rug.receiveShadow = true;
    room.add(rug);

    /* ---------------- 沙发 ---------------- */
    const sofa = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.42, 1.0), sofaMat);
    seat.position.set(0, 0.32, 0);
    seat.castShadow = true;
    seat.receiveShadow = true;
    sofa.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.78, 0.24), sofaMat);
    back.position.set(0, 0.72, -0.52);
    back.castShadow = true;
    sofa.add(back);

    for (const dx of [-1.28, 1.28]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 1.0), sofaMat);
      arm.position.set(dx, 0.44, 0);
      arm.castShadow = true;
      sofa.add(arm);
    }
    for (const dx of [-0.62, 0.62]) {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.78), cushionMat);
      cushion.position.set(dx, 0.58, 0.02);
      cushion.castShadow = true;
      sofa.add(cushion);
    }
    // 沙发上的毯子
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.9), mat(0x7a4a5e));
    blanket.position.set(0.95, 0.5, 0.04);
    blanket.rotation.z = 0.04;
    sofa.add(blanket);

    sofa.position.set(-1.55, 0, -2.15);
    room.add(sofa);

    /* ---------------- 茶几（可点） ---------------- */
    const tableGroup = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.09, 0.95), woodMat);
    top.position.y = 0.42;
    top.castShadow = true;
    top.receiveShadow = true;
    tableGroup.add(top);

    for (const [dx, dz] of [
      [-0.65, -0.36],
      [0.65, -0.36],
      [-0.65, 0.36],
      [0.65, 0.36],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.4, 0.08), legMat);
      leg.position.set(dx, 0.2, dz);
      leg.castShadow = true;
      tableGroup.add(leg);
    }

    // 关东煮
    const snack = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.16, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xd98b4a, emissive: 0x3a1d08, emissiveIntensity: 0.6, roughness: 0.7 }),
    );
    snack.position.set(0.1, 0.54, 0.05);
    snack.castShadow = true;
    tableGroup.add(snack);

    for (const dx of [-0.38, -0.2]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.11, 12), mat(0xd9cdbb));
      cup.position.set(dx, 0.5, -0.14);
      cup.castShadow = true;
      tableGroup.add(cup);
    }
    const napkin = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.14), mat(0xe8dcc8));
    napkin.rotation.x = -Math.PI / 2;
    napkin.position.set(0.33, 0.467, 0.2);
    tableGroup.add(napkin);

    // 热区提示环
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.34, 32),
      new THREE.MeshBasicMaterial({ color: 0xffb86b, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0.1, 0.435, 0.05);
    tableGroup.add(ring);

    tableGroup.position.set(0.35, 0, -0.1);
    tableGroup.rotation.y = -0.08;
    room.add(tableGroup);

    /* ---------------- 电视 ---------------- */
    const tv = new THREE.Group();
    const tvBody = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.14, 0.08), mat(0x08070c));
    tvBody.position.set(0, 0, 0);
    tv.add(tvBody);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.78, 0.94),
      new THREE.MeshStandardMaterial({ color: 0x0e1524, emissive: 0x2a3a66, emissiveIntensity: 0.75, roughness: 0.35 }),
    );
    screen.position.set(0, 0, 0.05);
    tv.add(screen);
    const tvStand = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 0.42), mat(0x1a1520));
    tvStand.position.set(0, -0.85, 0.12);
    tvStand.castShadow = true;
    tv.add(tvStand);
    const tvStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.03),
      new THREE.MeshBasicMaterial({ color: 0x7c5cff, transparent: true, opacity: 0.7 }),
    );
    tvStrip.position.set(0, -0.6, 0.2);
    tv.add(tvStrip);
    tv.position.set(1.85, 1.75, -2.9);
    tv.rotation.y = -0.22;
    room.add(tv);

    /* ---------------- 落地灯 ---------------- */
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 10), mat(0x2a2233));
    pole.position.y = 0.75;
    lamp.add(pole);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.5, 14, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xffb86b,
        emissive: 0xffa04a,
        emissiveIntensity: 0.85,
        roughness: 0.6,
        side: THREE.DoubleSide,
      }),
    );
    shade.position.y = 1.55;
    lamp.add(shade);
    lamp.position.set(2.55, 0, -0.85);
    room.add(lamp);

    /* ---------------- 边几 + 主机 ---------------- */
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.6), woodMat);
    desk.position.set(3.1, 0.55, -1.3);
    room.add(desk);
    const pc = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.5), mat(0x15121c));
    pc.position.set(3.1, 0.27, -1.3);
    room.add(pc);
    const pcGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.4),
      new THREE.MeshBasicMaterial({ color: 0x7c5cff, transparent: true, opacity: 0.75 }),
    );
    pcGlow.position.set(3.1, 0.3, -1.04);
    room.add(pcGlow);

    /* ---------------- 绿植 ---------------- */
    const plant = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.3, 12), mat(0x4a3548));
    pot.position.y = 0.15;
    plant.add(pot);
    for (const [dx, dy, dz, rot] of [
      [0, 0.62, 0, 0],
      [0.12, 0.55, 0.06, 0.5],
      [-0.11, 0.52, -0.05, -0.6],
    ]) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.52, 6), mat(0x3f6b55, { flatShading: true }));
      leaf.position.set(dx, dy, dz);
      leaf.rotation.z = rot;
      plant.add(leaf);
    }
    plant.position.set(-3.1, 0, -1.2);
    room.add(plant);

    /* ---------------- 灯光 ---------------- */
    scene.add(new THREE.AmbientLight(0x6b5a80, 1.9));
    scene.add(new THREE.HemisphereLight(0x9d8cff, 0x3a2c3f, 0.9));

    const lampLight = new THREE.PointLight(0xffb86b, 42, 11, 2);
    lampLight.position.set(2.55, 1.55, -0.85);
    lampLight.castShadow = true;
    lampLight.shadow.mapSize.set(512, 512);
    scene.add(lampLight);

    const windowLight = new THREE.DirectionalLight(0x8d9cff, 1.5);
    windowLight.position.set(-2.3, 2.4, -2.0);
    windowLight.target.position.set(0.2, 0.4, 0);
    windowLight.castShadow = true;
    windowLight.shadow.mapSize.set(1024, 1024);
    windowLight.shadow.camera.left = -4;
    windowLight.shadow.camera.right = 4;
    windowLight.shadow.camera.top = 4;
    windowLight.shadow.camera.bottom = -2;
    scene.add(windowLight);
    scene.add(windowLight.target);

    const tvLight = new THREE.PointLight(0x4a6bff, 10, 6, 2);
    tvLight.position.set(1.85, 1.6, -2.3);
    scene.add(tvLight);

    // 茶几上方补一盏暖光，突出可交互物件
    const tableLight = new THREE.PointLight(0xffd0a0, 7, 4, 2);
    tableLight.position.set(0.4, 2.0, 0.1);
    scene.add(tableLight);

    /* ---------------- 射线拾取 ---------------- */
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hovering = false;

    const setPointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const hitTable = () => {
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(tableGroup.children, false);
      return hits.length > 0;
    };

    let dragging = false;
    let moved = 0;
    let lastPickAt = 0;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      moved = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.setPointerCapture?.(e.pointerId);
      renderer.domElement.style.cursor = "grabbing";
    };

    const onMove = (e: PointerEvent) => {
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        moved += Math.abs(dx) + Math.abs(dy);
        view.current.yaw = THREE.MathUtils.clamp(view.current.yaw - dx * 0.0032, -0.5, 0.5);
        view.current.pitch = THREE.MathUtils.clamp(view.current.pitch + dy * 0.0016, -0.09, 0.09);
        view.current.goalYaw = view.current.yaw;
        view.current.goalPitch = view.current.pitch;
        setPreset("");
        return;
      }
      if (!cb.current.interactive) return;
      setPointer(e);
      const hit = hitTable();
      if (hit !== hovering) {
        hovering = hit;
        setHovered(hit);
        renderer.domElement.style.cursor = hit ? "pointer" : "grab";
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      renderer.domElement.style.cursor = "grab";
      renderer.domElement.releasePointerCapture?.(e.pointerId);
      // 拖动超过阈值就不算点击，避免看房间时误触
      if (moved > 10) return;
      // 双击复位时，第二下不再触发拾取
      const now = performance.now();
      if (now - lastPickAt < 320) return;
      setPointer(e);
      if (!hitTable()) return;
      lastPickAt = now;
      if (cb.current.interactive) cb.current.onPick?.();
      else cb.current.onSelect?.();
    };

    const onDoubleClick = (e: MouseEvent) => {
      e.preventDefault();
      view.current.goalYaw = PRESETS[0].yaw;
      view.current.goalPitch = PRESETS[0].pitch;
      view.current.goalZoom = PRESETS[0].zoom;
      view.current.goalFov = PRESETS[0].fov;
      setPreset(PRESETS[0].label);
    };

    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("dblclick", onDoubleClick);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.style.cursor = "grab";

    /* ---------------- 动画 ---------------- */
    const clock = new THREE.Clock();
    let raf = 0;
    const animate = () => {
      const t = clock.getElapsedTime();
      view.current.yaw += (view.current.goalYaw - view.current.yaw) * 0.12;
      view.current.pitch += (view.current.goalPitch - view.current.pitch) * 0.12;
      view.current.zoom += (view.current.goalZoom - view.current.zoom) * 0.09;
      view.current.fov += (view.current.goalFov - view.current.fov) * 0.09;
      const camRadius = radius * view.current.zoom;
      const theta = baseTheta + view.current.yaw + Math.sin(t * 0.16) * 0.006;
      const phi = THREE.MathUtils.clamp(basePhi + view.current.pitch + Math.sin(t * 0.23) * 0.002, 1.2, 1.62);
      camera.position.set(
        target.x + camRadius * Math.sin(phi) * Math.sin(theta),
        target.y + camRadius * Math.cos(phi),
        target.z + camRadius * Math.sin(phi) * Math.cos(theta),
      );
      camera.lookAt(target);
      if (Math.abs(camera.fov - view.current.fov) > 0.05) {
        camera.fov = view.current.fov;
        camera.updateProjectionMatrix();
      }
      const pulse = 1 + Math.sin(t * 2.2) * 0.06;
      ring.scale.set(pulse, pulse, pulse);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(t * 2.2) * 0.15;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    animate();

    const resize = () => {
      const w = mount.clientWidth || width;
      const h = mount.clientHeight || height;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("dblclick", onDoubleClick);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerup", onUp);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else if (material) material.dispose();
      });
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="room3d">
      <div ref={mountRef} className="room3d-canvas" />
      {interactive && (
        <div className="room3d-presets">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className={`room3d-preset ${preset === p.label ? "is-active" : ""}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                view.current.goalYaw = p.yaw;
                view.current.goalPitch = p.pitch;
                view.current.goalZoom = p.zoom;
                view.current.goalFov = p.fov;
                setPreset(p.label);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
      {interactive && (
        <div className={`room3d-hint ${hovered ? "is-hot" : ""}`}>
          <span className="room3d-dot" />
          {hovered ? "点一下，把夜宵放下" : hint || "拖动看看房间，点茶几放下夜宵"}
        </div>
      )}
    </div>
  );
}

export default Room3D;
