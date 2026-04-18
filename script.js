const FRUITS = [
  { name: 'Bluberi', emoji: '🫐', size: 38, color: '#6b6dff', points: 10 },
  { name: 'Lemon Nipis', emoji: '🍋', size: 46, color: '#f4de4f', points: 20 },
  { name: 'Rambutan', emoji: '🔴', size: 54, color: '#ff4f7e', points: 40 },
  { name: 'Jeruk', emoji: '🍊', size: 62, color: '#ff9b47', points: 80 },
  { name: 'Apel', emoji: '🍎', size: 72, color: '#ff5f61', points: 160 }
];

const STORAGE_KEYS = {
  name: 'buahGabut.playerName',
  best: 'buahGabut.bestScore'
};

const board = document.getElementById('board');
const dropper = document.getElementById('dropper');
const scoreValue = document.getElementById('scoreValue');
const bestValue = document.getElementById('bestValue');
const nextFruit = document.getElementById('nextFruit');
const poolValue = document.getElementById('poolValue');
const aimSlider = document.getElementById('aimSlider');
const dropBtn = document.getElementById('dropBtn');
const restartBtn = document.getElementById('restartBtn');
const saveNameBtn = document.getElementById('saveNameBtn');
const playerNameInput = document.getElementById('playerName');
const fruitGuide = document.getElementById('fruitGuide');
const dangerLine = document.getElementById('dangerLine');
const dangerTimer = document.getElementById('dangerTimer');
const gameOverModal = document.getElementById('gameOverModal');
const finalScoreText = document.getElementById('finalScoreText');
const submitScoreBtn = document.getElementById('submitScoreBtn');
const playAgainBtn = document.getElementById('playAgainBtn');
const saveStatus = document.getElementById('saveStatus');

let fruits = [];
let currentId = 0;
let score = 0;
let best = Number(localStorage.getItem(STORAGE_KEYS.best) || 0);
let currentType = 0;
let gameOver = false;
let animationId = null;
let lastTime = 0;
let dangerTime = 0;
let saveLock = false;
let fallingFruitId = null;

const DANGER_LIMIT = 1.15;
const BASE_POOL = 3;

// semakin besar, semakin jauh buah harus turun dulu sebelum dianggap masuk area main
const SAFE_ACTIVATION_MARGIN = 110;

// spawn buah dimulai lebih tinggi supaya tidak numpuk kelihatan di atas lane
const SPAWN_Y = -30;

function getUnlockedCount() {
  const count = BASE_POOL + Math.floor(score / 220);
  return Math.max(BASE_POOL, Math.min(FRUITS.length, count));
}

function randomType() {
  return Math.floor(Math.random() * getUnlockedCount());
}

function saveName() {
  const name = playerNameInput.value.trim() || 'Pemain Gabut';
  localStorage.setItem(STORAGE_KEYS.name, name);
  playerNameInput.value = name;
}

function loadName() {
  playerNameInput.value = localStorage.getItem(STORAGE_KEYS.name) || 'Pemain Gabut';
}

function updateHud() {
  scoreValue.textContent = score;
  bestValue.textContent = best;
  nextFruit.textContent = FRUITS[currentType].emoji;
  dropper.textContent = FRUITS[currentType].emoji;
  poolValue.textContent = getUnlockedCount();
  renderGuide();
}

function renderGuide() {
  const unlocked = getUnlockedCount();
  fruitGuide.innerHTML = '';

  FRUITS.forEach((fruit, index) => {
    const item = document.createElement('div');
    const isLocked = index >= unlocked;
    item.className = `guide-item ${isLocked ? 'locked' : ''}`;
    item.innerHTML = `
      <div class="emoji">${fruit.emoji}</div>
      <div>${index + 1}. ${fruit.name}</div>
      <div class="name">${isLocked ? 'Terkunci' : '+' + fruit.points}</div>
    `;
    fruitGuide.appendChild(item);
  });
}

function getBoardRect() {
  return board.getBoundingClientRect();
}

