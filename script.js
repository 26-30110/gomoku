// App State
const state = {
  board: Array(20).fill(null).map(() => Array(20).fill(0)), // 0: empty, 1: Player 1 (1), 2: Player 2 (0)
  currentPlayer: 1, // 1: Player 1, 2: Player 2
  gameActive: false,
  winner: 0, // 0: none/draw, 1: Player 1, 2: Player 2
  winningLine: [], // array of {r, c}
  hoverCell: null, // {r, c}
  stonesToAnimate: [], // active spawn animations [{r, c, scale, targetScale, color}]
  particles: [], // win confetti particles
};

// Canvas Setup
const canvas = document.getElementById('board-canvas');
const ctx = canvas.getContext('2d');
const boardContainer = document.getElementById('board-container');

const GRID_SIZE = 20;
let cellSpacing = 0;
let margin = 0;

// Web Audio API Synth for Cyber/Glitch Sound Effects
let audioCtx = null;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

// 8-bit digital click/glitch sound
function playStoneSound() {
  try {
    initAudio();
    if (!audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, audioCtx.currentTime);
    osc.frequency.linearRampToValueAtTime(100, audioCtx.currentTime + 0.05);
    
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.06);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 0.06);
  } catch (e) {
    console.warn(e);
  }
}

function playWinSound() {
  try {
    initAudio();
    if (!audioCtx) return;
    
    // Retro arpeggio win sound
    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
    notes.forEach((freq, index) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime + index * 0.08);
      
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime + index * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + index * 0.08 + 0.2);
      
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      
      osc.start(audioCtx.currentTime + index * 0.08);
      osc.stop(audioCtx.currentTime + index * 0.08 + 0.2);
    });
  } catch (e) {
    console.warn(e);
  }
}

function playLoseSound() {
  try {
    initAudio();
    if (!audioCtx) return;
    
    // Play sound when someone gives up
    const notes = [220, 180, 150];
    notes.forEach((freq, index) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime + index * 0.1);
      
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime + index * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + index * 0.1 + 0.3);
      
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      
      osc.start(audioCtx.currentTime + index * 0.1);
      osc.stop(audioCtx.currentTime + index * 0.1 + 0.3);
    });
  } catch (e) {
    console.warn(e);
  }
}

// Particle Effect System (Glitch style square particles)
function createWinConfetti() {
  state.particles = [];
  const colors = ['#00ff66', '#ff0055', '#00e5ff', '#ffff00', '#ffffff'];
  for (let i = 0; i < 80; i++) {
    state.particles.push({
      x: canvas.width / 2 + (Math.random() - 0.5) * 150,
      y: canvas.height / 2 + (Math.random() - 0.5) * 150,
      vx: (Math.random() - 0.5) * 10,
      vy: (Math.random() - 1.6) * 12,
      size: Math.random() * 6 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
      gravity: 0.3,
      friction: 0.97,
      rotation: Math.random() * 360,
      rotSpeed: (Math.random() - 0.5) * 15
    });
  }
}

function updateParticles() {
  state.particles.forEach((p, index) => {
    p.vy += p.gravity;
    p.vx *= p.friction;
    p.x += p.vx;
    p.y += p.vy;
    p.alpha -= 0.02;
    p.rotation += p.rotSpeed;
    
    if (p.alpha <= 0 || p.y > canvas.height) {
      state.particles.splice(index, 1);
    }
  });
}

function drawParticles() {
  state.particles.forEach(p => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation * Math.PI / 180);
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 6;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    ctx.restore();
  });
}

// UI Transition Screens
function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(screen => {
    screen.classList.remove('active');
  });
  const activeScreen = document.getElementById(screenId);
  activeScreen.classList.add('active');

  if (screenId === 'game-screen') {
    resizeCanvas();
    startNewGame();
  }
}

