import * as THREE from 'three';
import { outlineMaterial, toon } from '../render/toon';
import type { Appearance } from './appearance';

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  /** fase del ciclo de andar */
  phase: number;
}

const BODY_W = { flaco: 0.32, normal: 0.42, fuerte: 0.5, gordo: 0.62 } as const;

function mesh(geo: THREE.BufferGeometry, color: string, outline = false) {
  const m = new THREE.Mesh(geo, toon(color));
  m.castShadow = true;
  if (outline) {
    const o = new THREE.Mesh(geo, outlineMaterial());
    o.scale.setScalar(1.06);
    m.add(o);
  }
  return m;
}

/**
 * Personaje caricaturesco: cabeza grande (≈ 1/3 de la altura), cuerpo de "píldora", brazos y piernas cortos.
 * Geometría muy simple (unos 1.5k triángulos) para poder tener decenas en pantalla en un iPad.
 */
export function buildCharacter(a: Appearance): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const w = BODY_W[a.body];
  const s = a.height;

  // Piernas
  const legGeo = new THREE.CapsuleGeometry(0.09, 0.32, 3, 6);
  const mkLeg = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.55, 0);
    const leg = mesh(legGeo, a.pants);
    leg.position.y = -0.25;
    const shoe = mesh(new THREE.BoxGeometry(0.16, 0.09, 0.26), a.shoes);
    shoe.position.set(0, -0.48, 0.04);
    pivot.add(leg, shoe);
    body.add(pivot);
    return pivot;
  };
  const legL = mkLeg(-w * 0.35);
  const legR = mkLeg(w * 0.35);

  // Torso
  const torso = mesh(new THREE.CapsuleGeometry(w * 0.55, 0.32, 3, 8), a.shirt, true);
  torso.position.y = 0.85;
  torso.scale.set(1, 1, a.body === 'gordo' ? 0.95 : 0.75);
  body.add(torso);

  // Brazos
  const armGeo = new THREE.CapsuleGeometry(0.07, 0.3, 3, 6);
  const mkArm = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.05, 0);
    const arm = mesh(armGeo, a.shirt);
    arm.position.y = -0.2;
    const hand = mesh(new THREE.SphereGeometry(0.075, 8, 6), a.skin);
    hand.position.y = -0.42;
    pivot.add(arm, hand);
    body.add(pivot);
    return pivot;
  };
  const armL = mkArm(-(w * 0.55 + 0.09));
  const armR = mkArm(w * 0.55 + 0.09);

  // Cabeza
  const head = new THREE.Group();
  head.position.y = 1.48;
  body.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.34, 14, 10), a.skin, true);
  skull.scale.set(1, 1.05, 0.95);
  head.add(skull);

  // Orejas
  const earScale = { normales: 1, grandes: 1.6, enormes: 2.4 }[a.ears];
  for (const side of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.07, 8, 6), a.skin);
    ear.scale.set(0.5, 1, 0.8).multiplyScalar(earScale);
    ear.position.set(side * 0.33, 0, 0);
    head.add(ear);
  }

  // Ojos
  const eyeSize = { redondos: 0.07, pequeños: 0.045, grandes: 0.095, dormidos: 0.07 }[a.eyes];
  for (const side of [-1, 1]) {
    const white = mesh(new THREE.SphereGeometry(eyeSize, 10, 8), '#ffffff');
    white.position.set(side * 0.12, 0.06, 0.28);
    if (a.eyes === 'dormidos') white.scale.y = 0.45;
    const pupil = mesh(new THREE.SphereGeometry(eyeSize * 0.5, 8, 6), a.eyeColor);
    pupil.position.set(0, 0, eyeSize * 0.75);
    white.add(pupil);
    head.add(white);
    // Cejas
    const brow = mesh(new THREE.BoxGeometry(0.13, a.brows === 'gruesas' ? 0.045 : 0.025, 0.03), a.hairColor);
    brow.position.set(side * 0.12, 0.17 + (a.brows === 'sorprendidas' ? 0.04 : 0), 0.3);
    if (a.brows === 'enfadadas') brow.rotation.z = side * 0.35;
    head.add(brow);
  }

  // Nariz
  const nose =
    a.nose === 'grande'
      ? mesh(new THREE.SphereGeometry(0.08, 8, 6), a.skin)
      : a.nose === 'aguileña'
        ? mesh(new THREE.ConeGeometry(0.05, 0.16, 6), a.skin)
        : a.nose === 'chata'
          ? mesh(new THREE.SphereGeometry(0.06, 8, 6), a.skin)
          : mesh(new THREE.SphereGeometry(0.045, 8, 6), a.skin);
  nose.position.set(0, -0.03, 0.34);
  if (a.nose === 'aguileña') nose.rotation.x = Math.PI / 2;
  if (a.nose === 'chata') nose.scale.z = 0.5;
  head.add(nose);

  // Boca
  const mouthW = a.mouth === 'sonrisa' ? 0.16 : a.mouth === 'abierta' ? 0.1 : 0.12;
  const mouth = mesh(new THREE.BoxGeometry(mouthW, a.mouth === 'abierta' ? 0.07 : 0.025, 0.02), '#5a2323');
  mouth.position.set(0, -0.15, 0.31);
  if (a.mouth === 'mueca') mouth.rotation.z = 0.25;
  head.add(mouth);

  // Pelo
  if (a.hair !== 'calvo') {
    const cap = mesh(new THREE.SphereGeometry(0.355, 14, 8, 0, Math.PI * 2, 0, Math.PI * (a.hair === 'rapado' ? 0.3 : 0.45)), a.hairColor);
    cap.position.y = 0.02;
    cap.rotation.x = -0.25;
    head.add(cap);
    if (a.hair === 'largo') {
      const back = mesh(new THREE.BoxGeometry(0.6, 0.55, 0.2), a.hairColor);
      back.position.set(0, -0.15, -0.22);
      head.add(back);
    } else if (a.hair === 'cresta') {
      const c = mesh(new THREE.BoxGeometry(0.08, 0.22, 0.55), a.hairColor);
      c.position.set(0, 0.38, 0);
      head.add(c);
    } else if (a.hair === 'moño') {
      const b = mesh(new THREE.SphereGeometry(0.12, 8, 6), a.hairColor);
      b.position.set(0, 0.32, -0.18);
      head.add(b);
    } else if (a.hair === 'rizos') {
      for (let i = 0; i < 7; i++) {
        const r = mesh(new THREE.SphereGeometry(0.1, 6, 5), a.hairColor);
        const ang = (i / 7) * Math.PI * 2;
        r.position.set(Math.cos(ang) * 0.24, 0.24, Math.sin(ang) * 0.2 - 0.03);
        head.add(r);
      }
    }
  }

  // Vello facial
  if (a.facialHair === 'bigote' || a.facialHair === 'barba' || a.facialHair === 'barba-larga') {
    const m = mesh(new THREE.BoxGeometry(0.22, 0.05, 0.05), a.hairColor);
    m.position.set(0, -0.09, 0.32);
    head.add(m);
  }
  if (a.facialHair === 'perilla') {
    const p = mesh(new THREE.BoxGeometry(0.08, 0.1, 0.06), a.hairColor);
    p.position.set(0, -0.26, 0.28);
    head.add(p);
  }
  if (a.facialHair === 'barba' || a.facialHair === 'barba-larga') {
    const b = mesh(new THREE.SphereGeometry(0.3, 10, 6, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), a.hairColor);
    b.position.set(0, -0.04, 0.03);
    if (a.facialHair === 'barba-larga') b.scale.y = 1.8;
    head.add(b);
  }

  // Gafas
  if (a.glasses) {
    for (const side of [-1, 1]) {
      const lens = mesh(new THREE.TorusGeometry(0.075, 0.015, 4, 10), '#202020');
      lens.position.set(side * 0.12, 0.06, 0.33);
      head.add(lens);
    }
  }

  body.scale.setScalar(s);
  return { root, body, head, legL, legR, armL, armR, phase: 0 };
}

/** Anima el ciclo de andar en función de la velocidad (m/s). */
export function animateWalk(rig: CharacterRig, speed: number, dt: number) {
  const moving = speed > 0.1;
  rig.phase += dt * (moving ? 2.2 + speed * 1.4 : 0);
  const amp = moving ? Math.min(0.9, 0.35 + speed * 0.1) : 0;
  const sw = Math.sin(rig.phase) * amp;
  const lerp = (o: THREE.Object3D, v: number) => (o.rotation.x += (v - o.rotation.x) * Math.min(1, dt * 12));
  lerp(rig.legL, sw);
  lerp(rig.legR, -sw);
  lerp(rig.armL, -sw * 0.8);
  lerp(rig.armR, sw * 0.8);
  rig.body.position.y = moving ? Math.abs(Math.cos(rig.phase)) * 0.06 * amp : 0;
  rig.head.rotation.z = moving ? Math.sin(rig.phase) * 0.05 : 0;
}
