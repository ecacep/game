const scoreList = document.getElementById('scoreList');
const scoreInfo = document.getElementById('scoreInfo');

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getRankBadge(index) {
  if (index === 0) return { className: 'rank-badge rank-1', label: '🥇' };
  if (index === 1) return { className: 'rank-badge rank-2', label: '🥈' };
  if (index === 2) return { className: 'rank-badge rank-3', label: '🥉' };
  return { className: 'rank-badge', label: `#${index + 1}` };
}

function renderScores(items, title = 'Leaderboard Online') {
  if (!items.length) {
    scoreList.innerHTML = `<div class="glass empty-state">${escapeHtml(title)} masih kosong atau Firebase belum aktif.</div>`;
    return;
  }

  scoreList.innerHTML = `
    <div class="glass player-card">
      <strong>${escapeHtml(title)}</strong>
      <span class="muted small">Daftar skor online tertinggi Buah Gabut</span>
    </div>
    ${items.map((item, index) => {
      const rank = getRankBadge(index);
      return `
        <div class="score-item">
          <div class="${rank.className}">${rank.label}</div>
          <div class="score-main">
            <div class="score-name">${escapeHtml(item.name || 'Pemain')}</div>
            <div class="score-date">${escapeHtml(item.date || '-')}</div>
          </div>
          <div class="score-value">${Number(item.score || 0)}</div>
        </div>
      `;
    }).join('')}
  `;
}

async function loadOnlineScores() {
  try {
    if (!window.firebaseDb || !window.firebaseFns) return [];

    const { collection, query, orderBy, limit, getDocs } = window.firebaseFns;

    const q = query(
      collection(window.firebaseDb, window.FIREBASE_COLLECTION || 'buahGabutScores'),
      orderBy('score', 'desc'),
      limit(50)
    );

    const snap = await getDocs(q);

    return snap.docs.map(doc => {
      const data = doc.data();
      return {
        name: data.name || 'Pemain',
        score: Number(data.score || 0),
        date: data.createdAt?.toDate ? data.createdAt.toDate().toLocaleString('id-ID') : '-'
      };
    });
  } catch (err) {
    console.error('Gagal load online scores:', err);
    return [];
  }
}

async function initScores() {
  scoreInfo.textContent = 'Mengambil leaderboard online...';
  const onlineScores = await loadOnlineScores();

  if (onlineScores.length > 0) {
    scoreInfo.textContent = 'Menampilkan leaderboard online.';
    renderScores(onlineScores, 'Leaderboard Online');
  } else {
    scoreInfo.textContent = 'Leaderboard online kosong atau Firebase belum aktif.';
    renderScores([], 'Leaderboard Online');
  }
}

initScores();