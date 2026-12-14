import * as THREE from 'three';
import { flat } from './materials';

/** Personaje caricaturesco estilo Schedule I: cabeza muy grande, cuerpo de alubia, extremidades cortas. */
export interface Look {
  name: string;
  height: number; // escala total (1 = normal)
  width: number; // anchura del cuerpo (1 = normal, 1.6 = gordo)
  skin: string;
  hair: 'calvo' | 'corto' | 'largo' | 'rizado' | 'flequillo' | 'pelado' | 'cresta';
  hairColor: string;
  beard: 'nada' | 'bigote' | 'bigotazo' | 'barba' | 'perilla';
  eyes: number; // tamaño de ojos 0.7–1.4
  eyeColor: string;
  brows: 'normal' | 'enfadadas' | 'tristes' | 'gruesas';
  nose: 'boton' | 'grande' | 'larga' | 'patata';
  mouth: 'sonrisa' | 'seria' | 'abierta' | 'mueca' | 'dientes';
  ears: number; // 1 normal, 2.5 enormes
  glasses: 'no' | 'redondas' | 'cuadradas' | 'sol';
  top: string;
  topKind: 'camiseta' | 'sudadera' | 'chaqueta' | 'traje';
  bottom: string;
  shoes: string;
  cap?: string;
  chain?: boolean;
}

const seg = (n: number) => n; // segmentos: suaves pero baratos

function part(geo: THREE.BufferGeometry, color: string) {
  const m = new THREE.Mesh(geo, flat(color));
  m.castShadow = true;
  return m;
}

export interface Rig { root: THREE.Group; body: THREE.Group; head: THREE.Group; legs: THREE.Object3D[]; arms: THREE.Object3D[]; phase: number }

