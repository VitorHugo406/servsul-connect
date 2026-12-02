// Realistic dressed people for the Dash (Quaternius Universal Base Characters + Universal Animation Library, CC0).
// Nobody is ever shown unclothed: the base body is recoloured per vertex into skin (head, neck, hands),
// jacket/blazer, shirt (V on the chest), tie, trousers and shoes.
(function () {
  const H = window.HUM = { ready: false, failed: false, base: '', bodies: {}, hairs: {}, clips: {}, list: [] };
  const HAIRS = ['simpleparted', 'buzzed', 'long', 'buns', 'buzzedfemale', 'beard'];
  const SKIN_RX = /^(head|neck|hand|thumb|index|middle|ring|pinky)/i;
  const LEG_RX = /^(thigh|calf)/i, FOOT_RX = /^(foot|ball)/i;

  // Landmarks of the bind pose (T-pose) from the skeleton, so the same cut works on both bodies.
  function landmarks(mesh) {
    const sk = mesh.skeleton, P = {}, m = new THREE.Matrix4();
    sk.bones.forEach((b, i) => { m.copy(sk.boneInverses[i]).invert(); P[b.name] = new THREE.Vector3().setFromMatrixPosition(m); });
    return {
      neck: P.neck_01.y, wrist: P.hand_l.x - 0.012, hem: P.pelvis.y - 0.15, ankle: P.foot_l.y + 0.045,
      vb: P.spine_02.y - 0.03, front: P.spine_03.z, legs: P.pelvis.y - 0.07,
    };
  }
  // 0 = skin (head, neck above the collar, hands), 1 = clothes. Same rule as the fragment shader.
  function isSkin(lm, x, y) { const ax = Math.abs(x); return ax > lm.wrist || (y > lm.neck + 0.035 && ax < 0.14); }

  // Smooths the muscles away under the clothes (Taubin smoothing on welded vertices; skin and borders stay put)
  function smoothCloth(g, lm, iters) {
    const pos = g.attributes.position, n = pos.count, idx = g.index.array;
    const key = new Map(), weld = new Int32Array(n); let w = 0;
    for (let i = 0; i < n; i++) {
      const k = Math.round(pos.getX(i) * 2e4) + ',' + Math.round(pos.getY(i) * 2e4) + ',' + Math.round(pos.getZ(i) * 2e4);
      let v = key.get(k); if (v === undefined) { v = w++; key.set(k, v); } weld[i] = v;
    }
    const P = new Float32Array(w * 3), fix = new Uint8Array(w), nb = Array.from({ length: w }, () => new Set());
    for (let i = 0; i < n; i++) { const v = weld[i]; P[v * 3] = pos.getX(i); P[v * 3 + 1] = pos.getY(i); P[v * 3 + 2] = pos.getZ(i); }
    for (let v = 0; v < w; v++) if (isSkin(lm, P[v * 3], P[v * 3 + 1]) || P[v * 3 + 1] < lm.ankle) fix[v] = 1;
    for (let t = 0; t < idx.length; t += 3) {
      const a = weld[idx[t]], b = weld[idx[t + 1]], c = weld[idx[t + 2]];
      nb[a].add(b); nb[a].add(c); nb[b].add(a); nb[b].add(c); nb[c].add(a); nb[c].add(b);
    }
    // vertices next to skin are fixed too, so collars and cuffs keep their edge
    const fix2 = fix.slice(); for (let v = 0; v < w; v++) if (fix[v]) nb[v].forEach((u) => { fix2[u] = 1; });
    const Q = new Float32Array(w * 3);
    const pass = (f) => {
      for (let v = 0; v < w; v++) {
        if (fix2[v] || !nb[v].size) { Q[v * 3] = P[v * 3]; Q[v * 3 + 1] = P[v * 3 + 1]; Q[v * 3 + 2] = P[v * 3 + 2]; continue; }
        let x = 0, y = 0, z = 0; nb[v].forEach((u) => { x += P[u * 3]; y += P[u * 3 + 1]; z += P[u * 3 + 2]; });
        const k = nb[v].size;
        Q[v * 3] = P[v * 3] + f * (x / k - P[v * 3]); Q[v * 3 + 1] = P[v * 3 + 1] + f * (y / k - P[v * 3 + 1]); Q[v * 3 + 2] = P[v * 3 + 2] + f * (z / k - P[v * 3 + 2]);
      }
      P.set(Q);
    };
    for (let it = 0; it < iters; it++) { pass(0.6); pass(-0.62); }
    for (let i = 0; i < n; i++) { const v = weld[i]; pos.setXYZ(i, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
    pos.needsUpdate = true; g.computeVertexNormals();
  }

  // the base bodies are athletic: arms are pulled toward the bone axis so the sleeves look like a normal jacket
  function thinArms(g, mesh) {
    const sk = mesh.skeleton, m = new THREE.Matrix4(), P = {};
    sk.bones.forEach((b, i) => { m.copy(sk.boneInverses[i]).invert(); P[b.name] = new THREE.Vector3().setFromMatrixPosition(m); });
    const ua = P.upperarm_l, hand = P.hand_l, pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), ax = Math.abs(x), y = pos.getY(i), z = pos.getZ(i);
      if (ax < ua.x - 0.02 || ax > hand.x - 0.01 || Math.abs(y - ua.y) > 0.16) continue;
      const k = Math.min(1, (ax - (ua.x - 0.02)) / 0.08), f = 1 - 0.2 * k;
      pos.setY(i, ua.y + (y - ua.y) * f); pos.setZ(i, ua.z + (z - ua.z) * f);
    }
  }
  function prepareBody(mesh) {
    const g = mesh.geometry, pos = g.attributes.position, n = pos.count, lm = landmarks(mesh);
    const reg = new Float32Array(n);
    for (let i = 0; i < n; i++) { const y = pos.getY(i), ax = Math.abs(pos.getX(i)); reg[i] = isSkin(lm, pos.getX(i), y) ? 0 : (y < lm.legs - 0.05 && y > lm.ankle && ax < 0.3 ? 1.7 : 1); }
    g.setAttribute('region', new THREE.BufferAttribute(reg, 1));
    thinArms(g, mesh); smoothCloth(g, lm, 40);
    // the clothing cut is computed on the smoothed surface (smoothing slides vertices, a cut on the old layout was jagged)
    const bind = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { bind[i * 3] = pos.getX(i); bind[i * 3 + 1] = pos.getY(i); bind[i * 3 + 2] = pos.getZ(i); }
    g.setAttribute('bindp', new THREE.BufferAttribute(bind, 3));
    mesh.userData.lm = lm;
  }

  const lin = (c) => new THREE.Color(c).convertSRGBToLinear();
  function dressMaterial(src, lm) {
    const m = src.clone();
    m.userData.u = {
      uJacket: { value: lin(0x2b3442) }, uShirt: { value: lin(0xf2f4f7) }, uPants: { value: lin(0x272c35) }, uShoe: { value: lin(0x1b1715) },
      uTie: { value: lin(0x7a1f2b) }, uHasTie: { value: 0 }, uSkin: { value: new THREE.Color(1, 1, 1) },
      uLm: { value: new THREE.Vector4(lm.neck, lm.wrist, lm.hem, lm.ankle) }, uLm2: { value: new THREE.Vector3(lm.vb, lm.front, lm.legs) },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, m.userData.u);
      sh.vertexShader = 'attribute float region;\nattribute vec3 bindp;\nvarying float vReg;\nvarying vec3 vBind;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         vReg = region; vBind = bindp;
         transformed += normal * (region * 0.012);`);
      sh.fragmentShader = `varying float vReg;
varying vec3 vBind;
uniform vec3 uJacket, uShirt, uPants, uShoe, uTie, uSkin;
uniform float uHasTie;
uniform vec4 uLm;
uniform vec3 uLm2;
float clothPart() {
  // 0 skin, 1 jacket, 2 shirt, 3 trousers, 4 shoes, 5 tie, 6 lapel edge
  vec3 b = vBind; float ax = abs(b.x);
  if (ax > uLm.y) return 0.0;
  if (b.y > uLm.x + 0.035 && ax < 0.14) return 0.0;
  if (ax > uLm.y - 0.035) return 2.0;                                   // shirt cuff
  if (b.y > uLm.x - 0.025 && ax < 0.075 + (b.y - uLm.x) * 0.3) return 2.0;  // collar
  if (b.y < uLm.w) return 4.0;
  if (b.y < uLm.z && ax < 0.3) return 3.0;
  float vb = uLm2.x, open = min((b.y - vb) * 0.3, 0.105);
  if (b.y < vb && ax < 0.3) {
    // the jacket tails: open in front below the button, closed at the back and sides
    if (b.z > uLm2.y - 0.02 && ax < (vb - b.y) * 0.55 + 0.004) return 3.0;
    if (b.y < uLm2.z - 0.04 && ax < 0.07) return 3.0;
  }
  if (b.z > uLm2.y && ax < 0.012 && b.y < vb && b.y > vb - 0.025) return 7.0;   // button
  if (b.z > uLm2.y && b.y > vb && ax < open) {
    float tw = 0.016 + (uLm.x - b.y) * 0.06;
    if (uHasTie > 0.5 && ax < tw) return 5.0;
    return 2.0;
  }
  if (b.z > uLm2.y && b.y > vb - 0.02 && ax < open + 0.013 && ax < 0.2) return 6.0;
  return 1.0;
}
` + sh.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          float fr = clothPart();
          if (fr > 0.5) {
            vec3 cc = fr > 6.5 ? uJacket * 0.45 : fr > 5.5 ? uJacket * 0.72 : fr > 4.5 ? uTie : fr > 3.5 ? uShoe : fr > 2.5 ? uPants : fr > 1.5 ? uShirt : uJacket;
            diffuseColor.rgb = cc;
          } else diffuseColor.rgb *= uSkin;`)
        .replace('#include <normal_fragment_maps>', 'if (fr < 0.5) {\n#include <normal_fragment_maps>\n}')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (fr > 0.5) roughnessFactor = fr > 3.5 && fr < 4.5 ? 0.4 : 0.85;');
    };
    m.customProgramCacheKey = () => 'hum-dress';
    // any copy of the material (the Dash fades floors by cloning materials) keeps the clothes
    const base = THREE.MeshStandardMaterial.prototype.clone;
    m.clone = function () { const c = base.call(this); c.onBeforeCompile = this.onBeforeCompile; c.customProgramCacheKey = this.customProgramCacheKey; c.userData.u = this.userData.u; c.clone = this.clone; return c; };
    return m;
  }

  function loadGLB(L, url) { return new Promise((res, rej) => L.load(url, res, undefined, rej)); }

  H.load = function (base, cb, ver) {
    if (H.promise) { H.promise.then(cb); return H.promise; }
    H.base = base; const q = ver ? '?v=' + ver : '';
    if (!window.THREE || !THREE.GLTFLoader || !THREE.SkeletonUtils) { H.failed = true; cb && cb(false); return (H.promise = Promise.resolve(false)); }
    const L = new THREE.GLTFLoader();
    H.promise = Promise.all([
      loadGLB(L, base + 'anims.glb' + q), loadGLB(L, base + 'body_m.glb' + q), loadGLB(L, base + 'body_f.glb' + q),
      ...HAIRS.map((h) => loadGLB(L, base + 'hair_' + h + '.glb' + q)),
    ]).then(([an, bm, bf, ...hs]) => {
      an.animations.forEach((c) => { H.clips[c.name] = c; });
      [['M', bm], ['F', bf]].forEach(([k, g]) => {
        g.scene.traverse((o) => {
          if (o.isSkinnedMesh && o.material && /Superhero/i.test(o.material.name)) { prepareBody(o); o.userData.body = true; }
        });
        H.bodies[k] = g.scene;
      });
      HAIRS.forEach((h, i) => { let mesh = null; hs[i].scene.updateMatrixWorld(true); hs[i].scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; }); H.hairs[h] = mesh; });
      H.ready = true; cb && cb(true); return true;
    }).catch((e) => { console.warn('HUM load', e); H.failed = true; cb && cb(false); return false; });
    return H.promise;
  };

  const tmpM = new THREE.Matrix4();

  // ---- accessories (glasses, headset, earrings, badge on a lanyard, watch) ----
  // built in the body's bind space from measured head/torso/wrist sizes, then parented to the bone they follow
  const ACC = {};
  function accMetrics(body, female) {
    const k = female ? 'F' : 'M'; if (ACC[k]) return ACC[k];
    const sk = body.skeleton, P = {}, m = new THREE.Matrix4();
    sk.bones.forEach((b, i) => { m.copy(sk.boneInverses[i]).invert(); P[b.name] = new THREE.Vector3().setFromMatrixPosition(m); });
    const pos = body.geometry.attributes.position, n = pos.count, neck = P.neck_01.y;
    let hx = 0, hy0 = 9, hy1 = -9, hz0 = 9, hz1 = -9, tz = -9, ar = 0;
    const wx = P.hand_l.x - 0.05;
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ax = Math.abs(x);
      if (y > neck + 0.05 && ax < 0.14) { hx = Math.max(hx, ax); hy0 = Math.min(hy0, y); hy1 = Math.max(hy1, y); hz0 = Math.min(hz0, z); hz1 = Math.max(hz1, z); }
      if (ax < 0.05 && y > neck - 0.36 && y < neck - 0.18) tz = Math.max(tz, z);
      if (Math.abs(x - wx) < 0.012) ar = Math.max(ar, Math.hypot(y - P.hand_l.y, z - P.hand_l.z));
    }
    const hy = hy1 - hy0;
    return (ACC[k] = { P, hx, hy0, hy1, hy, hz0, hz1, hcz: (hz0 + hz1) / 2, eye: hy0 + hy * 0.52, ear: hy0 + hy * 0.45, tz, neck, wx, ar: Math.min(0.05, Math.max(0.025, ar)) });
  }
  const accMat = {};
  function amat(c, metal) { const k = c + (metal ? 'm' : ''); return accMat[k] || (accMat[k] = new THREE.MeshStandardMaterial({ color: lin(c), metalness: metal ? 0.8 : 0.1, roughness: metal ? 0.3 : 0.55 })); }
  const accGeo = {};
  function ag(k, f) { return accGeo[k] || (accGeo[k] = f()); }
  // parts are collected per bone and merged into ONE vertex-coloured mesh per bone (a few draw calls per person)
  let PARTS = null;
  function attach(mesh, bone, body) {
    mesh.updateMatrix();
    const mm = new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(body.matrixWorld).multiply(mesh.matrix);
    let e = PARTS.get(bone); if (!e) PARTS.set(bone, (e = []));
    e.push({ g: mesh.geometry, m: mm, c: mesh.material.color });
    return mesh;
  }
  const ACCM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 });
  function flushParts() {
    PARTS.forEach((list, bone) => {
      const P = [], N = [], C = [];
      list.forEach(({ g, m, c }) => {
        const gg = (g.index ? g.toNonIndexed() : g.clone()); gg.applyMatrix4(m);
        const pa = gg.attributes.position.array, na = gg.attributes.normal.array;
        for (let i = 0; i < pa.length; i++) { P.push(pa[i]); N.push(na[i]); }
        for (let i = 0; i < pa.length / 3; i++) C.push(c.r, c.g, c.b);
        gg.dispose();
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      geo.userData.baked = true;   // freed by the Dash cleanup like the other per-person geometries
      const o = new THREE.Mesh(geo, ACCM); o.frustumCulled = false; o.castShadow = false; o.userData.acc = true; bone.add(o);
    });
    PARTS = null;
  }
  function addAccessories(look, body, bones, female) {
    if (!(look.glasses || look.headset || look.earr || look.lan || look.watch)) return;
    const A = accMetrics(body, female), head = bones.Head;
    if (!head) return;
    PARTS = new Map();
    if (look.glasses) {
      const r = A.hx * 0.32, fz = A.hz1 + 0.004, dx = A.hx * 0.42, frame = amat(0x16181d);
      const ring = ag('gl-ring', () => new THREE.TorusGeometry(1, 0.13, 6, 18));
      [-1, 1].forEach((sg) => { const o = new THREE.Mesh(ring, frame); o.scale.setScalar(r); o.position.set(sg * dx, A.eye, fz); attach(o, head, body);
        const arm = new THREE.Mesh(ag('gl-arm', () => new THREE.BoxGeometry(1, 1, 1)), frame); arm.scale.set(0.006, 0.006, A.hz1 - A.hcz); arm.position.set(sg * (dx + r), A.eye, (fz + A.hcz) / 2); attach(arm, head, body); });
      const br = new THREE.Mesh(ag('gl-arm', () => new THREE.BoxGeometry(1, 1, 1)), frame); br.scale.set(dx * 2 - r * 2, 0.006, 0.006); br.position.set(0, A.eye + r * 0.25, fz); attach(br, head, body);
    }
    if (look.headset) {
      const dark = amat(0x22252b), band = new THREE.Mesh(ag('hs-band', () => new THREE.TorusGeometry(1, 0.06, 6, 24, Math.PI)), dark);
      band.scale.set(A.hx + 0.012, (A.hy1 - A.ear) + 0.012, A.hx + 0.012); band.position.set(0, A.ear, A.hcz); attach(band, head, body);
      const cup = ag('hs-cup', () => new THREE.CylinderGeometry(1, 1, 1, 14).rotateZ(Math.PI / 2));
      [-1, 1].forEach((sg) => { const c = new THREE.Mesh(cup, dark); c.scale.set(0.022, A.hy * 0.16, A.hy * 0.16); c.position.set(sg * (A.hx + 0.012), A.ear, A.hcz); attach(c, head, body); });
      const mic = new THREE.Mesh(ag('gl-arm', () => new THREE.BoxGeometry(1, 1, 1)), dark); mic.scale.set(0.007, 0.007, (A.hz1 - A.hcz) * 1.05);
      mic.position.set(-(A.hx + 0.004), A.hy0 + A.hy * 0.25, A.hcz + (A.hz1 - A.hcz) * 0.5); mic.rotation.x = -0.35; attach(mic, head, body);
      const tip = new THREE.Mesh(ag('hs-tip', () => new THREE.SphereGeometry(1, 8, 6)), amat(0x111111)); tip.scale.setScalar(0.011);
      tip.position.set(-(A.hx - 0.02), A.hy0 + A.hy * 0.14, A.hz1 - 0.005); attach(tip, head, body);
    }
    if (look.earr) {
      const gold = amat(0xD4AF37, true), g = ag('ear', () => new THREE.SphereGeometry(1, 8, 6));
      [-1, 1].forEach((sg) => { const e = new THREE.Mesh(g, gold); e.scale.setScalar(0.009); e.position.set(sg * (A.hx + 0.002), A.hy0 + A.hy * 0.33, A.hcz); attach(e, head, body); });
    }
    if (look.lan) {
      const chest = bones.spine_03 || bones.spine_02;
      if (chest) {
        const strap = amat(look.lanColor != null ? look.lanColor : 0x2358C3), card = amat(0xF4F6FA), y = A.neck - 0.28, z = A.tz + 0.03, box = ag('lan-card', () => new THREE.BoxGeometry(1, 1, 1));
        const part = (m, sx, sy, sz, x, yy, zz, rx, rz) => { const o = new THREE.Mesh(box, m); o.scale.set(sx, sy, sz); o.position.set(x, yy, zz); o.rotation.set(rx || 0, 0, rz || 0); attach(o, chest, body); return o; };
        part(strap, 0.074, 0.1, 0.004, 0, y, z);                 // holder in the strap colour (frames the card)
        part(card, 0.064, 0.074, 0.004, 0, y - 0.008, z + 0.002);  // white card
        part(amat(0x5B6577), 0.02, 0.024, 0.003, -0.012, y + 0.004, z + 0.0045);  // photo
        part(amat(0xAEB6C3), 0.018, 0.005, 0.003, 0.014, y + 0.01, z + 0.0045);   // name lines
        part(amat(0xAEB6C3), 0.018, 0.005, 0.003, 0.014, y - 0.002, z + 0.0045);
        [-1, 1].forEach((sg) => part(strap, 0.01, 0.2, 0.004, sg * 0.04, y + 0.15, z - 0.02, -0.22, sg * 0.22));
      }
    }
    if (look.watch) {
      const arm = bones.lowerarm_l;
      if (arm) {
        const w = new THREE.Mesh(ag('watch', () => new THREE.CylinderGeometry(1, 1, 1, 14, 1, false).rotateZ(Math.PI / 2)), amat(0x2b2b2b));
        w.scale.set(0.022, A.ar * 1.02, A.ar * 1.02); w.position.set(A.wx, A.P.hand_l.y, A.P.hand_l.z); attach(w, arm, body);
        const f = new THREE.Mesh(ag('watchf', () => new THREE.CylinderGeometry(1, 1, 1, 14)), amat(0xC9CED6, true)); f.scale.set(0.016, 0.006, 0.016);
        f.position.set(A.wx, A.P.hand_l.y + A.ar, A.P.hand_l.z); attach(f, arm, body);
      }
    }
    flushParts();
  }
  // look: {gender:'F'|'M', skin, hair, shirt (jacket colour), hs, beard, tie}
  H.make = function (look, mode) {
    const female = look.gender === 'F';
    const root = THREE.SkeletonUtils.clone(H.bodies[female ? 'F' : 'M']);
    let body = null, head = null; const bones = {};
    root.traverse((o) => {
      if (o.isBone) bones[o.name] = o;
      if (o.isMesh) {
        o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false;
        if (o.userData.body) { body = o; o.material = dressMaterial(o.material, o.userData.lm); }
        else if (o.material && /Hair/i.test(o.material.name)) { o.material = o.material.clone(); o.material.color = lin(look.hair != null ? look.hair : 0x2a2018); }
      }
    });
    head = bones.Head;
    const u = body.material.userData.u;
    if (look.shirt != null) u.uJacket.value.copy(lin(look.shirt));
    if (look.pants != null) u.uPants.value.copy(lin(look.pants));
    if (look.inner != null) u.uShirt.value.copy(lin(look.inner));
    if (look.tieColor != null) u.uTie.value.copy(lin(look.tieColor));
    u.uHasTie.value = look.tie ? 1 : 0;
    if (look.skinTint != null) u.uSkin.value.copy(lin(look.skinTint));
    if (look.skinMul) u.uSkin.value.setRGB(look.skinMul[0], look.skinMul[1], look.skinMul[2]);
    // hair (static meshes modelled in bind pose) follow the Head bone
    root.updateMatrixWorld(true);
    const addHair = (id, color) => {
      const src = H.hairs[id]; if (!src || !head) return;
      const mat = src.material.clone(); if (color != null) mat.color = lin(color);
      let m;
      if (src.isSkinnedMesh) {
        // skinned hair (long, buns…): its joints are re-pointed to this body's skeleton by bone name
        const ck = 'g' + (female ? 'F' : 'M');
        if (!src.userData[ck]) {
          const g = src.geometry.clone(), si = g.attributes.skinIndex, names = src.skeleton.bones.map((b) => b.name);
          const map = names.map((nm) => Math.max(0, body.skeleton.bones.findIndex((b) => b.name === nm)));
          const arr = new Uint16Array(si.count * 4);
          for (let i = 0; i < si.count; i++) { arr[i * 4] = map[si.getX(i)]; arr[i * 4 + 1] = map[si.getY(i)]; arr[i * 4 + 2] = map[si.getZ(i)]; arr[i * 4 + 3] = map[si.getW(i)]; }
          g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(arr, 4));
          src.userData[ck] = g;
        }
        m = new THREE.SkinnedMesh(src.userData[ck], mat);
        body.parent.add(m); m.bind(body.skeleton, body.bindMatrix);
      } else {
        m = new THREE.Mesh(src.geometry, mat);
        tmpM.copy(head.matrixWorld).invert().multiply(body.matrixWorld).multiply(src.matrixWorld);
        m.matrix.copy(tmpM); m.matrix.decompose(m.position, m.quaternion, m.scale);
        head.add(m);
      }
      m.frustumCulled = false; m.castShadow = false;
    };
    if (look.hs) addHair(look.hs, look.hair);
    if (look.beard && !female) addHair('beard', look.hair);
    addAccessories(look, body, bones, female);
    const mixer = new THREE.AnimationMixer(root);
    const p = { g: root, head, bones, mixer, body, action: null, mode: null, typing: false, t: Math.random() * 10 };
    p.setMode = (md) => {
      if (p.mode === md) return; p.mode = md;
      const name = { stand: 'Idle_Loop', talk: 'Idle_Talking_Loop', sit: 'Sitting_Idle_Loop', sittalk: 'Sitting_Talking_Loop', walk: 'Walk_Formal_Loop', type: 'Sitting_Idle_Loop' }[md] || 'Idle_Loop';
      p.typing = md === 'type';
      const a = mixer.clipAction(H.clips[name]); a.reset(); a.time = Math.random() * H.clips[name].duration; a.timeScale = md === 'walk' ? (p.walkRate || 1.15) : 1;
      if (p.action && p.action !== a) { a.play(); p.action.crossFadeTo(a, 0.25, false); } else a.play();
      p.action = a;
    };
    p.setMode(mode || 'stand');
    H.list.push(p);
    return p;
  };

  // typing: upper arms hang a little forward, forearms point to the keyboard (aimed in the character's own space,
  // so it does not depend on the bone axes), hands bob slightly
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vD = new THREE.Vector3(), qa = new THREE.Quaternion(), qp = new THREE.Quaternion(), qi = new THREE.Quaternion();
  function aim(bone, child, dirLocal, root) {
    child.updateWorldMatrix(true, false);
    vA.setFromMatrixPosition(bone.matrixWorld); vB.setFromMatrixPosition(child.matrixWorld);
    vB.sub(vA).normalize();
    vD.copy(dirLocal).transformDirection(root.matrixWorld);
    qa.setFromUnitVectors(vB, vD);
    bone.getWorldQuaternion(qp);
    qp.premultiply(qa);
    bone.parent.getWorldQuaternion(qi); qi.invert();
    bone.quaternion.copy(qi.multiply(qp));
  }
  const DUA = new THREE.Vector3(), DLA = new THREE.Vector3();
  function typingPose(p, t) {
    const b = p.bones;
    [['l', 1], ['r', -1]].forEach(([s, sg]) => {
      const ua = b['upperarm_' + s], la = b['lowerarm_' + s], h = b['hand_' + s];
      if (!ua || !la || !h) return;
      const ph = t * 8 + (s === 'l' ? 0 : 1.9);
      DUA.set(sg * 0.22, -1, 0.42).normalize(); aim(ua, la, DUA, p.g);
      DLA.set(-sg * 0.28, 0.05 + Math.max(0, Math.sin(ph)) * 0.05, 1).normalize(); aim(la, h, DLA, p.g);
    });
  }

  // only people in the scene and visible are animated; people that left the scene for good are forgotten
  function shown(o) { let v = true; for (; o; o = o.parent) { if (!o.visible) v = false; if (o.isScene) return v ? 1 : 2; } return 0; }
  H.update = function (dt) {
    for (let i = H.list.length - 1; i >= 0; i--) {
      const p = H.list[i], st = shown(p.g);
      if (st === 0) { p.det = (p.det || 0) + dt; if (p.det > 4) { H.list.splice(i, 1); p.mixer.stopAllAction(); p.mixer.uncacheRoot(p.g); } continue; }
      p.det = 0; if (st === 2) continue;
      p.t += dt; p.mixer.update(dt);
      if (p.typing) typingPose(p, p.t);
    }
  };

  // ---------- light version for the other floors: one posed, dressed, vertex-coloured geometry per person ----------
  // (low-poly body/hair *_lo.glb, posed once per gender/hair/pose on the CPU, then only the colours change per person;
  //  the Dash merges every person of a floor into one object, so there is never an undressed or old doll there)
  H.low = { ready: false, bodies: {}, hairs: {}, cache: new Map() };
  H.loadLow = function (base, ver) {
    if (H.low.promise) return H.low.promise;
    const q = ver ? '?v=' + ver : '', L = new THREE.GLTFLoader();
    H.low.promise = Promise.all([H.promise || Promise.resolve(false), loadGLB(L, base + 'body_m_lo.glb' + q), loadGLB(L, base + 'body_f_lo.glb' + q),
      ...HAIRS.map((h) => loadGLB(L, base + 'hair_' + h + '_lo.glb' + q))])
      .then(([ok, bm, bf, ...hs]) => {
        if (!ok) return false;
        [['M', bm], ['F', bf]].forEach(([k, g]) => { H.low.bodies[k] = g.scene; });
        HAIRS.forEach((h, i) => { let mesh = null; hs[i].scene.updateMatrixWorld(true); hs[i].scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; }); H.low.hairs[h] = mesh; });
        H.low.ready = true; return true;
      }).catch((e) => { console.warn('HUM low', e); return false; });
    return H.low.promise;
  };
  // same cut as the shader (0 skin, 1 jacket, 2 shirt, 3 trousers, 4 shoes, 5 tie, 6 lapel, 7 button)
  function partJS(lm, x, y, z, tie) {
    const ax = Math.abs(x);
    if (ax > lm.wrist) return 0;
    if (y > lm.neck + 0.035 && ax < 0.14) return 0;
    if (ax > lm.wrist - 0.035) return 2;
    if (y > lm.neck - 0.025 && ax < 0.075 + (y - lm.neck) * 0.3) return 2;
    if (y < lm.ankle) return 4;
    if (y < lm.hem && ax < 0.3) return 3;
    const vb = lm.vb, open = Math.min((y - vb) * 0.3, 0.105);
    if (y < vb && ax < 0.3) {
      if (z > lm.front - 0.02 && ax < (vb - y) * 0.55 + 0.004) return 3;
      if (y < lm.legs - 0.04 && ax < 0.07) return 3;
    }
    if (z > lm.front && y > vb && ax < open) return tie && ax < 0.016 + (lm.neck - y) * 0.06 ? 5 : 2;
    return 1;
  }
  const v3 = new THREE.Vector3(), n3 = new THREE.Vector3();
  function posedLow(gender, hs, beard, mode) {
    const key = gender + '|' + hs + '|' + (beard ? 1 : 0) + '|' + mode;
    let c = H.low.cache.get(key); if (c) return c;
    const root = THREE.SkeletonUtils.clone(H.low.bodies[gender]); let body = null; const bones = {}, extra = [];
    root.traverse((o) => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh && o.material && /Superhero/i.test(o.material.name)) body = o; });
    const lm = landmarks(body);
    const p = { g: root, bones, t: 0.4 };
    const clip = H.clips[{ stand: 'Idle_Loop', sit: 'Sitting_Idle_Loop', type: 'Sitting_Idle_Loop', walk: 'Walk_Formal_Loop' }[mode] || 'Idle_Loop'];
    const mixer = new THREE.AnimationMixer(root), act = mixer.clipAction(clip); act.play(); act.time = 0.4; mixer.update(0);
    root.updateMatrixWorld(true);
    if (mode === 'type') typingPose(p, 0.4);
    root.updateMatrixWorld(true);
    const P = [], K = [], I = [], INF = [];
    const take = (mesh, kind, fixedMat) => {
      const g = mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal, base = P.length / 3;
      for (let i = 0; i < pos.count; i++) {
        v3.fromBufferAttribute(pos, i); n3.fromBufferAttribute(nor, i);
        let part = kind;
        let inf = 0;
        if (kind < 0) { part = partJS(lm, v3.x, v3.y, v3.z, true); inf = part === 0 ? 0 : part === 3 ? 0.02 : 0.012; }
        if (fixedMat) v3.applyMatrix4(fixedMat); else { mesh.boneTransform(i, v3); v3.applyMatrix4(mesh.matrixWorld); }
        P.push(v3.x, v3.y, v3.z); K.push(part); INF.push(inf);
      }
      const ix = g.index ? g.index.array : null;
      if (ix) for (let i = 0; i < ix.length; i++) I.push(ix[i] + base); else for (let i = 0; i < pos.count; i++) I.push(base + i);
    };
    take(body, -1);
    const hairM = (id) => {
      const src = H.low.hairs[id]; if (!src) return;
      if (src.isSkinnedMesh) {
        const names = src.skeleton.bones.map((b) => b.name), si = src.geometry.attributes.skinIndex, g = src.geometry.clone();
        const map = names.map((nm) => Math.max(0, body.skeleton.bones.findIndex((b) => b.name === nm)));
        const arr = new Uint16Array(si.count * 4);
        for (let i = 0; i < si.count; i++) { arr[i * 4] = map[si.getX(i)]; arr[i * 4 + 1] = map[si.getY(i)]; arr[i * 4 + 2] = map[si.getZ(i)]; arr[i * 4 + 3] = map[si.getW(i)]; }
        g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(arr, 4));
        const m = new THREE.SkinnedMesh(g, src.material); body.parent.add(m); m.bind(body.skeleton, body.bindMatrix); m.updateMatrixWorld(true);
        take(m, 8); extra.push(g);
      } else {
        const head = bones.Head, rel = new THREE.Matrix4().copy(head.matrixWorld).invert().multiply(body.matrixWorld).multiply(src.matrixWorld);
        // its place in the current pose = head bone now × (hair relative to the head in the bind pose)
        const rest = THREE.SkeletonUtils.clone(H.low.bodies[gender]); let rb = null, rh = null;
        rest.traverse((o) => { if (o.isBone && o.name === 'Head') rh = o; if (o.isSkinnedMesh && /Superhero/i.test(o.material.name)) rb = o; }); rest.updateMatrixWorld(true);
        rel.copy(rh.matrixWorld).invert().multiply(rb.matrixWorld).multiply(src.matrixWorld);
        take(src, 8, new THREE.Matrix4().multiplyMatrices(head.matrixWorld, rel));
      }
    };
    hairM(hs); if (beard) hairM('beard');
    mixer.stopAllAction(); mixer.uncacheRoot(root); extra.forEach((g) => g.dispose());
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setIndex(I); geo.computeVertexNormals();
    // clothes a little looser than the body (along the posed normal), then final normals
    { const pa = geo.attributes.position, na = geo.attributes.normal; for (let i = 0; i < pa.count; i++) if (INF[i]) pa.setXYZ(i, pa.getX(i) + na.getX(i) * INF[i], pa.getY(i) + na.getY(i) * INF[i], pa.getZ(i) + na.getZ(i) * INF[i]); geo.computeVertexNormals(); }
    c = { geo, part: Uint8Array.from(K) }; H.low.cache.set(key, c);
    return c;
  }
  // look: {gender, hs, beard, tie, skin, hair, shirt (jacket), inner, pants} as hex numbers; colours are sRGB hex like the
  // other baked Dash pieces. Returns a BufferGeometry in metres (feet at y 0, facing +z).
  H.lowGeo = function (look, mode) {
    const F = look.gender === 'F' ? 'F' : 'M', c = posedLow(F, look.hs === null ? 'none' : (look.hs || (F === 'F' ? 'long' : 'simpleparted')), F === 'M' && !!look.beard, mode || 'stand');
    const col = (h) => new THREE.Color(h).convertSRGBToLinear(), C = [col(look.skin != null ? look.skin : 0xC98E67), col(look.shirt != null ? look.shirt : 0x2b3442), col(look.inner != null ? look.inner : 0xE4E8EE),
      col(look.pants != null ? look.pants : 0x262B35), col(0x1b1715), col(look.tie ? (look.tieColor != null ? look.tieColor : 0x7a1f2b) : (look.inner != null ? look.inner : 0xE4E8EE)),
      col(look.shirt != null ? look.shirt : 0x2b3442).multiplyScalar(0.72), col(0x1b1715), col(look.hair != null ? look.hair : 0x2a2018)];
    const n = c.part.length, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const k = C[c.part[i]] || C[1]; arr[i * 3] = k.r; arr[i * 3 + 1] = k.g; arr[i * 3 + 2] = k.b; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', c.geo.attributes.position); g.setAttribute('normal', c.geo.attributes.normal); g.setIndex(c.geo.index);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  };
  H.dispose = function (p) {
    const i = H.list.indexOf(p); if (i >= 0) H.list.splice(i, 1);
    p.mixer.stopAllAction(); p.mixer.uncacheRoot(p.g);
    p.g.traverse((o) => { if (o.isMesh && o.material && o.material.userData && o.material.userData.u) o.material.dispose(); });
  };
})();
