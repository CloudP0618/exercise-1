"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayText = document.getElementById("overlayText");
const startButton = document.getElementById("startButton");
const restartButton = document.getElementById("restartButton");
const statusText = document.getElementById("status");
const scoreText = document.getElementById("score");
const paceText = document.getElementById("pace");
const pauseButton = document.getElementById("pauseButton");
const muteButton = document.getElementById("muteButton");
const W = canvas.width;
const H = canvas.height;
const GROUND_Y = 430;
const GRAVITY = 1050;
const JUMP_SPEED = -475;
const RUN_SPEED = 235;
const MAX_SPEED = 360;
const MIN_SPAWN_DISTANCE = 440;
let dinosaur, obstacles, spawnTimer, groundOffset, runTime;
let distance = 0;
let pace = 1;
let currentSpeed = RUN_SPEED;
let flash = 0;
let muted = false;
let audioContext = null;
let state = "ready";
let frameId = null;
let lastTime = 0;

function prepareAudio() {
  if (muted) return;
  try {
    const AudioClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioClass) return;
    if (!audioContext) audioContext = new AudioClass();
    if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
  } catch (_) { /* Audio is optional. */ }
}

function tone(from, to, duration, type = "triangle", volume = 0.06) {
  if (muted || !audioContext || audioContext.state !== "running") return;
  try {
    const now = audioContext.currentTime;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain); gain.connect(audioContext.destination);
    osc.start(now); osc.stop(now + duration);
  } catch (_) { /* Continue silently if browser blocks audio. */ }
}

function showOverlay(title, message, button) {
  overlayTitle.textContent = title;
  overlayText.textContent = message;
  startButton.textContent = button;
  overlay.classList.remove("hidden");
}

function reset() {
  dinosaur = { x: 170, y: GROUND_Y - 65, width: 60, height: 65, vy: 0, grounded: true };
  obstacles = [];
  spawnTimer = 1.8;
  groundOffset = 0;
  runTime = 0;
  distance = 0;
  pace = 1;
  currentSpeed = RUN_SPEED;
  flash = 0;
  scoreText.textContent = "0";
  paceText.textContent = "1";
}

function startGame() {
  prepareAudio();
  reset();
  state = "playing";
  statusText.textContent = "RUNNING";
  pauseButton.disabled = false;
  pauseButton.textContent = "Ⅱ PAUSE";
  overlay.classList.add("hidden");
  lastTime = performance.now();
  if (frameId === null) frameId = requestAnimationFrame(loop);
}

function togglePause() {
  if (state === "playing") {
    state = "paused";
    statusText.textContent = "PAUSED";
    pauseButton.textContent = "▶ RESUME";
    showOverlay("PAUSED", `Distance: ${Math.floor(distance)} m. Ready to continue?`, "RESUME →");
  } else if (state === "paused") {
    state = "playing";
    statusText.textContent = "RUNNING";
    pauseButton.textContent = "Ⅱ PAUSE";
    overlay.classList.add("hidden");
    lastTime = performance.now();
    if (frameId === null) frameId = requestAnimationFrame(loop);
  }
}

function gameOver() {
  state = "over";
  statusText.textContent = "GAME OVER";
  overlayTitle.textContent = "OOPS!";
  overlayText.textContent = `You hit an obstacle. Final distance: ${Math.floor(distance)} m.`;
  pauseButton.disabled = true;
  tone(220, 45, 0.38, "sawtooth", 0.075);
  startButton.textContent = "PLAY AGAIN →";
  overlay.classList.remove("hidden");
}

function jump() {
  if (state !== "playing" || !dinosaur.grounded) return;
  dinosaur.vy = JUMP_SPEED;
  dinosaur.grounded = false;
  tone(390, 740, 0.11);
}

function spawnObstacle() {
  const roll = Math.random();
  const type = pace >= 3 && roll > 0.77 ? "smallCactus" : roll < 0.58 ? "cactus" : "rock";
  const width = type === "cactus" ? 32 : type === "smallCactus" ? 26 : 48;
  const height = type === "cactus" ? 62 : type === "smallCactus" ? 42 : 30;
  obstacles.push({ x: W + 25, y: GROUND_Y - height, width, height, type });
}

function overlaps(a, b) {
  // Slightly inset hitboxes keep near misses forgiving.
  const inset = 5;
  return a.x + inset < b.x + b.width - inset &&
         a.x + a.width - inset > b.x + inset &&
         a.y + inset < b.y + b.height - inset &&
         a.y + a.height - inset > b.y + inset;
}

function update(dt) {
  runTime += dt;
  distance += currentSpeed * dt / 10;
  scoreText.textContent = String(Math.floor(distance));
  const newPace = Math.min(6, 1 + Math.floor(distance / 120));
  if (newPace !== pace) {
    pace = newPace;
    paceText.textContent = String(pace);
    flash = 1.1;
  }
  currentSpeed = Math.min(MAX_SPEED, RUN_SPEED + (pace - 1) * 25);
  flash = Math.max(0, flash - dt);
  groundOffset = (groundOffset + currentSpeed * dt) % 60;
  if (!dinosaur.grounded) {
    dinosaur.vy += GRAVITY * dt;
    dinosaur.y += dinosaur.vy * dt;
    if (dinosaur.y + dinosaur.height >= GROUND_Y) {
      dinosaur.y = GROUND_Y - dinosaur.height;
      dinosaur.vy = 0;
      dinosaur.grounded = true;
    }
  }
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnObstacle();
    // Spawn intervals scale with speed, maintaining at least 440 px between obstacles.
    spawnTimer = MIN_SPAWN_DISTANCE / currentSpeed + Math.random() * 0.55;
  }
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const obstacle = obstacles[i];
    obstacle.x -= currentSpeed * dt;
    if (overlaps(dinosaur, obstacle)) { gameOver(); return; }
    if (obstacle.x + obstacle.width < 0) obstacles.splice(i, 1);
  }
}

