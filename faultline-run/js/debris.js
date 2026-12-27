// Faultline Run HQ: real rigid-body rubble with Jolt Physics (the engine behind Horizon Forbidden West's physics,
// JoltPhysics.js by Jorrit Rouwe, MIT). Chunks fall from buildings, burst out of crashes, bounce on the road and get
// shoved aside by the car. It is a visual layer: the race itself still runs on sim.js.
import * as THREE from "three";
import initJolt from "../../hq/kit/addons/jolt/jolt-physics.wasm.js";

const MAX = 180;          // live chunks at most
const LIFE = 9;           // seconds a chunk stays

export async function createDebris(scene, geo, mat) {
  const J = await initJolt();
  const L_STATIC = 0, L_MOVING = 1;
  const settings = new J.JoltSettings();
  const ol = new J.ObjectLayerPairFilterTable(2); ol.EnableCollision(L_STATIC, L_MOVING); ol.EnableCollision(L_MOVING, L_MOVING);
  const bpS = new J.BroadPhaseLayer(0), bpM = new J.BroadPhaseLayer(1), bpi = new J.BroadPhaseLayerInterfaceTable(2, 2);
  bpi.MapObjectToBroadPhaseLayer(L_STATIC, bpS); bpi.MapObjectToBroadPhaseLayer(L_MOVING, bpM);
  settings.mObjectLayerPairFilter = ol; settings.mBroadPhaseLayerInterface = bpi;
  settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(settings.mBroadPhaseLayerInterface, 2, settings.mObjectLayerPairFilter, 2);
  const jolt = new J.JoltInterface(settings); J.destroy(settings);
  const sys = jolt.GetPhysicsSystem(), bi = sys.GetBodyInterface();
  sys.SetGravity(new J.Vec3(0, -9.81, 0));

  // reusable temporaries (Jolt objects live in wasm memory, so make few)
  const tv = new J.Vec3(0, 0, 0), tr = new J.RVec3(0, 0, 0), tq = new J.Quat(0, 0, 0, 1);
  const setQ = (yaw, pitch = 0) => { const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2); tq.Set(cy * sp, sy * cp, -sy * sp, cy * cp); return tq; };   // yaw about Y, then pitch about the slab's own X

  // the ground under and around the car: a big slab that follows the road, and the car itself as a moving box
  const mk = (shape, x, y, z, motion, layer) => { tr.Set(x, y, z); const cs = new J.BodyCreationSettings(shape, tr, setQ(0), motion, layer); const b = bi.CreateBody(cs); J.destroy(cs); bi.AddBody(b.GetID(), J.EActivation_Activate); return b; };
  const ground = mk(new J.BoxShape(new J.Vec3(40, 1, 90), 0.05, null), 0, -1, 0, J.EMotionType_Kinematic, L_MOVING);
  ground.SetFriction(0.8);
  const carB = mk(new J.BoxShape(new J.Vec3(1.0, 0.55, 2.3), 0.05, null), 0, 0.6, 0, J.EMotionType_Kinematic, L_MOVING);
  const carId = carB.GetID(), groundId = ground.GetID();

  // chunk shapes: a few sizes of rough box, shared
  const shapes = [0.2, 0.35, 0.55, 0.9].map((h) => new J.BoxShape(new J.Vec3(h, h * 0.7, h * 0.85), 0.04, null));
  const sizes = [0.2, 0.35, 0.55, 0.9];

  const mesh = new THREE.InstancedMesh(geo, mat, MAX); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);
  const live = [];   // { body, id, size, age }
  const M4 = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();

  function spawn(x, y, z, vx, vy, vz, k = -1) {
    if (live.length >= MAX) kill(0);
    const i = k >= 0 ? k : (Math.random() * Math.random() * 4) | 0, sh = shapes[i];
    tr.Set(x, y, z); tq.Set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, 1); const n = Math.hypot(tq.GetX(), tq.GetY(), tq.GetZ(), 1); tq.Set(tq.GetX() / n, tq.GetY() / n, tq.GetZ() / n, 1 / n);
    const cs = new J.BodyCreationSettings(sh, tr, tq, J.EMotionType_Dynamic, L_MOVING);
    cs.mRestitution = 0.25; cs.mFriction = 0.7; cs.mLinearDamping = 0.05; cs.mAngularDamping = 0.1;
    const b = bi.CreateBody(cs); J.destroy(cs); const id = b.GetID();
    bi.AddBody(id, J.EActivation_Activate);
    tv.Set(vx, vy, vz); bi.SetLinearVelocity(id, tv);
    tv.Set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8); bi.SetAngularVelocity(id, tv);
    live.push({ b, id, size: sizes[i], age: 0 });
  }
  function kill(i) { const o = live[i]; bi.RemoveBody(o.id); bi.DestroyBody(o.id); live.splice(i, 1); }

  return {
    // a burst of chunks from one point, thrown along dir (x, z) and up
    burst(x, y, z, n, { dirX = 0, dirZ = 0, speed = 6, up = 4, spread = 1.2 } = {}) {
      for (let i = 0; i < n; i++) spawn(x + (Math.random() - 0.5) * spread, y + Math.random() * spread * 0.5, z + (Math.random() - 0.5) * spread,
        dirX * speed * (0.5 + Math.random()) + (Math.random() - 0.5) * speed, up * (0.4 + Math.random()), dirZ * speed * (0.5 + Math.random()) + (Math.random() - 0.5) * speed);
    },
    // a facade giving way: chunks drop from height with a little push toward the street
    collapse(x, y, z, towardX, towardZ, n = 12) {
      for (let i = 0; i < n; i++) spawn(x + (Math.random() - 0.5) * 6, y + Math.random() * 5, z + (Math.random() - 0.5) * 6,
        towardX * (1 + Math.random() * 3), -Math.random() * 2, towardZ * (1 + Math.random() * 3), (Math.random() * 4) | 0);
    },
    // move the ground slab and the car body, step the world, draw the chunks
    step(dt, car, roadPt, roadYaw, roadPitch = 0) {
      this.lastCar = [+car.x.toFixed(1), +car.y.toFixed(1), +car.z.toFixed(1)];
      setQ(roadYaw, roadPitch); tr.Set(roadPt[0], roadPt[1] - 0.9, roadPt[2]); bi.MoveKinematic(groundId, tr, tq, Math.max(dt, 1 / 240));
      setQ(car.yaw); tr.Set(car.x, car.y + 0.6, car.z); bi.MoveKinematic(carId, tr, tq, Math.max(dt, 1 / 240));
      if (dt > 0) jolt.Step(Math.min(dt, 1 / 30), dt > 1 / 55 ? 2 : 1);
      let n = 0;
      for (let i = live.length - 1; i >= 0; i--) {
        const o = live[i]; o.age += dt; const p = o.b.GetPosition();
        const dx = p.GetX() - car.x, dz = p.GetZ() - car.z;
        if (o.age > LIFE || dx * dx + dz * dz > 160 * 160 || p.GetY() < roadPt[1] - 30) kill(i);
      }
      for (const o of live) {
        const p = o.b.GetPosition(), q = o.b.GetRotation(), k = o.age > LIFE - 1 ? Math.max(0.01, LIFE - o.age) : 1;
        P.set(p.GetX(), p.GetY(), p.GetZ()); Q.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW()); S.set(o.size, o.size * 0.7, o.size * 0.85).multiplyScalar(k);
        mesh.setMatrixAt(n++, M4.compose(P, Q, S));
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
    },
    clear() { while (live.length) kill(live.length - 1); mesh.count = 0; },
    get count() { return live.length; },
    sample() { return live.slice(0, 6).map((o) => { const p = o.b.GetPosition(); return [+p.GetX().toFixed(1), +p.GetY().toFixed(1), +p.GetZ().toFixed(1), +o.age.toFixed(1)]; }); },
    lastCar: null, mesh,
  };
}
