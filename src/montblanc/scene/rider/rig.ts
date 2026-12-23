import * as THREE from 'three';
import { armLength, footX, footZ, Joint, legLength, sides } from './surface';
import type { Outfit } from './clothing';

const down = new THREE.Vector3(0, -1, 0);
const target = new THREE.Vector3();
const axis = new THREE.Vector3();
const knee = new THREE.Vector3();
const offset = new THREE.Vector3();
const inverse = new THREE.Quaternion();

function pointDown(bone: THREE.Bone, x: number, y: number, z: number) {
  bone.quaternion.setFromUnitVectors(down, axis.set(x, y, z).normalize());
}

// Two equal segments. Project the toe direction onto the plane perpendicular to the
// hip/ankle line to choose the forward solution of the knee circle.
function bendLeg(thigh: THREE.Bone, shin: THREE.Bone, k: number, ski: boolean) {
  target.set(ski ? k * footX : 0.033, 0.148, ski ? 0 : -k * footZ).sub(thigh.position);
  const height = Math.sqrt(Math.max(0, legLength ** 2 - target.lengthSq() * 0.25));
  axis.copy(target).normalize();
  knee.set(ski ? k * 0.1 : -1, 0, ski ? -1 : -0.28);
  knee.addScaledVector(axis, -knee.dot(axis)).setLength(height).addScaledVector(target, 0.5);
  thigh.quaternion.setFromUnitVectors(down, knee.normalize());
  offset.copy(target).addScaledVector(knee, -legLength);
  offset.applyQuaternion(inverse.copy(thigh.quaternion).invert());
  shin.quaternion.setFromUnitVectors(down, offset.normalize());
}

const grabUpper = new THREE.Quaternion();
const grabWrist = new THREE.Quaternion();
const grabLower = new THREE.Quaternion();
const elbow = new THREE.Vector3();

// Bring the leading mitten to the heel edge in board space. The elbow opens
// outward to clear the jacket, even as the shoulders turn during a jump.
function grabEdge(jacket: THREE.Bone, arm: THREE.Bone, sleeve: THREE.Bone, hand: THREE.Bone, amount: number) {
  const forearm = -hand.position.y;
  inverse.copy(jacket.quaternion).invert();
  target.set(0.15, 0.179, -0.449).sub(jacket.position).applyQuaternion(inverse).sub(arm.position);
  const distance = Math.min(target.length(), armLength + forearm);
  axis.copy(target).normalize();
  const along = (armLength ** 2 - forearm ** 2 + distance ** 2) / (2 * distance);
  elbow.set(1, 0, 0.25).applyQuaternion(inverse);
  elbow
    .addScaledVector(axis, -elbow.dot(axis))
    .setLength(Math.sqrt(Math.max(0, armLength ** 2 - along ** 2)));
  elbow.addScaledVector(axis, along);
  offset.copy(target).sub(elbow);
  grabUpper.setFromUnitVectors(down, elbow.normalize());
  grabLower.setFromUnitVectors(down, offset.normalize());
  hand.quaternion.slerp(grabWrist.copy(grabLower).invert().multiply(inverse), amount);
  arm.quaternion.slerp(grabUpper, amount);
  sleeve.quaternion.slerp(grabLower.premultiply(grabUpper.invert()), amount);
}