function getDangerY() {
  return dangerLine.offsetTop;
}

function getActivationY() {
  return getDangerY() + SAFE_ACTIVATION_MARGIN;
}

function getCurrentRadius() {
  return FRUITS[currentType].size / 2;
}

function getAimBounds() {
  const rect = getBoardRect();
  const radius = getCurrentRadius();
  return {
    min: radius,
    max: Math.max(radius, rect.width - radius)
  };
}

function syncAimBounds() {
  const { min, max } = getAimBounds();
  aimSlider.min = String(Math.round(min));
  aimSlider.max = String(Math.round(max));

  let value = Number(aimSlider.value || min);
  value = Math.max(min, Math.min(max, value));
  aimSlider.value = String(Math.round(value));
  setAimByValue(value);
}

function setAimByValue(value) {
  const { min, max } = getAimBounds();
  const x = Math.max(min, Math.min(max, Number(value)));
  dropper.style.left = `${x}px`;
}

function setAimFromPointer(clientX) {
  const rect = getBoardRect();
  const { min, max } = getAimBounds();
  const x = Math.max(min, Math.min(max, clientX - rect.left));
  aimSlider.value = String(Math.round(x));
  setAimByValue(x);
}

function createFruit(type, x, y = SPAWN_Y) {
  const fruit = {
    id: currentId++,
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    merged: false,
    activated: false,
    el: document.createElement('div')
  };

  fruit.el.className = 'fruit';
  fruit.el.innerHTML = `<span>${FRUITS[type].emoji}</span>`;
  board.appendChild(fruit.el);
  fruits.push(fruit);
  drawFruit(fruit);
  return fruit;
}

function drawFruit(fruit) {
  const meta = FRUITS[fruit.type];
  fruit.el.style.width = `${meta.size}px`;
  fruit.el.style.height = `${meta.size}px`;
  fruit.el.style.left = `${fruit.x}px`;
  fruit.el.style.top = `${fruit.y}px`;
  fruit.el.style.background = `radial-gradient(circle at 30% 25%, rgba(255,255,255,.55), ${meta.color})`;
  fruit.el.style.fontSize = `${Math.round(meta.size * 0.52)}px`;

  // ghost fruit sedikit transparan
  fruit.el.style.opacity = fruit.activated ? '1' : '0.82';
}

function spawnScorePopup(x, y, points) {
  const pop = document.createElement('div');
  pop.className = 'merge-pop';
  pop.textContent = `+${points}`;
  pop.style.left = `${x}px`;
  pop.style.top = `${y}px`;
  board.appendChild(pop);
  setTimeout(() => pop.remove(), 520);
}

function updateDangerUI() {
  if (!dangerTimer) return;

  const remain = Math.max(0, DANGER_LIMIT - dangerTime);

  if (dangerTime > 0) {
    dangerTimer.classList.remove('hidden');
    dangerTimer.textContent = remain.toFixed(1);
  } else {
    dangerTimer.classList.add('hidden');
  }
}

function maybeActivateFruit(fruit) {
  const radius = FRUITS[fruit.type].size / 2;
  if (fruit.y + radius >= getActivationY()) {
    fruit.activated = true;
  }
}

function isGhostFruit(fruit) {
  return !fruit.activated;
}

function getFallingFruit() {
  if (fallingFruitId === null) return null;
  return fruits.find(f => f.id === fallingFruitId) || null;
}

function canReleaseNextFruit() {
  return getFallingFruit() === null;
}

function dropCurrentFruit() {
  if (gameOver || saveLock) return;
  if (!canReleaseNextFruit()) return;

  const { min, max } = getAimBounds();
  const x = Math.max(min, Math.min(max, Number(aimSlider.value)));
  const fruit = createFruit(currentType, x, SPAWN_Y);

  fallingFruitId = fruit.id;

  currentType = randomType();
  updateHud();
  syncAimBounds();
}