// Resize & DPI correction for crisp canvas drawing
function resizeCanvas() {
  const container = canvas.parentElement;
  const size = Math.min(container.clientWidth, container.clientHeight);
  
  const dpr = window.devicePixelRatio || 1;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  canvas.style.width = size + 'px';
  canvas.style.height = size + 'px';
  
  ctx.scale(dpr, dpr);
  
  // Recalculate cell sizes for 20x20 grid
  cellSpacing = size / GRID_SIZE;
  margin = cellSpacing / 2;
  
  drawBoard();
}

window.addEventListener('resize', () => {
  if (document.getElementById('game-screen').classList.contains('active')) {
    resizeCanvas();
  }
});

// Board Coordinates to Canvas Pixels
function getCanvasCoords(r, c) {
  const x = margin + c * cellSpacing;
  const y = margin + r * cellSpacing;
  return { x, y };
}

// Canvas Pixels to Board Coordinates
function getBoardCoords(x, y) {
  const c = Math.round((x - margin) / cellSpacing);
  const r = Math.round((y - margin) / cellSpacing);
  
  return { r, c };
}

// Draw digital board elements
function drawBoard() {
  const size = canvas.width / (window.devicePixelRatio || 1);
  ctx.clearRect(0, 0, size, size);
  
  // 1. Grid Lines (Cyber style matrix green lines)
  ctx.strokeStyle = 'rgba(0, 255, 102, 0.18)';
  ctx.lineWidth = 1.0;
  for (let i = 0; i < GRID_SIZE; i++) {
    // Horizontal
    ctx.beginPath();
    ctx.moveTo(margin, margin + i * cellSpacing);
    ctx.lineTo(size - margin, margin + i * cellSpacing);
    ctx.stroke();
    
    // Vertical
    ctx.beginPath();
    ctx.moveTo(margin + i * cellSpacing, margin);
    ctx.lineTo(margin + i * cellSpacing, size - margin);
    ctx.stroke();
  }
  
  // 2. Glitchy Square Star Points
  const starPoints = [
    { r: 4, c: 4 }, { r: 4, c: 15 },
    { r: 15, c: 4 }, { r: 15, c: 15 },
    { r: 9, c: 9 }, { r: 9, c: 10 },
    { r: 10, c: 9 }, { r: 10, c: 10 }
  ];
  
  ctx.fillStyle = '#ff0055';
  starPoints.forEach(pt => {
    const { x, y } = getCanvasCoords(pt.r, pt.c);
    ctx.save();
    ctx.shadowColor = '#ff0055';
    ctx.shadowBlur = 8;
    ctx.fillRect(x - 3, y - 3, 6, 6);
    ctx.restore();
  });
}