function drawDinosaur() {
  const d = dinosaur;
  ctx.save();
  ctx.translate(d.x, d.y);
  // Original friendly dinosaur silhouette, drawn with simple canvas shapes.
  ctx.fillStyle = "#4baf87";
  ctx.beginPath();
  ctx.moveTo(12, 35); ctx.lineTo(-16, 26); ctx.lineTo(7, 48); ctx.closePath(); ctx.fill();
  ctx.fillRect(7, 22, 37, 32);
  ctx.fillRect(32, 5, 21, 38);
  ctx.beginPath(); ctx.roundRect(27, 0, 32, 25, 7); ctx.fill();
  ctx.fillStyle = "#338c6d";
  ctx.fillRect(35, 25, 18, 5);
  ctx.fillStyle = "#f8ffff";
  ctx.beginPath(); ctx.arc(48, 9, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#193f3a";
  ctx.beginPath(); ctx.arc(49, 9, 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#4baf87";
  ctx.fillRect(12, 43, 11, 13);
  ctx.fillRect(32, 43, 11, 13);
  if (d.grounded) {
    const stride = Math.sin(runTime * 17) * 6;
    ctx.fillRect(12, 51, 10, 13 + stride);
    ctx.fillRect(33, 51, 10, 13 - stride);
  } else {
    ctx.fillRect(12, 51, 10, 9);
    ctx.fillRect(33, 51, 10, 9);
  }
  ctx.restore();
}

function drawObstacle(obstacle) {
  ctx.save();
  ctx.translate(obstacle.x, obstacle.y);
  if (obstacle.type === "cactus" || obstacle.type === "smallCactus") {
    ctx.fillStyle = "#278b6a";
    ctx.beginPath(); ctx.roundRect(10, 0, 14, obstacle.height, 6); ctx.fill();
    ctx.fillRect(0, obstacle.height * 0.35, 12, 9);
    ctx.fillRect(0, obstacle.height * 0.2, 8, 18);
    ctx.fillRect(22, obstacle.height * 0.5, 11, 8);
    ctx.fillRect(26, obstacle.height * 0.33, 7, 18);
    ctx.fillStyle = "#5bd0a1";
    ctx.fillRect(13, 7, 3, obstacle.height - 14);
  } else {
    ctx.fillStyle = "#7b7f8e";
    ctx.beginPath();
    ctx.moveTo(0, obstacle.height); ctx.lineTo(5, 13); ctx.lineTo(18, 2);
    ctx.lineTo(35, 5); ctx.lineTo(48, obstacle.height); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#aeb2bd";
    ctx.beginPath(); ctx.moveTo(10, 15); ctx.lineTo(19, 5); ctx.lineTo(27, 8); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function draw() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#c6e8ef"); sky.addColorStop(1, "#f5e8cb");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffffff88";
  for (const cloud of [{ x: 200, y: 115 }, { x: 600, y: 75 }, { x: 850, y: 155 }]) {
    const x = ((cloud.x - groundOffset * 0.2 + W) % W);
    ctx.beginPath(); ctx.ellipse(x, cloud.y, 52, 17, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#d8b98b";
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = "#8b8066";
  ctx.fillRect(0, GROUND_Y, W, 5);
  ctx.fillStyle = "#b89d76";
  for (let x = -60 + groundOffset; x < W; x += 60) {
    ctx.fillRect(x, GROUND_Y + 28, 28, 4);
    ctx.fillRect(x + 26, GROUND_Y + 70, 18, 3);
  }
  for (const obstacle of obstacles) drawObstacle(obstacle);
  drawDinosaur();
  if (flash > 0) {
    ctx.globalAlpha = Math.min(1, flash);
    ctx.fillStyle = "#2b7761";
    ctx.font = "bold 26px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(`PACE ${pace}`, W / 2, 65);
    ctx.globalAlpha = 1;
  }
}

function loop(now) {
  frameId = null;
  const dt = Math.min((now - lastTime) / 1000, 0.04);
  lastTime = now;
  if (state === "playing") update(dt);
  draw();
  if (state === "playing") frameId = requestAnimationFrame(loop);
}

window.addEventListener("keydown", event => {
  if ((state === "playing" || state === "paused") &&
      [" ", "arrowup", "arrowdown", "arrowleft", "arrowright", "p"].includes(event.key.toLowerCase())) event.preventDefault();
  if (event.key.toLowerCase() === "p" && !event.repeat) { togglePause(); return; }
  if ((event.code === "Space" || event.key === "ArrowUp") && !event.repeat) jump();
});
startButton.addEventListener("click", () => {
  if (state === "paused") togglePause();
  else startGame();
});
pauseButton.addEventListener("click", togglePause);
muteButton.addEventListener("click", () => {
  muted = !muted;
  muteButton.textContent = muted ? "♪ MUTED" : "♪ SOUND ON";
  muteButton.setAttribute("aria-pressed", String(muted));
  if (!muted) prepareAudio();
});
window.addEventListener("blur", () => { if (state === "playing") togglePause(); });
restartButton.addEventListener("click", () => {
  if (state === "paused") togglePause();
  else startGame();
});
pauseButton.addEventListener("click", togglePause);
muteButton.addEventListener("click", () => {
  muted = !muted;
  muteButton.textContent = muted ? "♪ MUTED" : "♪ SOUND ON";
  muteButton.setAttribute("aria-pressed", String(muted));
  if (!muted) prepareAudio();
});
window.addEventListener("blur", () => { if (state === "playing") togglePause(); });
reset();
draw();
