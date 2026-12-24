"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export interface Tower {
  readonly country: "CO" | "CL" | "PE";
  /** Revenue in USD; drives the height on a log scale. */
  readonly value: number;
}

const COLOR = { CO: 0xf4b400, CL: 0x2b59c3, PE: 0xd7263d } as const;
const ORDER = ["CO", "CL", "PE"] as const;

/**
 * Three small skylines, one per country, each building a company sized by
 * revenue. Decorative: the table below carries every number.
 */
export function Towers({ towers }: { towers: readonly Tower[] }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(14, 11.5, 17);
    camera.lookAt(0, 1.1, 0);

    scene.add(new THREE.HemisphereLight(0xfffdf5, 0xd9d2c2, 2.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(6, 12, 4);
    scene.add(sun);

    const city = new THREE.Group();
    city.rotation.y = 0.9;
    scene.add(city);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(7.2, 64),
      new THREE.MeshStandardMaterial({ color: 0xebe6da, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    city.add(ground);

    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.translate(0, 0.5, 0);
    const max = Math.log10(Math.max(...towers.map((t) => t.value), 10));
    const min = Math.log10(Math.max(Math.min(...towers.map((t) => t.value)), 1));
    const bars: { mesh: THREE.Mesh; height: number; delay: number }[] = [];

    ORDER.forEach((country, ci) => {
      const angle = (ci / ORDER.length) * Math.PI * 2 - Math.PI / 2;
      const cx = Math.cos(angle) * 3.6;
      const cz = Math.sin(angle) * 3.6;
      const material = new THREE.MeshStandardMaterial({
        color: COLOR[country],
        roughness: 0.55,
        metalness: 0.05,
      });
      const mine = towers
        .filter((t) => t.country === country)
        .sort((a, b) => b.value - a.value)
        .slice(0, 25);
      const side = Math.ceil(Math.sqrt(mine.length));
      mine.forEach((t, i) => {
        // Spiral the tallest towards the middle of each block.
        const row = Math.floor(i / side);
        const col = i % side;
        const x = cx + (col - (side - 1) / 2) * 0.52;
        const z = cz + (row - (side - 1) / 2) * 0.52;
        const norm = (Math.log10(Math.max(t.value, 1)) - min) / Math.max(max - min, 1e-6);
        const height = 0.25 + norm ** 2 * 4.2;
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, 0, z);
        mesh.scale.set(0.4, reduce ? height : 0.001, 0.4);
        city.add(mesh);
        bars.push({ mesh, height, delay: ci * 0.18 + i * 0.012 });
      });
    });

    const resize = () => {
      const { width, height } = el.getBoundingClientRect();
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let pointer = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer = ((e.clientX - r.left) / r.width - 0.5) * 0.6;
    };
    el.addEventListener("pointermove", onMove);

    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      for (const b of bars) {
        const p = Math.min(Math.max((t - b.delay) / 0.9, 0), 1);
        const eased = 1 - (1 - p) ** 3;
        b.mesh.scale.y = Math.max(b.height * eased, 0.001);
      }
      city.rotation.y += (0.9 + pointer + t * 0.05 - city.rotation.y) * 0.04;
      renderer.render(scene, camera);
      frame = requestAnimationFrame(tick);
    };
    if (reduce) {
      city.rotation.y = 0.9;
      renderer.render(scene, camera);
    } else frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      el.removeEventListener("pointermove", onMove);
      geometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [towers]);

  return (
    <div ref={host} className="h-full w-full [&>canvas]:h-full [&>canvas]:w-full" aria-hidden />
  );
}