// 3D/Neon Binary Stone rendering function (Black -> '1', White -> '0')
function drawStone(x, y, player, scale = 1) {
  const radius = (cellSpacing / 2) * 0.9 * scale;
  if (radius <= 0) return;
  
  ctx.save();
  
  // Background disk (Dark/Matrix capsule style)
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  if (player === 1) {
    ctx.fillStyle = '#060810';
    ctx.strokeStyle = '#00ff66';
  } else {
    ctx.fillStyle = '#0a0508';
    ctx.strokeStyle = '#ff0055';
  }
  ctx.shadowColor = player === 1 ? 'rgba(0, 255, 102, 0.4)' : 'rgba(255, 0, 85, 0.4)';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 1.5;
  ctx.fill();
  ctx.stroke();
  
  // Render Binary Text inside the disk
  ctx.shadowBlur = 10;
  ctx.shadowColor = player === 1 ? '#00ff66' : '#ff0055';
  ctx.fillStyle = player === 1 ? '#00ff66' : '#ff0055';
  ctx.font = `bold ${radius * 1.4}px Outfit, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(player === 1 ? '1' : '0', x, y);
  
  ctx.restore();
}

// Render loop for animations (confetti, placing stones)
function renderLoop() {
  drawBoard();
  
  // 1. Draw static stones
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const cell = state.board[r][c];
      const isAnimating = state.stonesToAnimate.some(s => s.r === r && s.c === c);
      if (cell !== 0 && !isAnimating) {
        const { x, y } = getCanvasCoords(r, c);
        drawStone(x, y, cell);
      }
    }
  }
  
  // 2. Draw hover guide (Dynamic based on current player turn)
  if (state.gameActive && state.hoverCell) {
    const { r, c } = state.hoverCell;
    if (state.board[r][c] === 0) {
      const { x, y } = getCanvasCoords(r, c);
      ctx.save();
      ctx.globalAlpha = 0.45;
      drawStone(x, y, state.currentPlayer); // Dynamic guide '1' or '0'
      ctx.restore();
    }
  }
  
  // 3. Draw placing animations
  state.stonesToAnimate.forEach((s, idx) => {
    s.scale += (s.targetScale - s.scale) * 0.25;
    const { x, y } = getCanvasCoords(s.r, s.c);
    drawStone(x, y, s.color, s.scale);
    
    if (Math.abs(s.targetScale - s.scale) < 0.01) {
      state.stonesToAnimate.splice(idx, 1);
    }
  });
  
  // 4. Draw win line highlights (Neon cyber line)
  if (state.winningLine.length > 0) {
    ctx.save();
    ctx.strokeStyle = '#ffff00';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#ffff00';
    ctx.shadowBlur = 15;
    
    ctx.beginPath();
    const firstCoord = getCanvasCoords(state.winningLine[0].r, state.winningLine[0].c);
    ctx.moveTo(firstCoord.x, firstCoord.y);
    
    for (let i = 1; i < state.winningLine.length; i++) {
      const coord = getCanvasCoords(state.winningLine[i].r, state.winningLine[i].c);
      ctx.lineTo(coord.x, coord.y);
    }
    ctx.stroke();
    ctx.restore();
  }
  
  // 5. Particles
  if (state.particles.length > 0) {
    updateParticles();
    drawParticles();
  }
  
  requestAnimationFrame(renderLoop);
}

// Add stone with drop-scale animation & sound & haptic feel
function placeStone(r, c, player) {
  state.board[r][c] = player;
  playStoneSound();
  
  // Trigger board shake
  boardContainer.classList.remove('shake');
  void boardContainer.offsetWidth; // Trigger reflow
  boardContainer.classList.add('shake');
  setTimeout(() => boardContainer.classList.remove('shake'), 300);
  
  // Push to animate list
  state.stonesToAnimate.push({
    r, c,
    scale: 0.1,
    targetScale: 1,
    color: player
  });
  
  // Check Win Condition
  if (checkWin(r, c, player)) {
    endGame(player);
    return;
  }
  
  // Check Draw
  if (checkDraw()) {
    endGame(0);
    return;
  }
  
  // Switch Turn (P1 <-> P2)
  state.currentPlayer = player === 1 ? 2 : 1;
  updateUI();
}

// Game Status HUD update
function updateUI() {
  const cardUser = document.getElementById('player-card-user');
  const cardAi = document.getElementById('player-card-ai');
  
  if (state.currentPlayer === 1) {
    cardUser.classList.add('active');
    cardAi.classList.remove('active');
  } else {
    cardUser.classList.remove('active');
    cardAi.classList.add('active');
  }
}

// 5-in-a-row Win Checker
function checkWin(r, c, player) {
  const directions = [
    { dr: 0, dc: 1 },  // Horizontal
    { dr: 1, dc: 0 },  // Vertical
    { dr: 1, dc: 1 },  // Diagonal down-right
    { dr: 1, dc: -1 }  // Diagonal down-left
  ];
  
  for (const { dr, dc } of directions) {
    const matches = [{ r, c }];
    
    // Positive direction
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE && state.board[nr][nc] === player) {
      matches.push({ r: nr, c: nc });
      nr += dr;
      nc += dc;
    }
    
    // Negative direction
    nr = r - dr;
    nc = c - dc;
    while (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE && state.board[nr][nc] === player) {
      matches.push({ r: nr, c: nc });
      nr -= dr;
      nc -= dc;
    }
    
    if (matches.length >= 5) {
      state.winningLine = matches;
      return true;
    }
  }
  return false;
}

function checkDraw() {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (state.board[r][c] === 0) return false;
    }
  }
  return true;
}

// End Game Handling (Player 1 vs Player 2)
function endGame(winner) {
  state.gameActive = false;
  state.winner = winner;
  
  setTimeout(() => {
    const iconContainer = document.getElementById('result-icon-container');
    const icon = document.getElementById('result-icon');
    const title = document.getElementById('result-title');
    const msg = document.getElementById('result-message');
    
    iconContainer.className = 'result-icon';
    icon.className = 'fa-solid';
    
    if (winner === 1) {
      // Player 1 Won (1)
      iconContainer.classList.add('win');
      icon.classList.add('fa-terminal');
      title.textContent = 'P1 승리!';
      title.style.color = '#00ff66';
      msg.textContent = '플레이어 1(1)이 승리하였습니다. 코어 복구 완료!';
      playWinSound();
      createWinConfetti();
    } else if (winner === 2) {
      // Player 2 Won (0)
      iconContainer.classList.add('win');
      icon.classList.add('fa-terminal');
      title.textContent = 'P2 승리!';
      title.style.color = '#ff0055';
      msg.textContent = '플레이어 2(0)가 승리하였습니다. 코어 복구 완료!';
      playWinSound();
      createWinConfetti();
    } else {
      // Draw
      iconContainer.classList.add('draw');
      icon.classList.add('fa-network-wired');
      title.textContent = '버퍼 대기';
      title.style.color = '#00e5ff';
      msg.textContent = '메모리가 꽉 찼습니다. 바이너리 충돌 상태입니다.';
    }
    
    showScreen('result-screen');
  }, 1800);
}

// Start New Game setup
function startNewGame() {
  state.board = Array(20).fill(null).map(() => Array(20).fill(0));
  state.currentPlayer = 1;
  state.winner = 0;
  state.winningLine = [];
  state.stonesToAnimate = [];
  state.particles = [];
  state.gameActive = true;
  
  updateUI();
  resizeCanvas();
}

// Event Listeners for Game Interaction
canvas.addEventListener('mousemove', (e) => {
  if (!state.gameActive) return;
  
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  
  const actualX = x * (canvas.width / rect.width / window.devicePixelRatio);
  const actualY = y * (canvas.height / rect.height / window.devicePixelRatio);
  
  const { r, c } = getBoardCoords(actualX, actualY);
  
  if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
    state.hoverCell = { r, c };
  } else {
    state.hoverCell = null;
  }
});

canvas.addEventListener('mouseleave', () => {
  state.hoverCell = null;
});

canvas.addEventListener('click', (e) => {
  if (!state.gameActive) return;
  
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  
  const actualX = x * (canvas.width / rect.width / window.devicePixelRatio);
  const actualY = y * (canvas.height / rect.height / window.devicePixelRatio);
  
  const { r, c } = getBoardCoords(actualX, actualY);
  
  if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
    if (state.board[r][c] === 0) {
      const placedPlayer = state.currentPlayer;
      state.hoverCell = null;
      placeStone(r, c, placedPlayer);
    }
  }
});

// Button Controls
document.getElementById('btn-start').addEventListener('click', () => {
  showScreen('game-screen');
});

document.getElementById('btn-giveup').addEventListener('click', () => {
  const opponent = state.currentPlayer === 1 ? 2 : 1;
  if (confirm(`플레이어 ${state.currentPlayer}가 기권하시겠습니까? 상대 플레이어 ${opponent}의 승리로 처리됩니다.`)) {
    playLoseSound();
    endGame(opponent);
  }
});

document.getElementById('btn-restart').addEventListener('click', () => {
  showScreen('game-screen');
});

// Kick off Render Loop
requestAnimationFrame(renderLoop);