function circleCollide(a, b) {
  const ra = FRUITS[a.type].size / 2;
  const rb = FRUITS[b.type].size / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = ra + rb;
  return { collides: dist < minDist, dx, dy, dist, minDist };
}

function mergeFruits(a, b) {
  if (a.merged || b.merged) return;
  if (a.type !== b.type || a.type >= FRUITS.length - 1) return;

  a.merged = true;
  b.merged = true;

  if (fallingFruitId === a.id || fallingFruitId === b.id) {
    fallingFruitId = null;
  }

  const newX = (a.x + b.x) / 2;
  const newY = (a.y + b.y) / 2;
  const nextType = a.type + 1;

  a.el.remove();
  b.el.remove();
  fruits = fruits.filter(f => f.id !== a.id && f.id !== b.id);

  const mergedFruit = createFruit(nextType, newX, newY);
  maybeActivateFruit(mergedFruit);

  const prevUnlocked = getUnlockedCount();

  score += FRUITS[nextType].points;
  if (score > best) {
    best = score;
    localStorage.setItem(STORAGE_KEYS.best, String(best));
  }

  spawnScorePopup(newX, newY, FRUITS[nextType].points);

  updateHud();

  const newUnlocked = getUnlockedCount();
  if (newUnlocked > prevUnlocked) {
    currentType = randomType();
    updateHud();
    syncAimBounds();
  }
}

function updatePhysics(dt) {
  if (gameOver) return;

  const rect = getBoardRect();
  const width = rect.width;
  const height = rect.height;
  const gravity = 0.34;
  const damping = 0.985;
  const bounce = 0.18;

  fruits.forEach(fruit => {
    const radius = FRUITS[fruit.type].size / 2;

    fruit.vy += gravity;
    fruit.x += fruit.vx;
    fruit.y += fruit.vy;

    if (isGhostFruit(fruit)) {
      fruit.vx = 0;
    } else {
      fruit.vx *= damping;
    }

    if (fruit.x - radius < 0) {
      fruit.x = radius;
      fruit.vx = isGhostFruit(fruit) ? 0 : fruit.vx * -bounce;
    }

    if (fruit.x + radius > width) {
      fruit.x = width - radius;
      fruit.vx = isGhostFruit(fruit) ? 0 : fruit.vx * -bounce;
    }

    if (fruit.y + radius > height) {
      fruit.y = height - radius;
      fruit.vy *= -bounce;
      fruit.activated = true;

      if (Math.abs(fruit.vy) < 0.85) {
        fruit.vy = 0;
      }
    }

    maybeActivateFruit(fruit);

    // falling fruit dianggap selesai fase atas setelah masuk area main
    if (fruit.id === fallingFruitId && fruit.activated) {
      fallingFruitId = null;
    }
  });

  for (let i = 0; i < fruits.length; i++) {
    for (let j = i + 1; j < fruits.length; j++) {
      const a = fruits[i];
      const b = fruits[j];

      // selama salah satu masih ghost, tidak boleh collision/merge
      if (isGhostFruit(a) || isGhostFruit(b)) continue;

      const c = circleCollide(a, b);
      if (!c.collides) continue;

      if (a.type === b.type && Math.abs(a.vy - b.vy) < 2.2) {
        mergeFruits(a, b);
        return;
      }

      const nx = c.dist === 0 ? 1 : c.dx / c.dist;
      const ny = c.dist === 0 ? 0 : c.dy / c.dist;
      const overlap = c.minDist - c.dist;

      a.x -= nx * overlap / 2;
      a.y -= ny * overlap / 2;
      b.x += nx * overlap / 2;
      b.y += ny * overlap / 2;

      const tempVx = a.vx;
      const tempVy = a.vy;

      a.vx = b.vx * 0.92;
      a.vy = b.vy * 0.92;
      b.vx = tempVx * 0.92;
      b.vy = tempVy * 0.92;
    }
  }

  fruits.forEach(drawFruit);

  const dangerY = getDangerY();
  const touchingDanger = fruits.some(fruit => {
    const radius = FRUITS[fruit.type].size / 2;
    const isStable = Math.abs(fruit.vx) < 0.6 && Math.abs(fruit.vy) < 1.2;
    return fruit.activated && isStable && fruit.y - radius <= dangerY;
  });

  if (touchingDanger) {
    dangerTime += dt;
  } else {
    dangerTime = 0;
  }

  updateDangerUI();

  if (dangerTime >= DANGER_LIMIT) {
    endGame();
  }
}

