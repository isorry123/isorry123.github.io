/* People for the 3D rooms (Nihon, the pub, the arcade, the sub).
   Low-poly figures built from cylinders and spheres: legs with knees so they
   can walk and sit, arms on shoulder pivots, a body that can bow and a head
   that turns to watch you go by. No model files: everything is made here.

   const crowd = createCrowd({ THREE, scene, shadows, getPlayer, groundAt, tag });
     getPlayer()  -> { x, z } where the visitor is standing
     groundAt(x, z) -> floor height or null (optional; default 0)
     tag(root, data) marks a figure as something you can click (optional)
   crowd.walker(look, stops, speed)  walks stops [x, z, wait, faceYaw|null, 'bow'?]
                                      in order and back again
   crowd.stander(look, x, z, yaw, mood)
   crowd.sitter(look, x, z, yaw, seatY, mood)
   crowd.update(dt, t)      call every frame
   crowd.blocks(x, z, r)    true if a walking figure is in the way
   crowd.greet(data, how)   the figure turns to face you and waves, or bows
                            (how, or the crowd's greeting: 'wave' | 'bow' | 'none')
   crowd.people             every figure

   look: { style: 'robe' | 'jacket' | 'shirt' | 'uniform', top, bottom, sash,
           skin, hair: 'bun' | 'topknot' | 'short' | 'long' | 'ponytail' | 'bald',
           hairColor, hat: 'kasa' | 'cap' | 'flat' | 'beanie' | 'sailor' | 'officer',
           headphones, beard, glasses, kid, scale,
           hold: 'umbrella' | 'lamp' | 'pole' | 'mug' | 'cup' | 'clipboard' | 'soda',
           lamp(parent) builds a hand lantern on the stick (for hold: 'lamp') }
   moods: 'idle' | 'chat' | 'pray' | 'drink' | 'cheer' | 'clap' | 'play' |
          'work' | 'lean' | 'watch' | 'dance' | 'salute'

   With prefers-reduced-motion people still walk, but don't bob or fidget. */