export function buildLook(l: Look): Rig {
  const root = new THREE.Group();
  root.name = l.name;
  const body = new THREE.Group();
  root.add(body);
  const W = l.width;

  // Piernas cortas y zapatos redondeados
  const legs: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.13 * Math.min(W, 1.4), 0.5, 0);
    const leg = part(new THREE.CapsuleGeometry(0.1, 0.26, 4, seg(10)), l.bottom);
    leg.position.y = -0.22;
    const shoe = part(new THREE.SphereGeometry(0.13, seg(12), 8), l.shoes);
    shoe.scale.set(0.95, 0.6, 1.4);
    shoe.position.set(0, -0.44, 0.05);
    pivot.add(leg, shoe);
    body.add(pivot);
    legs.push(pivot);
  }

  // Cuerpo de "alubia"
  const torso = part(new THREE.SphereGeometry(0.34, seg(18), 14), l.top);
  torso.scale.set(W * 0.95, 1.12, W * 0.72 + 0.08);
  torso.position.y = 0.86;
  body.add(torso);
  if (l.topKind === 'sudadera') {
    const pocket = part(new THREE.BoxGeometry(0.34 * W, 0.12, 0.05), shade(l.top, -0.12));
    pocket.position.set(0, 0.74, 0.27 * (W * 0.72 + 0.08) / 0.8);
    body.add(pocket);
    const hood = part(new THREE.TorusGeometry(0.2, 0.07, 8, 16), shade(l.top, -0.08));
    hood.rotation.x = Math.PI / 2;
    hood.position.set(0, 1.18, -0.05);
    body.add(hood);
  }
  if (l.topKind === 'chaqueta' || l.topKind === 'traje') {
    const shirt = part(new THREE.BoxGeometry(0.16, 0.42, 0.05), l.topKind === 'traje' ? '#ffffff' : '#e8e1d0');
    shirt.position.set(0, 0.92, 0.25 * (W * 0.72 + 0.08) / 0.62);
    body.add(shirt);
    if (l.topKind === 'traje') {
      const tie = part(new THREE.BoxGeometry(0.05, 0.3, 0.04), '#b3263a');
      tie.position.set(0, 0.92, 0.27 * (W * 0.72 + 0.08) / 0.6);
      body.add(tie);
    }
  }
  if (l.chain) {
    const ch = part(new THREE.TorusGeometry(0.17, 0.018, 6, 20), '#ffd34a');
    ch.rotation.x = Math.PI / 2.4;
    ch.position.set(0, 1.08, 0.08);
    body.add(ch);
  }

  // Brazos finos con manos redondas
  const arms: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * (0.3 * W + 0.06), 1.07, 0);
    pivot.rotation.z = s * 0.12;
    const arm = part(new THREE.CapsuleGeometry(0.075, 0.3, 4, seg(10)), l.topKind === 'camiseta' ? l.skin : l.top);
    arm.position.y = -0.2;
    const sleeve = l.topKind === 'camiseta' ? part(new THREE.CapsuleGeometry(0.088, 0.08, 4, seg(10)), l.top) : null;
    if (sleeve) sleeve.position.y = -0.06;
    const hand = part(new THREE.SphereGeometry(0.09, seg(12), 8), l.skin);
    hand.position.y = -0.43;
    pivot.add(arm, hand);
    if (sleeve) pivot.add(sleeve);
    body.add(pivot);
    arms.push(pivot);
  }

  // Cabeza grande
  const head = new THREE.Group();
  head.position.y = 1.5;
  body.add(head);
  const skull = part(new THREE.SphereGeometry(0.36, seg(24), 18), l.skin);
  skull.scale.set(1, 1.02, 0.96);
  head.add(skull);

  for (const s of [-1, 1]) {
    // Orejas
    const ear = part(new THREE.SphereGeometry(0.075, 12, 8), l.skin);
    ear.scale.set(0.45 * l.ears ** 0.4, l.ears, 0.85 * l.ears ** 0.8);
    ear.position.set(s * (0.34 + 0.05 * l.ears), 0.02, -0.02);
    ear.rotation.y = s * 0.5 * Math.min(1, l.ears - 1);
    head.add(ear);
    // Ojos grandes y expresivos
    const e = 0.085 * l.eyes;
    const white = part(new THREE.SphereGeometry(e, 16, 12), '#ffffff');
    white.scale.set(0.85, 1.15, 0.6);
    white.position.set(s * 0.13, 0.06, 0.31);
    head.add(white);
    const pupil = part(new THREE.SphereGeometry(e * 0.55, 12, 10), l.eyeColor === '#000000' ? '#16141a' : l.eyeColor);
    pupil.scale.set(0.9, 1.1, 0.6);
    pupil.position.set(s * 0.125, 0.05, 0.31 + e * 0.42);
    head.add(pupil);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(e * 0.17, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    shine.position.set(s * 0.125 + e * 0.18, 0.05 + e * 0.25, 0.31 + e * 0.62);
    head.add(shine);
    // Cejas
    const bw = l.brows === 'gruesas' ? 0.05 : 0.032;
    const brow = part(new THREE.CapsuleGeometry(bw / 2, 0.11, 4, 8), l.hairColor === '#f0d878' ? '#c8a24a' : l.hairColor);
    brow.rotation.z = Math.PI / 2 + (l.brows === 'enfadadas' ? s * 0.4 : l.brows === 'tristes' ? -s * 0.35 : s * 0.08);
    brow.position.set(s * 0.13, 0.06 + e * 1.25 + 0.03, 0.33);
    head.add(brow);
  }

  // Nariz
  const noseGeo =
    l.nose === 'grande' ? new THREE.SphereGeometry(0.085, 12, 10)
      : l.nose === 'larga' ? new THREE.CapsuleGeometry(0.045, 0.1, 4, 8)
        : l.nose === 'patata' ? new THREE.SphereGeometry(0.07, 12, 10)
          : new THREE.SphereGeometry(0.05, 12, 8);
  const nose = part(noseGeo, shade(l.skin, -0.05));
  nose.position.set(0, -0.04, 0.36);
  if (l.nose === 'larga') { nose.rotation.x = Math.PI / 2.4; nose.position.z = 0.39; }
  if (l.nose === 'patata') nose.scale.set(1.3, 1, 0.9);
  head.add(nose);

  // Boca
  const mouthColor = '#5b1f2a';
  if (l.mouth === 'sonrisa' || l.mouth === 'dientes') {
    const m = part(new THREE.TorusGeometry(0.085, 0.018, 6, 16, Math.PI), mouthColor);
    m.rotation.z = Math.PI;
    m.position.set(0, -0.13, 0.33);
    head.add(m);
    if (l.mouth === 'dientes') {
      const t = part(new THREE.BoxGeometry(0.12, 0.035, 0.02), '#ffffff');
      t.position.set(0, -0.17, 0.335);
      head.add(t);
    }
  } else if (l.mouth === 'abierta') {
    const m = part(new THREE.SphereGeometry(0.06, 12, 8), mouthColor);
    m.scale.set(1.2, 0.9, 0.4);
    m.position.set(0, -0.16, 0.33);
    head.add(m);
  } else {
    const m = part(new THREE.CapsuleGeometry(0.016, 0.1, 4, 8), mouthColor);
    m.rotation.z = Math.PI / 2 + (l.mouth === 'mueca' ? 0.3 : 0);
    m.position.set(0.01, -0.16, 0.34);
    head.add(m);
  }

  // Pelo
  const hc = l.hairColor;
  if (l.hair !== 'calvo') {
    const cover = l.hair === 'pelado' ? 0.33 : 0.47;
    const cap = part(new THREE.SphereGeometry(0.375, 24, 12, 0, Math.PI * 2, 0, Math.PI * cover), hc);
    cap.rotation.x = -0.32;
    cap.position.y = 0.015;
    head.add(cap);
    if (l.hair === 'flequillo') {
      const f = part(new THREE.CapsuleGeometry(0.07, 0.38, 4, 8), hc);
      f.rotation.z = Math.PI / 2 - 0.15;
      f.position.set(0.02, 0.24, 0.27);
      head.add(f);
    }
    if (l.hair === 'largo') {
      const back = part(new THREE.CapsuleGeometry(0.3, 0.35, 6, 16), hc);
      back.scale.set(1.05, 1, 0.55);
      back.position.set(0, -0.18, -0.16);
      head.add(back);
    }
    if (l.hair === 'rizado') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const c = part(new THREE.SphereGeometry(0.12, 10, 8), hc);
        c.position.set(Math.cos(a) * 0.27, 0.2 + Math.sin(i * 1.7) * 0.04, Math.sin(a) * 0.24 - 0.05);
        head.add(c);
      }
    }
    if (l.hair === 'cresta') {
      const c = part(new THREE.CapsuleGeometry(0.06, 0.4, 4, 8), hc);
      c.rotation.x = Math.PI / 2;
      c.position.set(0, 0.4, -0.02);
      head.add(c);
    }
  }
  if (l.cap) {
    const crown = part(new THREE.SphereGeometry(0.385, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), l.cap);
    crown.rotation.x = -0.2;
    crown.position.y = 0.03;
    const visor = part(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 16, 1, false, -Math.PI / 2, Math.PI), l.cap);
    visor.scale.set(1, 1, 1.4);
    visor.position.set(0, 0.17, 0.26);
    head.add(crown, visor);
  }
  // Vello facial
  if (l.beard === 'bigote' || l.beard === 'bigotazo') {
    const big = l.beard === 'bigotazo';
    for (const s of [-1, 1]) {
      const m = part(new THREE.CapsuleGeometry(big ? 0.035 : 0.022, big ? 0.13 : 0.07, 4, 8), hc);
      m.rotation.z = Math.PI / 2 + s * (big ? 0.5 : 0.25);
      m.position.set(s * (big ? 0.075 : 0.05), -0.1 - (big ? 0.02 : 0), 0.35);
      head.add(m);
    }
  }
  if (l.beard === 'barba') {
    const b = part(new THREE.SphereGeometry(0.375, 20, 10, -Math.PI * 0.15, Math.PI * 1.3, Math.PI * 0.55, Math.PI * 0.4), hc);
    b.position.set(0, 0.0, 0.0);
    head.add(b);
  }
  if (l.beard === 'perilla') {
    const p = part(new THREE.SphereGeometry(0.06, 10, 8), hc);
    p.scale.set(0.9, 1.1, 0.7);
    p.position.set(0, -0.33, 0.21);
    head.add(p);
  }
  // Gafas
  if (l.glasses !== 'no') {
    const frame = l.glasses === 'sol' ? '#111111' : '#2b2b2b';
    for (const s of [-1, 1]) {
      const r = 0.075 * Math.max(1, l.eyes * 0.95);
      const lens = l.glasses === 'cuadradas'
        ? part(new THREE.TorusGeometry(r, 0.014, 4, 4), frame)
        : part(new THREE.TorusGeometry(r, 0.014, 6, 18), frame);
      if (l.glasses === 'cuadradas') lens.rotation.z = Math.PI / 4;
      lens.position.set(s * 0.13, 0.06, 0.4);
      head.add(lens);
      if (l.glasses === 'sol') {
        const g = part(new THREE.CircleGeometry(r, 16), '#1b1b22');
        g.position.set(s * 0.13, 0.06, 0.405);
        head.add(g);
      }
    }
    const bridge = part(new THREE.BoxGeometry(0.08, 0.014, 0.014), frame);
    bridge.position.set(0, 0.07, 0.4);
    head.add(bridge);
  }

  body.scale.setScalar(l.height);
  return { root, body, head, legs, arms, phase: 0 };
}

