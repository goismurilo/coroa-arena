(() => {
  if (typeof THREE === 'undefined') {
    document.body.innerHTML = '<p style="padding:24px">Não foi possível carregar o Three.js. Verifique a conexão e recarregue.</p>';
    return;
  }

  const canvas = document.querySelector('#game');
  const rankingEl = document.querySelector('#ranking');
  const overlayRankingEl = document.querySelector('#overlay-ranking');
  const overlay = document.querySelector('#overlay');
  const overlayTitle = document.querySelector('#overlay-title');
  const overlayKicker = document.querySelector('#overlay-kicker');
  const startBtn = document.querySelector('#start');
  const restartBtn = document.querySelector('#restart');
  const timerEl = document.querySelector('#timer');
  const hintEl = document.querySelector('#hint');
  const buffEl = document.querySelector('#buff');
  const debuffEl = document.querySelector('#debuff');
  const nameInput = document.querySelector('#name');
  const labelsRoot = document.querySelector('#labels');
  const shootBtn = document.querySelector('#shoot-btn');

  const socket = io();
  const keys = new Set();
  const touchDir = { x: 0, z: 0 };
  const avatars = new Map();
  const itemMeshes = new Map();
  const corkMeshes = new Map();
  let latest = null;
  let selfId = null;
  let lastInput = { x: 0, z: 0 };
  let displayAngle = 0;

  const BUFF_LABEL = {
    cerveja: 'Cerveja · mais velocidade',
    cigarro: 'Cigarro · fumaça nos rivais',
    cachaca: 'Cachaça · dash deixa o outro bêbado',
    rolha: 'Rolha · F para atirar'
  };
  const DEBUFF_LABEL = {
    lento: 'Lento · fumaça do cigarro',
    bebado: 'Bêbado · controles invertidos'
  };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x1a0e08, 1);
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x1a0e08, 0.032);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
  camera.position.set(18, 20, 18);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight(0xffd9a0, 0x2a1208, 0.55));
  const sun = new THREE.DirectionalLight(0xffc07a, 0.7);
  sun.position.set(8, 16, 4);
  sun.castShadow = true;
  scene.add(sun);

  const lampLight = new THREE.PointLight(0xffb347, 2.8, 22, 1.6);
  lampLight.position.set(0, 4.2, 0);
  scene.add(lampLight);

  const tableGroup = new THREE.Group();
  scene.add(tableGroup);

  const table = new THREE.Mesh(
    new THREE.CylinderGeometry(12, 12.35, 1.15, 64),
    new THREE.MeshStandardMaterial({ color: 0x6b3e22, roughness: 0.82, metalness: 0.04 })
  );
  table.position.y = -0.55;
  table.receiveShadow = true;
  tableGroup.add(table);

  const grain = new THREE.Mesh(
    new THREE.CylinderGeometry(11.2, 11.2, 0.04, 48),
    new THREE.MeshStandardMaterial({ color: 0x4e2b16, roughness: 0.9, metalness: 0 })
  );
  grain.position.y = 0.04;
  tableGroup.add(grain);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(12.08, 0.16, 8, 72),
    new THREE.MeshStandardMaterial({ color: 0x3a2212, roughness: 0.55, metalness: 0.15 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.04;
  tableGroup.add(rim);

  const capMat = new THREE.MeshStandardMaterial({
    color: 0xb42318,
    emissive: 0x4a0c08,
    emissiveIntensity: 0.35,
    metalness: 0.72,
    roughness: 0.32
  });
  const tableCap = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.28, 0.2, 32), capMat);
  tableCap.position.y = 0.14;
  tableCap.receiveShadow = true;
  tableGroup.add(tableCap);

  const capFace = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 1.55, 0.05, 28),
    new THREE.MeshStandardMaterial({ color: 0xe8b84a, metalness: 0.85, roughness: 0.28, emissive: 0x5a3a00, emissiveIntensity: 0.25 })
  );
  capFace.position.y = 0.25;
  tableGroup.add(capFace);

  for (let i = 0; i < 24; i += 1) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.12), capMat);
    const a = (i / 24) * Math.PI * 2;
    tooth.position.set(Math.cos(a) * 2.22, 0.14, Math.sin(a) * 2.22);
    tooth.rotation.y = -a;
    tableGroup.add(tooth);
  }

  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 1.4, 16, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xc45c1a, side: THREE.DoubleSide, roughness: 0.45, emissive: 0x5a2208, emissiveIntensity: 0.4 })
  );
  lampShade.position.y = 5.1;
  scene.add(lampShade);

  const lampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe0a0 })
  );
  lampBulb.position.y = 4.45;
  scene.add(lampBulb);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(80, 40),
    new THREE.MeshStandardMaterial({ color: 0x140904, roughness: 1 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.5;
  scene.add(floor);

  for (let i = 0; i < 6; i += 1) {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.1, 1.2),
      new THREE.MeshStandardMaterial({ color: i % 2 ? 0x8a4b1f : 0x2f6b32, roughness: 0.7 })
    );
    const a = (i / 6) * Math.PI * 2 + 0.4;
    crate.position.set(Math.cos(a) * 16.5, -1.7, Math.sin(a) * 16.5);
    crate.rotation.y = a;
    scene.add(crate);
  }

  const limbMat = () => new THREE.MeshStandardMaterial({ color: 0x3a2212, roughness: 0.55 });

  function makeBeer() {
    const g = new THREE.Group();
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.7, 10),
      new THREE.MeshStandardMaterial({ color: 0x1f6b32, roughness: 0.35, metalness: 0.2 })
    );
    bottle.position.y = 0.4;
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: 0x174c24, roughness: 0.3 })
    );
    neck.position.y = 0.86;
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8),
      new THREE.MeshStandardMaterial({ color: 0xe8b84a, metalness: 0.8 })
    );
    top.position.y = 1.02;
    g.add(bottle, neck, top);
    return g;
  }

  function makeCigarette() {
    const g = new THREE.Group();
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.7, 8),
      new THREE.MeshStandardMaterial({ color: 0xf4e4c1, roughness: 0.7 })
    );
    stick.rotation.z = Math.PI / 2;
    stick.position.y = 0.28;
    const filter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: 0xd48a3a, roughness: 0.6 })
    );
    filter.rotation.z = Math.PI / 2;
    filter.position.set(-0.28, 0.28, 0);
    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff5a1f })
    );
    ember.position.set(0.36, 0.28, 0);
    g.add(stick, filter, ember);
    return g;
  }

  function makeCachaca() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.2, 0.55, 10),
      new THREE.MeshStandardMaterial({ color: 0xc47a22, roughness: 0.25, metalness: 0.15, transparent: true, opacity: 0.9 })
    );
    body.position.y = 0.35;
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x8a5414, roughness: 0.3 })
    );
    neck.position.y = 0.72;
    g.add(body, neck);
    return g;
  }

  function makeRolha() {
    const g = new THREE.Group();
    const cork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.27, 0.48, 10),
      new THREE.MeshStandardMaterial({ color: 0xc4a574, roughness: 0.85 })
    );
    cork.position.y = 0.42;
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.255, 0.045, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xb42318, metalness: 0.4 })
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.57;
    g.add(cork, band);
    return g;
  }

  function makeCorkShot() {
    return new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.40, 0.80, 8),
      new THREE.MeshStandardMaterial({ color: 0xd2b48c, roughness: 0.7 })
    );
  }

  function makeItemMesh(type) {
    if (type === 'cerveja') return makeBeer();
    if (type === 'cigarro') return makeCigarette();
    if (type === 'rolha') return makeRolha();
    return makeCachaca();
  }

  function makeBottlePerson(color) {
    const group = new THREE.Group();
    const glass = new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.18 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 1.05, 12), glass);
    body.position.y = 0.92;
    body.castShadow = true;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.32, 10), glass);
    neck.position.y = 1.58;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: 0xe8b84a, metalness: 0.8, roughness: 0.28, emissive: 0x5a3a00, emissiveIntensity: 0.15 })
    );
    cap.position.y = 1.78;
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xe8b84a })
    );
    glow.position.y = 2.02;
    const smoke = new THREE.Mesh(
      new THREE.SphereGeometry(1.4, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xbbbfc4, transparent: true, opacity: 0.12 })
    );
    smoke.position.y = 1.1;
    smoke.visible = false;

    const wood = limbMat();
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.62, 6), wood);
    leftArm.position.set(-0.48, 1.05, 0);
    leftArm.rotation.z = 0.35;
    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.62, 6), wood);
    rightArm.position.set(0.48, 1.05, 0);
    rightArm.rotation.z = -0.35;
    const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.55, 6), wood);
    leftLeg.position.set(-0.16, 0.28, 0);
    const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.55, 6), wood);
    rightLeg.position.set(0.16, 0.28, 0);

    group.add(body, neck, cap, glow, smoke, leftArm, rightArm, leftLeg, rightLeg);
    return { group, body, cap, glow, smoke, leftArm, rightArm, leftLeg, rightLeg };
  }

  function resize() {
    const width = innerWidth;
    const height = innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  function formatTime(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(total / 60);
    const rest = String(total % 60).padStart(2, '0');
    return `${minutes}:${rest}`;
  }

  function renderRanking(target, ranking, highlightId) {
    target.innerHTML = '';
    ranking.forEach((entry, index) => {
      const item = document.createElement('li');
      if (entry.id === highlightId) item.className = 'you';
      const host = entry.isHost ? '<span class="host-tag">DONO</span>' : '';
      item.innerHTML = `<span>${index + 1}. ${entry.name}${host}</span><span class="score">${entry.score}</span>`;
      target.append(item);
    });
  }

  function upsertAvatar(player) {
    let avatar = avatars.get(player.id);
    if (!avatar) {
      const bottle = makeBottlePerson(player.color);
      scene.add(bottle.group);
      const label = document.createElement('div');
      label.className = 'label';
      labelsRoot.append(label);
      avatar = { ...bottle, label, x: player.x, z: player.z, walk: 0 };
      avatars.set(player.id, avatar);
    }
    avatar.body.material.color.set(player.color);
    avatar.targetX = player.x;
    avatar.targetZ = player.z;
    avatar.dashing = player.dashing;
    avatar.onCrown = player.onCrown;
    avatar.smoking = player.smoking;
    avatar.name = player.name;
    avatar.isHost = player.isHost;
    avatar.fx = player.fx;
    avatar.fz = player.fz;
    return avatar;
  }

  function syncMap(source, store, factory) {
    const present = new Set(source.map((entry) => entry.id));
    for (const [id, mesh] of store) {
      if (!present.has(id)) {
        scene.remove(mesh);
        store.delete(id);
      }
    }
    source.forEach((entry) => {
      let mesh = store.get(entry.id);
      if (!mesh) {
        mesh = factory(entry);
        scene.add(mesh);
        store.set(entry.id, mesh);
      }
      mesh.position.set(entry.x, 0.22, entry.z);
    });
  }

  function projectLabel(avatar) {
    const pos = avatar.group.position.clone();
    pos.y += 2.35;
    pos.project(camera);
    const x = (pos.x * 0.5 + 0.5) * innerWidth;
    const y = (-pos.y * 0.5 + 0.5) * innerHeight;
    avatar.label.style.left = `${x}px`;
    avatar.label.style.top = `${y}px`;
    avatar.label.textContent = avatar.isHost ? `${avatar.name} · dono` : avatar.name;
    avatar.label.style.opacity = pos.z > 1 ? '0' : '1';
  }

  function isHost() {
    return Boolean(latest && latest.hostId === selfId);
  }

  function setOverlay(visible, kicker, title, { start = false, restart = false, banner = false, startEnabled = false } = {}) {
    overlay.hidden = !visible;
    overlay.classList.toggle('banner', banner);
    overlayKicker.textContent = kicker;
    overlayTitle.textContent = title;
    startBtn.hidden = !start;
    startBtn.disabled = !startEnabled;
    restartBtn.hidden = !restart;
  }

  function applySnapshot(data) {
    latest = data;
    selfId = socket.id;
    const present = new Set(data.players.map((player) => player.id));
    for (const [id, avatar] of avatars) {
      if (!present.has(id)) {
        scene.remove(avatar.group);
        avatar.label.remove();
        avatars.delete(id);
      }
    }
    data.players.forEach(upsertAvatar);
    syncMap(data.items || [], itemMeshes, (item) => makeItemMesh(item.type));
    syncMap(data.projectiles || [], corkMeshes, () => makeCorkShot());
    renderRanking(rankingEl, data.ranking, selfId);
    timerEl.textContent = formatTime(data.timerRemaining);

    const me = data.players.find((player) => player.id === selfId);
    if (me?.buff) {
      buffEl.hidden = false;
      buffEl.textContent = `${BUFF_LABEL[me.buff.type] || me.buff.type} · ${Math.ceil(me.buff.remaining)}s`;
    } else {
      buffEl.hidden = true;
    }
    if (me?.debuff) {
      debuffEl.hidden = false;
      debuffEl.textContent = `${DEBUFF_LABEL[me.debuff.type] || me.debuff.type} · ${Math.ceil(me.debuff.remaining)}s`;
    } else {
      debuffEl.hidden = true;
    }
    shootBtn.hidden = me?.buff?.type !== 'rolha';

    if (data.phase === 'waiting') {
      const ready = data.playerCount >= data.minPlayers;
      if (isHost()) {
        setOverlay(true, 'Você é o dono da mesa', ready ? 'Mande a rodada começar' : 'Espere mais um freguês', {
          start: true,
          startEnabled: ready,
          banner: true
        });
      } else {
        setOverlay(true, 'Mesa aberta', 'Aguardando o dono da mesa…', { banner: true });
      }
      overlayRankingEl.innerHTML = '';
      hintEl.textContent = ready
        ? 'Fique na tampa. Espaço = dash. F = rolha.'
        : 'Chame mais alguém pela mesma URL.';
    } else if (data.phase === 'countdown') {
      const seconds = Math.ceil(data.countdownRemaining);
      setOverlay(true, 'A mesa vai girar', `Começa em ${seconds}`, { banner: true });
      overlayRankingEl.innerHTML = '';
      hintEl.textContent = 'Corra para a tampa. Espaço empurra rivais.';
    } else if (data.phase === 'playing') {
      setOverlay(false, '', '');
      hintEl.textContent = 'Tampa pontua. Mesa gira. Espaço = dash. F atira rolha.';
    } else if (data.phase === 'ended') {
      const winner = data.ranking[0];
      const title = winner ? `${winner.name} pagou o chope!` : 'Fim de rodada';
      setOverlay(true, 'Ranking da mesa', title, { restart: isHost() });
      renderRanking(overlayRankingEl, data.ranking, selfId);
      hintEl.textContent = isHost() ? 'Só o dono manda a próxima rodada.' : 'Espere o dono da mesa mandar de novo.';
    }
  }

  socket.on('snapshot', applySnapshot);
  socket.on('room-full', () => {
    setOverlay(true, 'Mesa lotada', 'Este boteco já tem 8 fregueses.');
  });

  function inputVector() {
    let lx = touchDir.x;
    let lz = touchDir.z;
    if (keys.has('arrowleft') || keys.has('a')) lx -= 1;
    if (keys.has('arrowright') || keys.has('d')) lx += 1;
    if (keys.has('arrowup') || keys.has('w')) lz -= 1;
    if (keys.has('arrowdown') || keys.has('s')) lz += 1;
    const inv = 1 / Math.SQRT2;
    return {
      x: inv * lx + -inv * -lz,
      z: -inv * lx + -inv * -lz
    };
  }

  function sendInput(force) {
    const next = inputVector();
    if (!force && next.x === lastInput.x && next.z === lastInput.z) return;
    lastInput = next;
    socket.emit('input', next);
  }

  addEventListener('keydown', (event) => {
    if (event.target === nameInput) return;
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(event.key) || ['w', 'a', 's', 'd', 'f'].includes(key)) {
      event.preventDefault();
    }
    if (key === ' ' && !keys.has(' ')) socket.emit('dash');
    if (key === 'f' && !keys.has('f')) socket.emit('shoot');
    if (key === 'r' && latest?.phase === 'ended' && isHost()) socket.emit('restart');
    keys.add(key);
    sendInput(true);
  });

  addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
    sendInput(true);
  });

  nameInput.addEventListener('change', () => socket.emit('rename', nameInput.value));
  startBtn.addEventListener('click', () => socket.emit('start-match'));
  restartBtn.addEventListener('click', () => socket.emit('restart'));
  document.querySelector('#dash-btn').addEventListener('click', () => socket.emit('dash'));
  shootBtn.addEventListener('click', () => socket.emit('shoot'));

  const dirMap = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  document.querySelectorAll('[data-dir]').forEach((button) => {
    const apply = (pressed) => {
      const [x, z] = dirMap[button.dataset.dir];
      if (pressed) {
        touchDir.x += x;
        touchDir.z += z;
      } else {
        touchDir.x -= x;
        touchDir.z -= z;
      }
      sendInput(true);
    };
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      apply(true);
    });
    button.addEventListener('pointerup', () => apply(false));
    button.addEventListener('pointerleave', () => {
      touchDir.x = 0;
      touchDir.z = 0;
      sendInput(true);
    });
  });

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    lampLight.intensity = 2.4 + Math.sin(performance.now() / 320) * 0.5;
    if (latest) {
      let delta = latest.angle - displayAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      displayAngle += delta * Math.min(1, 12 * dt);
      tableGroup.rotation.y = displayAngle;
    }

    for (const mesh of itemMeshes.values()) {
      mesh.rotation.y += dt * 1.8;
      mesh.position.y = 0.12 + Math.sin(performance.now() / 240) * 0.05;
    }
    for (const mesh of corkMeshes.values()) {
      mesh.rotation.x += dt * 12;
      mesh.position.y = 0.35;
    }

    for (const avatar of avatars.values()) {
      const follow = avatar.dashing ? 28 : 14;
      const prevX = avatar.x;
      const prevZ = avatar.z;
      avatar.x += ((avatar.targetX ?? avatar.x) - avatar.x) * Math.min(1, follow * dt);
      avatar.z += ((avatar.targetZ ?? avatar.z) - avatar.z) * Math.min(1, follow * dt);
      if (avatar.dashing) {
        avatar.x = avatar.targetX ?? avatar.x;
        avatar.z = avatar.targetZ ?? avatar.z;
      }
      avatar.group.position.set(avatar.x, avatar.onCrown ? 0.18 : 0, avatar.z);
      const moved = Math.hypot(avatar.x - prevX, avatar.z - prevZ);
      avatar.walk += moved * 14;
      const swing = Math.sin(avatar.walk) * 0.55;
      avatar.leftArm.rotation.x = swing;
      avatar.rightArm.rotation.x = -swing;
      avatar.leftLeg.rotation.x = -swing;
      avatar.rightLeg.rotation.x = swing;
      const fx = avatar.fx || 0;
      const fz = avatar.fz || 0;
      if (Math.hypot(fx, fz) > 0.08) avatar.group.rotation.y = Math.atan2(fx, fz);
      avatar.group.scale.setScalar(avatar.dashing ? 1.08 : 1);
      avatar.glow.visible = Boolean(avatar.onCrown);
      avatar.smoke.visible = Boolean(avatar.smoking);
      if (avatar.smoking) avatar.smoke.scale.setScalar(1 + Math.sin(performance.now() / 180) * 0.08);
      projectLabel(avatar);
    }

    sendInput(false);
    renderer.render(scene, camera);
  }
  animate();
  setInterval(() => sendInput(true), 100);
})();