export function createCrowd({ THREE, scene, shadows = false, getPlayer, groundAt = () => 0, tag = () => {}, greeting = 'wave' }) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const any = a => a[Math.floor(Math.random() * a.length)];
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const turnTo = (a, b, k) => a + wrap(b - a) * Math.min(1, k);
  const people = [];
  const mats = new Map();
  const geos = [];
  const solid = c => {
    if (!mats.has(c)) mats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
    return mats.get(c);
  };
  const cast = o => { if (shadows) { o.castShadow = true; o.receiveShadow = true; } return o; };
  function cyl(rt, rb, h, mat, x, y, z, parent, seg = 8) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg); geos.push(g);
    const m = cast(new THREE.Mesh(g, mat)); m.position.set(x, y, z); parent.add(m); return m;
  }
  function box(w, h, d, mat, x, y, z, parent) {
    const g = new THREE.BoxGeometry(w, h, d); geos.push(g);
    const m = cast(new THREE.Mesh(g, mat)); m.position.set(x, y, z); parent.add(m); return m;
  }
  function ball(r, mat, x, y, z, parent, sx = 1, sy = 1, sz = 1, part) {
    const g = part ? new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, part) : new THREE.SphereGeometry(r, 14, 10); geos.push(g);
    const m = cast(new THREE.Mesh(g, mat)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
  }
  function rod(a, b, r, mat, parent) {
    const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
    const m = cyl(r, r, len, mat, 0, 0, 0, parent, 5);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return m;
  }

  const SKIN = [0xf0cfae, 0xe8c4a0, 0xd9b08a, 0xc89a74, 0xa87a58, 0x7a5238];
  const HAIR = [0x0c0b0e, 0x2a1a10, 0x4a2e18, 0x7a5a30, 0xb08a50, 0x8a8a8a];
  const TOPS = [0x2a3a6a, 0x6a2a24, 0x3a5a4a, 0x8a6a2a, 0x1e1e26, 0x5a6a7a, 0x7a3a4a, 0x2f6a6a, 0xc8c0b0];

  function build(look = {}) {
    const L = {
      style: 'shirt', hair: any(['short', 'short', 'long', 'ponytail', 'bun']),
      top: any(TOPS), bottom: 0x24242c, sash: 0xd8b04a, skin: any(SKIN), hairColor: any(HAIR),
      scale: 1, ...look,
    };
    const scale = L.kid ? 0.72 * (L.scale || 1) : L.scale;
    const root = new THREE.Group(); root.scale.setScalar(scale); scene.add(root);
    const skin = solid(L.skin), top = solid(L.top), bottom = solid(L.bottom), hairMat = solid(L.hairColor);
    const shoe = solid(L.style === 'uniform' ? 0x0c0c0e : 0x3a2618);
    const hipY = 0.84;
    // Legs: thigh on the hip, shin on the knee.
    const legMat = L.style === 'robe' ? skin : bottom;
    const legs = [-1, 1].map(s => {
      const thigh = new THREE.Group(); thigh.position.set(s * 0.085, hipY, 0); root.add(thigh);
      cyl(0.062, 0.052, 0.42, legMat, 0, -0.21, 0, thigh, 7);
      const knee = new THREE.Group(); knee.position.y = -0.42; thigh.add(knee);
      cyl(0.05, 0.042, 0.38, legMat, 0, -0.19, 0, knee, 7);
      box(0.09, 0.05, 0.2, shoe, 0, -0.395, 0.035, knee);
      return { thigh, knee };
    });
    // A long robe hangs from the hips; hidden when sitting.
    let skirt = null;
    if (L.style === 'robe') skirt = cyl(0.2, 0.27, 0.74, top, 0, hipY - 0.35, 0, root, 10);
    const torso = new THREE.Group(); torso.position.y = hipY; root.add(torso);
    cyl(0.17, 0.2, 0.6, top, 0, 0.3, 0, torso, 10);
    if (L.style === 'jacket') cyl(0.21, 0.23, 0.22, top, 0, -0.06, 0, torso, 10);
    if (L.style === 'robe' || L.style === 'jacket') {
      cyl(0.205, 0.205, 0.12, solid(L.sash), 0, 0.1, 0, torso, 10);
      const c1 = box(0.03, 0.22, 0.02, solid(0xe8e0d0), 0.04, 0.48, 0.17, torso); c1.rotation.z = 0.5;
      const c2 = box(0.03, 0.22, 0.02, solid(0xe8e0d0), -0.04, 0.48, 0.17, torso); c2.rotation.z = -0.5;
    } else {
      cyl(0.205, 0.2, 0.1, bottom, 0, 0.02, 0, torso, 10); // waistband
      if (L.style === 'uniform') {
        // Navy blues: a white square collar and a neckerchief.
        box(0.3, 0.16, 0.02, solid(0xe8e8f0), 0, 0.52, -0.17, torso);
        const k = box(0.08, 0.14, 0.02, solid(0x101018), 0, 0.42, 0.18, torso); k.rotation.z = Math.PI / 4;
      }
      if (L.apron) box(0.3, 0.5, 0.02, solid(L.apron), 0, 0.15, 0.2, torso);
    }
    // Head.
    const head = new THREE.Group(); head.position.y = 0.66; torso.add(head);
    ball(0.105, skin, 0, 0.06, 0, head, 0.95, 1.08, 1);
    if (L.hair !== 'bald') ball(0.112, hairMat, 0, 0.095, -0.012, head, 1, 1, 1, Math.PI * 0.5).rotation.x = -0.35;
    // Two dark eyes, so faces have somewhere to look from.
    for (const s of [-1, 1]) ball(0.012, solid(0x141016), s * 0.036, 0.075, 0.094, head);
    if (L.hair === 'bun') ball(0.07, hairMat, 0, 0.2, -0.05, head, 1.3, 0.8, 1);
    if (L.hair === 'topknot') { const k = cyl(0.02, 0.02, 0.12, hairMat, 0, 0.2, 0, head, 6); k.rotation.x = Math.PI / 2; }
    if (L.hair === 'long') box(0.2, 0.26, 0.06, hairMat, 0, -0.04, -0.08, head);
    if (L.hair === 'ponytail') { const p = cyl(0.03, 0.015, 0.22, hairMat, 0, 0.02, -0.13, head, 6); p.rotation.x = 0.4; }
    if (L.beard) ball(0.08, hairMat, 0, -0.01, 0.04, head, 1.05, 0.8, 0.9);
    if (L.glasses) { const gm = solid(0x111111); box(0.17, 0.02, 0.02, gm, 0, 0.08, 0.1, head); }
    if (L.hat === 'kasa') { const g = new THREE.ConeGeometry(0.34, 0.18, 16); geos.push(g); const m = cast(new THREE.Mesh(g, solid(0xb59a5a))); m.position.y = 0.23; head.add(m); }
    if (L.hat === 'cap') { ball(0.115, solid(L.hatColor || 0xb8302a), 0, 0.1, 0, head, 1, 0.8, 1, Math.PI * 0.5); box(0.14, 0.015, 0.1, solid(L.hatColor || 0xb8302a), 0, 0.12, 0.1, head); }
    if (L.hat === 'flat') { cyl(0.13, 0.13, 0.05, solid(L.hatColor || 0x4a4a42), 0, 0.15, 0.02, head, 12); box(0.16, 0.02, 0.08, solid(L.hatColor || 0x4a4a42), 0, 0.13, 0.12, head); }
    if (L.hat === 'beanie') ball(0.12, solid(L.hatColor || 0x2a4a6a), 0, 0.105, -0.005, head, 1, 0.95, 1, Math.PI * 0.5);
    if (L.hat === 'sailor') cyl(0.12, 0.11, 0.07, solid(0xf2f2f6), 0, 0.17, 0, head, 14);
    if (L.hat === 'officer') { cyl(0.14, 0.12, 0.07, solid(0xf2f2f6), 0, 0.18, 0, head, 14); box(0.15, 0.015, 0.08, solid(0x111111), 0, 0.14, 0.11, head); }
    if (L.headphones) { const hm = solid(0x1a1a1e); for (const s of [-1, 1]) ball(0.04, hm, s * 0.105, 0.06, 0, head, 0.6, 1, 1); const band = new THREE.TorusGeometry(0.11, 0.012, 4, 16, Math.PI); geos.push(band); const b = new THREE.Mesh(band, hm); b.position.y = 0.07; head.add(b); }
    // Arms.
    const sleeve = L.style === 'uniform' || L.style === 'shirt' ? top : top;
    const arms = [-1, 1].map(s => {
      const arm = new THREE.Group(); arm.position.set(s * 0.215, 0.54, 0); torso.add(arm);
      cyl(0.05, 0.065, 0.42, sleeve, 0, -0.21, 0, arm, 7);
      if (L.style === 'robe') box(0.03, 0.26, 0.2, top, s * 0.03, -0.3, -0.02, arm);
      ball(0.04, skin, 0, -0.46, 0, arm);
      return arm;
    });
    // Something held in the right hand.
    const hand = new THREE.Group(); hand.position.y = -0.46; arms[1].add(hand);
    let hold = 0;
    if (L.hold === 'umbrella') {
      hold = -1.2; hand.rotation.x = 1.2;
      cyl(0.01, 0.01, 1.0, solid(0x2a1a10), 0, 0.45, 0, hand, 4);
      const g = new THREE.ConeGeometry(0.62, 0.28, 18, 1, true); geos.push(g);
      const c = cast(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: L.umbrellaColor || any([0xb8301e, 0x2a3a6a, 0xd8b04a, 0x5a2a4a]), side: THREE.DoubleSide, roughness: 0.8 })));
      c.position.y = 0.95; hand.add(c);
    } else if (L.hold === 'lamp') {
      hold = -0.5; hand.rotation.x = 0.5;
      rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.05, 0.4), 0.008, solid(0x2a1a10), hand);
      const at = new THREE.Group(); at.position.set(0, -0.14, 0.4); hand.add(at);
      L.lamp?.(at);
    } else if (L.hold === 'pole') {
      hold = -0.4;
      box(1.5, 0.04, 0.04, solid(0x2a1a10), 0, 0.6, 0, torso);
      for (const s of [-1, 1]) { cyl(0.004, 0.004, 0.45, solid(0xb9a37a), s * 0.7, 0.38, 0, torso, 3); cyl(0.13, 0.11, 0.22, solid(0x5a4030), s * 0.7, 0.1, 0, torso, 10); }
    } else if (L.hold === 'mug') {
      const glass = new THREE.MeshStandardMaterial({ color: 0xc88a2a, roughness: 0.2, transparent: true, opacity: 0.85 });
      cyl(0.04, 0.035, 0.13, glass, 0, -0.02, 0.05, hand, 10);
      cyl(0.041, 0.041, 0.025, solid(0xf2ead8), 0, 0.055, 0.05, hand, 10);
    } else if (L.hold === 'cup') {
      cyl(0.035, 0.03, 0.06, solid(0xd8d0c0), 0, 0, 0.05, hand, 10);
    } else if (L.hold === 'soda') {
      cyl(0.03, 0.03, 0.11, solid(L.sodaColor || 0xd8302a), 0, 0, 0.05, hand, 10);
    } else if (L.hold === 'clipboard') {
      hold = -0.9;
      const cb = box(0.2, 0.26, 0.015, solid(0x8a6a3a), 0, 0.02, 0.08, hand); cb.rotation.x = -0.6;
    }
    return { root, torso, head, legs, arms, hand, skirt, hold, L };
  }

  function add(look, extra) {
    const f = build(look);
    const data = { id: 'person-' + people.length, person: true, ...(look.data || {}) };
    f.root.traverse(c => { c.userData = data; });
    tag(f.root, data);
    const p = { ...f, data, phase: rnd(0, 10), walk: 0, x: 0, z: 0, y: 0, yaw: 0, bow: 0, bowT: 0, look: 0, mood: 'idle', seat: null, ...extra };
    people.push(p);
    return p;
  }
  function walker(look, stops, speed = 1) {
    const i = Math.floor(Math.random() * stops.length);
    return add(look, { route: { stops, i, dir: 1, wait: rnd(0, 2), speed: speed * rnd(0.9, 1.1) }, x: stops[i][0], z: stops[i][1] });
  }
  function stander(look, x, z, yaw, mood = 'idle') { return add(look, { x, z, yaw, mood }); }
  function sitter(look, x, z, yaw, seatY, mood = 'idle') {
    const p = add(look, { x, z, yaw, mood, seat: seatY });
    if (p.skirt) p.skirt.visible = false;
    return p;
  }
  function blocks(x, z, r = 0.25) {
    for (const p of people) if (p.route && Math.hypot(x - p.x, z - p.z) < r + 0.25) return true;
    return false;
  }
  function greet(data, how = greeting) {
    const p = people.find(q => q.data === data);
    if (p) {
      p.greetHow = how;
      if (p.bowT <= 0 && !p.route && p.seat == null && p.homeYaw == null) p.homeYaw = p.yaw;
      p.bowT = 2.1;
    }
    return p;
  }

  function update(dt, t) {
    const pl = getPlayer();
    for (const p of people) {
      let moving = false;
      const r = p.route;
      if (r && p.bowT <= 0) {
        const s = r.stops[r.i];
        if (r.wait > 0) {
          r.wait -= dt;
          if (s[3] != null) p.yaw = turnTo(p.yaw, s[3], dt * 3);
          if (r.wait <= 0) {
            if (r.i + r.dir >= r.stops.length || r.i + r.dir < 0) r.dir *= -1;
            r.i += r.dir;
          }
        } else {
          const dx = s[0] - p.x, dz = s[1] - p.z, d = Math.hypot(dx, dz);
          if (d < 0.08) r.wait = s[2] || 0.0001;
          else {
            // Wait for the visitor if they're standing right in the way.
            const px = pl.x - p.x, pz = pl.z - p.z, pd = Math.hypot(px, pz);
            const ahead = pd < 0.9 && (px * dx + pz * dz) / (pd * d + 1e-6) > 0.4;
            p.yaw = turnTo(p.yaw, Math.atan2(dx, dz), dt * 6);
            if (!ahead) {
              const step = Math.min(d, r.speed * dt);
              p.x += (dx / d) * step; p.z += (dz / d) * step;
              moving = true;
            }
          }
        }
      }
      if (moving) p.phase += dt * r.speed * 5.2;
      p.walk += ((moving ? 1 : 0) - p.walk) * Math.min(1, dt * 8);
      const sw = Math.sin(p.phase) * p.walk;
      const fid = reduceMotion ? 0 : 1;
      // Legs.
      if (p.seat != null) {
        p.legs.forEach(l => { l.thigh.rotation.x = -1.5; l.knee.rotation.x = 1.5; });
        if (p.mood === 'dance' || p.mood === 'cheer') p.legs[0].knee.rotation.x = 1.5 + Math.sin(t * 6 + p.phase) * 0.15 * fid; // tapping a foot
      } else {
        const amp = p.L.style === 'robe' ? 0.32 : 0.5;
        p.legs.forEach((l, i) => {
          const s = i ? -sw : sw;
          l.thigh.rotation.x = s * amp;
          l.knee.rotation.x = Math.max(0, -s) * amp * 1.3;
        });
      }
      // Arms.
      p.arms[0].rotation.set(-sw * 0.4, 0, 0);
      p.arms[1].rotation.set(p.hold ? p.hold + sw * 0.05 : sw * 0.4, 0, 0);
      let bow = 0, bounce = 0;
      const k = t + p.phase;
      switch (p.mood) {
        case 'chat':
          if (!p.hold) p.arms[1].rotation.x = -0.5 - Math.max(0, Math.sin(k * 1.3)) * 0.5 * fid;
          p.head.rotation.z = Math.sin(k * 0.9) * 0.08 * fid; break;
        case 'pray':
          p.arms.forEach((a, i) => { a.rotation.x = -1.1; a.rotation.z = (i ? 1 : -1) * 0.55; });
          bow = 0.25 + Math.max(0, Math.sin(k * 0.4)) * 0.5 * fid; break;
        case 'drink': {
          const lift = Math.max(0, Math.sin(k * 0.45)) * fid;
          p.arms[1].rotation.x = -0.6 - lift * 1.2; p.arms[0].rotation.x = -0.3; break;
        }
        case 'cheer':
          p.arms[1].rotation.x = -2.6 + Math.sin(k * 5) * 0.25 * fid; p.arms[1].rotation.z = 0.2;
          p.arms[0].rotation.x = -0.3; bounce = Math.abs(Math.sin(k * 5)) * 0.03 * fid; break;
        case 'clap': {
          const c = Math.sin(k * 9) * fid;
          p.arms.forEach((a, i) => { a.rotation.x = -1.0; a.rotation.z = (i ? 1 : -1) * (0.45 + c * 0.12); }); break;
        }
        case 'play': // at a cabinet: hands on the controls, jabbing buttons
          p.arms[0].rotation.x = -0.95 + Math.sin(k * 7) * 0.08 * fid; p.arms[0].rotation.z = -0.15 + Math.sin(k * 3.1) * 0.12 * fid;
          p.arms[1].rotation.x = -0.95 + Math.max(0, Math.sin(k * 11)) * 0.12 * fid; p.arms[1].rotation.z = 0.15;
          p.head.rotation.x = 0.1; bounce = Math.abs(Math.sin(k * 2.2)) * 0.01 * fid; break;
        case 'work': // at a console: both hands on it, a twitch now and then
          p.arms.forEach((a, i) => { a.rotation.x = -0.9 + Math.sin(k * (5 + i * 2)) * 0.05 * fid; a.rotation.z = (i ? 1 : -1) * 0.12; });
          p.head.rotation.x = 0.12; break;
        case 'lean': // elbows on the bar
          p.arms.forEach((a, i) => { a.rotation.x = -1.35; a.rotation.z = (i ? 1 : -1) * 0.3; });
          bow = 0.15; break;
        case 'watch':
          p.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * 0.15; a.rotation.x = -0.2; }); break;
        case 'dance':
          p.arms[0].rotation.x = -1.1 + Math.sin(k * 4) * 0.4 * fid; p.arms[1].rotation.x = -1.1 - Math.sin(k * 4) * 0.4 * fid;
          bounce = Math.abs(Math.sin(k * 4)) * 0.05 * fid; p.head.rotation.z = Math.sin(k * 4) * 0.1 * fid; break;
        case 'salute':
          p.arms[1].rotation.set(-2.2, 0, 0.9); break;
      }
      // Bowing back when clicked.
      if (p.bowT > 0) {
        // Stop, turn to face the visitor, then bow. Seated people just bow.
        p.bowT -= dt;
        let facing = true;
        if (p.seat == null) {
          const want = Math.atan2(pl.x - p.x, pl.z - p.z);
          p.yaw = turnTo(p.yaw, want, dt * 7);
          facing = Math.abs(wrap(want - p.yaw)) < 0.3;
        }
        if (p.greetHow === 'bow' && facing && p.bowT < 1.6) p.bow = Math.min(1, p.bow + dt * 3);
        else p.bow = Math.max(0, p.bow - dt * 3);
        if (p.greetHow === 'wave' && facing) {
          // Right hand up, waving side to side.
          p.arms[1].rotation.set(-2.7, 0, 0.25 + Math.sin(t * 9) * 0.35);
        }
      } else if (!r && p.homeYaw != null) {
        // Then go back to what they were doing.
        p.yaw = turnTo(p.yaw, p.homeYaw, dt * 2.5);
        p.bow = Math.max(0, p.bow - dt * 2);
        if (Math.abs(wrap(p.homeYaw - p.yaw)) < 0.01) p.homeYaw = null;
      } else if (r && r.wait > 1 && r.wait < 2.6 && r.stops[r.i][4] === 'bow') p.bow = Math.min(1, p.bow + dt * 2);
      else p.bow += (bow - p.bow) * Math.min(1, dt * 3);
      p.torso.rotation.x = p.bow * 0.6;
      // Look at the visitor when they're close.
      const lx = pl.x - p.x, lz = pl.z - p.z, ld = Math.hypot(lx, lz);
      let want = 0;
      if (ld < 3.2 && ld > 0.01 && p.mood !== 'play' && p.mood !== 'work') want = Math.max(-1, Math.min(1, wrap(Math.atan2(lx, lz) - p.yaw)));
      p.look += (want - p.look) * Math.min(1, dt * 3);
      p.head.rotation.y = p.look;
      // Place it: standing on the floor (or a bridge), or on a seat.
      const scale = p.root.scale.y;
      const y = p.seat != null ? p.seat - 0.82 * scale + 0.02 : (groundAt(p.x, p.z) ?? 0);
      p.root.position.set(p.x, y + Math.abs(sw) * 0.025 + bounce, p.z);
      p.root.rotation.y = p.yaw;
    }
  }

  function dispose() {
    geos.forEach(g => g.dispose());
    mats.forEach(m => m.dispose());
  }

  return { people, walker, stander, sitter, update, blocks, greet, dispose };
}

