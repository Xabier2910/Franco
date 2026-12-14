import * as THREE from 'three';
import type { Vec2 } from '../input/joystick';
import type { Box2 } from './benchWorld';

export interface PlayerInput {
  move: Vec2;
  run: boolean;
  jump: boolean;
}

/** Movimiento en tercera persona relativo a la cámara, con gravedad, salto y colisión con edificios. */
export class PlayerController {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  heading = 0;
  onGround = true;
  speed = 0;
  readonly radius = 0.45;
  walkSpeed = 3.2;
  runSpeed = 6.5;

  constructor(private heightAt: (x: number, z: number) => number, private colliders: Box2[]) {}

  update(dt: number, input: PlayerInput, camYaw: number) {
    const mx = input.move.x;
    const my = input.move.y;
    const mag = Math.min(1, Math.hypot(mx, my));
    const target = mag * (input.run ? this.runSpeed : this.walkSpeed);
    if (mag > 0.01) {
      // adelante (y<0) = dirección a la que mira la cámara
      const ang = camYaw - Math.atan2(mx, -my);
      const want = ang;
      let d = want - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, dt * 12);
      this.vel.x = Math.sin(this.heading) * target;
      this.vel.z = Math.cos(this.heading) * target;
    } else {
      this.vel.x *= Math.max(0, 1 - dt * 10);
      this.vel.z *= Math.max(0, 1 - dt * 10);
    }
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    if (input.jump && this.onGround) {
      this.vel.y = 5.5;
      this.onGround = false;
    }
    this.vel.y -= 18 * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;
    this.collide();
    const ground = this.groundAt(this.pos.x, this.pos.z);
    if (this.pos.y <= ground) {
      this.pos.y = ground;
      this.vel.y = 0;
      this.onGround = true;
    }
  }

  /** Suelo = terreno o tejado si estás encima de un edificio (para subir a azoteas en fases siguientes). */
  groundAt(x: number, z: number) {
    let g = this.heightAt(x, z);
    for (const b of this.colliders) {
      if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && this.pos.y >= b.top - 0.3) g = Math.max(g, b.top);
    }
    return g;
  }

  private collide() {
    const r = this.radius;
    for (const b of this.colliders) {
      if (this.pos.y >= b.top - 0.3) continue;
      const cx = Math.max(b.minX, Math.min(this.pos.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(this.pos.z, b.maxZ));
      const dx = this.pos.x - cx;
      const dz = this.pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          this.pos.x = cx + (dx / d) * r;
          this.pos.z = cz + (dz / d) * r;
        } else {
          // dentro: empuja por el lado más cercano
          const pushes = [this.pos.x - b.minX, b.maxX - this.pos.x, this.pos.z - b.minZ, b.maxZ - this.pos.z];
          const i = pushes.indexOf(Math.min(...pushes));
          if (i === 0) this.pos.x = b.minX - r;
          else if (i === 1) this.pos.x = b.maxX + r;
          else if (i === 2) this.pos.z = b.minZ - r;
          else this.pos.z = b.maxZ + r;
        }
      }
    }
  }
}

/** Cámara orbital en tercera persona. */
export class OrbitCam {
  yaw = Math.PI;
  pitch = 0.35;
  distance = 6;
  /** colliders: la cámara se acerca al jugador si quedaría dentro de un edificio. */
  apply(cam: THREE.PerspectiveCamera, target: THREE.Vector3, dt: number, colliders: Box2[] = [], groundAt?: (x: number, z: number) => number) {
    this.pitch = Math.max(-0.3, Math.min(1.2, this.pitch));
    const dirX = -Math.sin(this.yaw) * Math.cos(this.pitch);
    const dirY = Math.sin(this.pitch);
    const dirZ = -Math.cos(this.yaw) * Math.cos(this.pitch);
    const ox = target.x, oy = target.y + 1.6, oz = target.z;
    let dist = this.distance;
    const STEPS = 12;
    for (let i = 1; i <= STEPS; i++) {
      const d = (i / STEPS) * this.distance;
      const x = ox + dirX * d, y = oy + dirY * d, z = oz + dirZ * d;
      const blocked = colliders.some((b) => x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3 && y < b.top + 0.3)
        || (groundAt !== undefined && y < groundAt(x, z) + 0.3);
      if (blocked) { dist = Math.max(0.8, ((i - 1) / STEPS) * this.distance); break; }
    }
    const want = new THREE.Vector3(ox + dirX * dist, oy + dirY * dist, oz + dirZ * dist);
    if (dist < this.distance) { cam.position.copy(want); cam.lookAt(target.x, target.y + 1.5, target.z); return; }
    cam.position.lerp(want, Math.min(1, dt * 14));
    cam.lookAt(target.x, target.y + 1.5, target.z);
  }
}