export function createRider(outfit: Outfit, geometry: THREE.BufferGeometry, material: THREE.Material) {
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.castShadow = true;
  mesh.boundingSphere = geometry.boundingSphere!.clone();
  const bones = Array.from({ length: Joint.Tail + 1 }, () => new THREE.Bone());
  const board = bones[Joint.Board],
    jacket = bones[Joint.Jacket],
    head = bones[Joint.Head];
  mesh.add(board);
  board.add(jacket);
  jacket.add(head, bones[Joint.Tail]);
  jacket.add(bones[Joint.HairLeft], bones[Joint.HairCenter], bones[Joint.HairRight]);
  for (const k of sides) {
    const i = k < 0 ? Joint.RearThigh : Joint.FrontThigh;
    board.add(bones[i]);
    bones[i].add(bones[i + 1]);
    bones[i + 1].position.y = -legLength;
    jacket.add(bones[i + 2]);
    bones[i + 2].add(bones[i + 3]);
    bones[i + 3].position.y = -armLength;
    bones[i + 3].add(bones[i + 4]);
    bones[i + 4].position.y = armLength; // mittens and poles are modeled about their own origin
  }
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  const ski = !outfit.isSnowboard;
  const hero = !!outfit.hero;
  let tuck = 0,
    brake = 0,
    grab = 0,
    impact = 0,
    boost = 0,
    unweight = 0;

  function pose(
    time: number,
    dt: number,
    turn: number,
    speed: number,
    low = false,
    stopping = false,
    reach = 0,
    landing = 0,
    boostAmt = 0,
    edgeRate = 0,
  ) {
    const ease = 1 - Math.exp(-14 * dt);
    tuck += (Number(low) - tuck) * ease;
    brake += (Number(stopping) - brake) * ease;
    grab += (reach - grab) * ease;
    impact += (landing - impact) * ease;
    boost += (boostAmt - boost) * (1 - Math.exp(-10 * dt));
    // Natural snowboard edge-transition unweighting: rider briefly rises when switching edges
    const targetUnweight = Math.min(1, Math.abs(edgeRate) * 0.45) * (1 - Math.min(1, Math.abs(turn) * 1.4));
    unweight += (targetUnweight - unweight) * (1 - Math.exp(-12 * dt));

    const bend = Math.abs(turn);
    const accel = Math.max(tuck, boost * 0.85);
    const sway = Math.sin(time * (2.7 + accel * 1.1)) * (0.018 - accel * 0.005);
    const flex = Math.min(
      0.34,
      Math.max(
        0,
        0.105 * bend + 0.135 * tuck + 0.055 * boost + 0.095 * brake + 0.302 * grab + 0.145 * impact - 0.048 * unweight,
      ),
    );
    const height = (ski ? 0.82 : outfit.backpack ? 0.878 : 0.864) - flex + sway * 0.38;
    const hipX = ski ? -turn * 0.13 : 0.04 - turn * 0.068 + brake * 0.055;
    const hipZ = ski ? 0.138 : -0.115 - accel * 0.045 + brake * 0.125 + grab * 0.085;
    jacket.position.set(hipX, height, hipZ);
    const lean = ski ? -0.46 : outfit.backpack ? -0.24 : -0.37;
    jacket.rotation.set(
      lean - 0.115 * bend - 0.28 * tuck - 0.14 * boost - 0.34 * grab + 0.14 * brake + sway,
      ski ? turn * 0.11 : 0.88 - accel * 0.14 + turn * 0.18 + 0.18 * brake,
      ski ? turn * 0.17 : -0.095 + turn * 0.13 - 0.085 * grab - 0.09 * brake,
      'ZXY',
    );
    head.position.set(0, 0.642, -0.039);
    head.rotation.set(
      0.125 + 0.17 * tuck + 0.08 * boost + 0.11 * bend,
      ski ? 0.11 * turn : -0.82 + accel * 0.14 + 0.22 * turn - 0.12 * brake,
      0.04 - turn * 0.14,
      'YXZ',
    );

    for (const k of sides) {
      const i = k < 0 ? Joint.RearThigh : Joint.FrontThigh;
      const thigh = bones[i],
        shin = bones[i + 1],
        arm = bones[i + 2],
        sleeve = bones[i + 3],
        hand = bones[i + 4];
      thigh.position.set(hipX + (ski ? k * 0.101 : k * 0.055), height, hipZ - (ski ? 0 : k * 0.087));
      bendLeg(thigh, shin, k, ski);

      arm.position.set(k * 0.202, 0.423, 0);
      const trail = k < 0;
      const lift =
        (trail ? 0.84 : 0.7) * (hero ? 1 : outfit.backpack ? 0.54 : 0.76) -
        accel * 0.5 +
        brake * 0.16 +
        sway * k +
        k * turn * 0.24;

      if (ski) {
        pointDown(arm, k * 0.49, -0.91, 0.18);
        sleeve.rotation.set(1.11, 0.0, k * 0.12);
      } else {
        pointDown(arm, k * lift, -(trail ? 0.8 : 0.68) - accel * 0.34, 0.19 + accel * 0.5);
        sleeve.rotation.set(0.41 + 0.26 * brake + 0.18 * accel, 0, k * (0.19 + 0.16 * bend));
      }
      hand.position.set(0, -0.275, 0);
      if (ski) {
        hand.quaternion.copy(jacket.quaternion).multiply(arm.quaternion).multiply(sleeve.quaternion).invert();
      } else {
        hand.rotation.set(0.045, 0.18 * k, -0.08 * k);
        if (!trail && grab > 0.001) grabEdge(jacket, arm, sleeve, hand, grab);
      }
    }
    if (hero) {
      const windSpeed = speed + boost * 0.48 + tuck * 0.22;
      for (let i = 0; i < 3; i++) {
        const wave = Math.sin(time * (4.4 + windSpeed * 3.6) + i * 2.17);
        const lock = bones[Joint.HairLeft + i];
        lock.position.set(0, 0.56, 0.038);
        lock.rotation.set(
          -windSpeed * (i === 0 ? 0.105 : 0.34) + (0.047 + accel * 0.028) * wave,
          -0.14 * windSpeed + 0.06 * wave,
          -0.066 * turn + (i - 1) * 0.026 + wave * (0.042 + accel * 0.02),
        );
      }
      const strap = bones[Joint.Tail];
      strap.position.set(0.149, 0.085, 0.129);
      strap.rotation.set(
        -0.44 - windSpeed * 0.64 + (0.11 + accel * 0.08) * Math.cos((9 + accel * 5) * time),
        -0.46,
        0.31 + 0.12 * turn,
      );
    }
  }
  return { mesh, pose };
}

// Transform the surface normal into heading space before adding the edge angle and optional pitch offset.
export function alignToSlope(
  object: THREE.Object3D,
  normal: THREE.Vector3,
  yaw: number,
  edge: number,
  pitchOffset = 0,
) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const cross = normal.x * c - normal.z * s;
  const pitch = Math.atan2(normal.x * s + normal.z * c, normal.y) + pitchOffset;
  object.rotation.set(pitch, yaw, edge - Math.asin(cross), 'YXZ');
}