export function shade(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amt)));
  return '#' + c.getHexString();
}

/** Andar: piernas y brazos alternos con rebote (cartoon). */
export function walk(rig: Rig, speed: number, dt: number) {
  rig.phase += dt * (speed > 0.05 ? 3 + speed * 1.6 : 0);
  const amp = speed > 0.05 ? Math.min(0.8, 0.4 + speed * 0.1) : 0;
  const sw = Math.sin(rig.phase) * amp;
  rig.legs[0].rotation.x = sw;
  rig.legs[1].rotation.x = -sw;
  rig.arms[0].rotation.x = -sw * 0.9;
  rig.arms[1].rotation.x = sw * 0.9;
  rig.body.position.y = Math.abs(Math.cos(rig.phase)) * 0.07 * amp;
}

/** Reposo: respiración y pequeño balanceo de cabeza. */
export function idle(rig: Rig, t: number, seed = 0) {
  rig.body.scale.y = rig.body.scale.x * (1 + Math.sin(t * 2 + seed) * 0.012);
  rig.head.rotation.y = Math.sin(t * 0.7 + seed) * 0.15;
  rig.head.rotation.z = Math.sin(t * 0.9 + seed * 2) * 0.04;
}

/** La banda: los personajes de la historia (proporciones según su descripción). */
export const CAST: Record<string, Look> = {
  daniel: {
    name: 'Daniel', height: 0.82, width: 1.55, skin: '#f2c9a6', hair: 'flequillo', hairColor: '#2b1d14', beard: 'nada', eyes: 0.8,
    eyeColor: '#3b2a1a', brows: 'normal', nose: 'boton', mouth: 'mueca', ears: 1, glasses: 'redondas',
    top: '#4f7cc9', topKind: 'sudadera', bottom: '#3a3f4f', shoes: '#ececec',
  },
  lukeng: {
    name: 'Lukeng', height: 1.45, width: 0.62, skin: '#8a5a3c', hair: 'pelado', hairColor: '#17110d', beard: 'perilla', eyes: 1.05,
    eyeColor: '#1c1410', brows: 'normal', nose: 'larga', mouth: 'seria', ears: 1.1, glasses: 'no',
    top: '#2f8f6a', topKind: 'chaqueta', bottom: '#2c2c34', shoes: '#1d1d22', cap: '#e04b3a',
  },
  oier: {
    name: 'Oier', height: 1.0, width: 1.6, skin: '#f6d4bc', hair: 'corto', hairColor: '#f0d878', beard: 'nada', eyes: 0.95,
    eyeColor: '#2a6fa8', brows: 'gruesas', nose: 'patata', mouth: 'sonrisa', ears: 1.1, glasses: 'no',
    top: '#e2533b', topKind: 'camiseta', bottom: '#5b6f99', shoes: '#2a2a2a',
  },
  ibonardo: {
    name: 'Ibonardo', height: 0.84, width: 0.75, skin: '#efc29c', hair: 'cresta', hairColor: '#6a3b1f', beard: 'nada', eyes: 1.3,
    eyeColor: '#3f7a3f', brows: 'enfadadas', nose: 'grande', mouth: 'dientes', ears: 3.2, glasses: 'sol',
    top: '#f2c230', topKind: 'camiseta', bottom: '#6d4bb3', shoes: '#ff6a3d', chain: true,
  },
  gilliguayo: {
    name: 'Gilliguayo', height: 1.05, width: 1.05, skin: '#e2a77f', hair: 'largo', hairColor: '#3a2416', beard: 'bigotazo', eyes: 0.9,
    eyeColor: '#3b2a1a', brows: 'gruesas', nose: 'grande', mouth: 'seria', ears: 1, glasses: 'no',
    top: '#8b5a3c', topKind: 'chaqueta', bottom: '#2f3a52', shoes: '#5a3a24',
  },
  jugador: {
    name: 'Tú', height: 1.0, width: 1.0, skin: '#e9b892', hair: 'corto', hairColor: '#3a2a20', beard: 'barba', eyes: 0.9,
    eyeColor: '#3b2a1a', brows: 'enfadadas', nose: 'boton', mouth: 'seria', ears: 1, glasses: 'no',
    top: '#30343f', topKind: 'sudadera', bottom: '#45506b', shoes: '#1f1f24', cap: '#30343f',
  },
};