export const GREETINGS = {
  town: ['&ldquo;Konbanwa.&rdquo; Good evening', '&ldquo;Lovely moon tonight.&rdquo;', '&ldquo;Have you tried the tea stall?&rdquo;', '&ldquo;The bell across the river is very old.&rdquo;', '&ldquo;Mind the cat. She owns this street.&rdquo;', '&ldquo;You came through the round brass door? Strange.&rdquo;'],
  pub: ['&ldquo;Sláinte!&rdquo;', '&ldquo;Is the accordion player on tonight?&rdquo;', '&ldquo;Pull up a stool, there\'s room.&rdquo;', '&ldquo;Best pint this side of the Atlantic.&rdquo;', '&ldquo;Grand night for it.&rdquo;', '&ldquo;They\'re playing my song!&rdquo;'],
  arcade: ['&ldquo;Shh, I\'m about to beat the high score.&rdquo;', '&ldquo;Got any quarters?&rdquo;', '&ldquo;The pizza here is actually good.&rdquo;', '&ldquo;Have you tried the slots? I\'m on a streak.&rdquo;', '&ldquo;Player two, press start!&rdquo;', '&ldquo;This jukebox slaps.&rdquo;'],
  sub: ['&ldquo;Aye, sir.&rdquo;', '&ldquo;Quiet on the boat. Sonar\'s listening.&rdquo;', '&ldquo;Coffee\'s cold again, Captain.&rdquo;', '&ldquo;All systems nominal.&rdquo;', '&ldquo;Depth holding steady.&rdquo;', '&ldquo;Something big out there on the last ping...&rdquo;'],
};