function tick(timestamp = 0) {
  const dt = Math.min((timestamp - lastTime) / 1000 || 0, 0.05);
  lastTime = timestamp;

  updatePhysics(dt);
  animationId = requestAnimationFrame(tick);
}

function resetGame() {
  fruits.forEach(f => f.el.remove());
  fruits = [];
  score = 0;
  gameOver = false;
  dangerTime = 0;
  saveLock = false;
  fallingFruitId = null;
  lastTime = 0;

  submitScoreBtn.disabled = false;
  submitScoreBtn.textContent = 'Simpan Skor';
  saveStatus.textContent = 'Skor online akan dikirim jika Firebase aktif.';
  gameOverModal.classList.add('hidden');

  currentType = randomType();
  updateHud();
  updateDangerUI();
  syncAimBounds();
}

async function saveScoreOnline(name, score, phone = '') {
  try {
    if (!window.firebaseDb || !window.firebaseFns) return false;

    const { collection, addDoc, serverTimestamp } = window.firebaseFns;

    await addDoc(
      collection(window.firebaseDb, window.FIREBASE_COLLECTION || 'buahGabutScores'),
      {
        name,
        score,
        phone,
        createdAt: serverTimestamp()
      }
    );

    return true;
  } catch (err) {
    console.error('Gagal simpan score online:', err);
    return false;
  }
}

function endGame() {
  if (gameOver) return;

  gameOver = true;
  finalScoreText.textContent = `Skor kamu: ${score}`;
  saveStatus.textContent = 'Tekan Simpan Skor untuk masuk ke leaderboard online.';
  gameOverModal.classList.remove('hidden');
}

async function handleSubmitScore() {
  if (saveLock) return;
  saveLock = true;

  submitScoreBtn.disabled = true;
  submitScoreBtn.textContent = 'Menyimpan...';
  saveStatus.textContent = 'Sedang mengirim skor online...';

  saveName();

  const name = localStorage.getItem(STORAGE_KEYS.name) || 'Pemain Gabut';
  let onlineSaved = false;

  if (score > 0) {
    onlineSaved = await saveScoreOnline(name, score, '');
  }

  saveStatus.textContent = onlineSaved
    ? 'Skor online berhasil disimpan.'
    : 'Skor online gagal disimpan atau Firebase belum aktif.';

  gameOverModal.classList.add('hidden');

  setTimeout(() => {
    window.location.href = 'scores.html';
  }, 280);
}

saveNameBtn?.addEventListener('click', saveName);
playerNameInput?.addEventListener('change', saveName);

dropBtn?.addEventListener('click', dropCurrentFruit);
restartBtn?.addEventListener('click', resetGame);
playAgainBtn?.addEventListener('click', resetGame);
submitScoreBtn?.addEventListener('click', handleSubmitScore);

aimSlider?.addEventListener('input', e => {
  setAimByValue(e.target.value);
});

board?.addEventListener('pointerdown', e => {
  setAimFromPointer(e.clientX);
});

board?.addEventListener('pointermove', e => {
  if (e.buttons !== 1) return;
  setAimFromPointer(e.clientX);
});

board?.addEventListener('click', e => {
  if (gameOver) return;
  setAimFromPointer(e.clientX);
  dropCurrentFruit();
});

window.addEventListener('resize', syncAimBounds);

loadName();
currentType = randomType();
updateHud();
updateDangerUI();
syncAimBounds();

if (animationId) cancelAnimationFrame(animationId);
tick();