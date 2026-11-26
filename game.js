/**
 * Flappy Bird Game Engine - 논병아리 에디션
 * HTML5 Canvas + Web Audio API
 */

(function () {
  'use strict';

  // --- 캔버스 설정 ---
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const V_WIDTH = 360;
  const V_HEIGHT = 600;
  canvas.width = V_WIDTH;
  canvas.height = V_HEIGHT;

  // --- 상태 상수 ---
  const STATE = {
    READY: 0,
    PLAYING: 1,
    GAMEOVER: 2
  };

  // --- 난이도 프리셋 ---
  const DIFFICULTIES = {
    easy: { name: '쉬움', gap: 142, speed: 2.0, gravity: 0.22, jump: -6.0 },
    normal: { name: '보통', gap: 120, speed: 2.5, gravity: 0.27, jump: -6.6 },
    hard: { name: '어려움', gap: 104, speed: 3.0, gravity: 0.31, jump: -7.0 }
  };

  // --- 캐릭터 스킨 정의 ---
  const SKINS = {
    grebe: {
      name: '논병아리',
      bodyColor: '#3a332d',
      bellyColor: '#5c4d43',
      neckColor: '#963d27', // 적갈색 뺨/목깃
      eyeColor: '#f1f1d0',
      pupilColor: '#1a1a1a',
      beakColor: '#1e1c18',
      beakTip: '#ded8c4',
      wingColor: '#2b2622'
    },
    classic: {
      name: '노랑새',
      bodyColor: '#f8d030',
      bellyColor: '#fdf6af',
      neckColor: '#f8d030',
      eyeColor: '#ffffff',
      pupilColor: '#000000',
      beakColor: '#f05323',
      beakTip: '#f89a38',
      wingColor: '#ffffff'
    },
    blue: {
      name: '파랑새',
      bodyColor: '#40a0ff',
      bellyColor: '#c5e2ff',
      neckColor: '#40a0ff',
      eyeColor: '#ffffff',
      pupilColor: '#000000',
      beakColor: '#ffa020',
      beakTip: '#ffd060',
      wingColor: '#ffffff'
    },
    pink: {
      name: '분홍새',
      bodyColor: '#ff7597',
      bellyColor: '#ffe0eb',
      neckColor: '#ff7597',
      eyeColor: '#ffffff',
      pupilColor: '#3d1020',
      beakColor: '#ffa33f',
      beakTip: '#ffd388',
      wingColor: '#ffffff'
    }
  };

  // --- 게임 전역 상태 ---
  let currentState = STATE.READY;
  let currentDifficulty = 'normal';
  let currentSkin = 'grebe';
  let score = 0;
  let highScore = 0;
  let isNewHighScore = false;
  let frames = 0;
  let isNight = false;
  let isPaused = false;
  let screenShake = 0;
  let flashEffect = 0;

  // 로컬 스토리지에서 이전 설정 및 최고 점수 로드
  try {
    highScore = parseInt(localStorage.getItem('flappy_highscore') || '0', 10);
    const savedSkin = localStorage.getItem('flappy_skin');
    if (savedSkin && SKINS[savedSkin]) currentSkin = savedSkin;
    const savedDiff = localStorage.getItem('flappy_diff');
    if (savedDiff && DIFFICULTIES[savedDiff]) currentDifficulty = savedDiff;
  } catch (e) {}

  // --- 파티클 시스템 ---
  const particles = [];

  function spawnFeathers(x, y, color) {
    for (let i = 0; i < 5; i++) {
      particles.push({
        x: x - 10 + Math.random() * 8,
        y: y + Math.random() * 10,
        vx: (Math.random() - 0.5) * 2 - 1,
        vy: (Math.random() - 0.5) * 2 + 1,
        size: 3 + Math.random() * 3,
        color: color,
        life: 25,
        maxLife: 25,
        rotation: Math.random() * Math.PI * 2
      });
    }
  }

  function spawnBurst(x, y) {
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 4;
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 4,
        color: ['#f8d030', '#f05323', '#ffffff', '#73bf2e'][Math.floor(Math.random() * 4)],
        life: 30,
        maxLife: 30,
        rotation: 0
      });
    }
  }

  function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.08;
      p.life--;
      p.rotation += 0.05;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }
  }

  function drawParticles() {
    ctx.save();
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    }
    ctx.restore();
  }

  // --- 배경 요소 ---
  const groundHeight = 100;
  let groundOffset = 0;
  let cityOffset = 0;
  let clouds = [
    { x: 30, y: 70, scale: 1.1, speed: 0.3 },
    { x: 180, y: 120, scale: 0.8, speed: 0.2 },
    { x: 310, y: 50, scale: 1.0, speed: 0.35 }
  ];

  // --- 플레이어(새) 객체 ---
  const bird = {
    x: 75,
    y: 260,
    w: 34,
    h: 24,
    radius: 13,
    velocity: 0,
    rotation: 0,
    wingFrame: 0,

    reset() {
      this.x = 75;
      this.y = 260;
      this.velocity = 0;
      this.rotation = 0;
      this.wingFrame = 0;
    },

    flap() {
      const diff = DIFFICULTIES[currentDifficulty];
      this.velocity = diff.jump;
      if (window.sounds) window.sounds.playFlap();
      spawnFeathers(this.x, this.y, SKINS[currentSkin].wingColor);
    },

    update() {
      const diff = DIFFICULTIES[currentDifficulty];

      if (currentState === STATE.READY) {
        this.y = 260 + Math.sin(frames * 0.08) * 8;
        this.rotation = 0;
        this.wingFrame = Math.floor((frames % 18) / 6);
        return;
      }

      this.velocity += diff.gravity;
      this.y += this.velocity;

      if (this.velocity < 0) {
        this.rotation = Math.max(-0.4, -0.4 * (-this.velocity / 7));
      } else {
        this.rotation = Math.min(Math.PI / 2, this.rotation + 0.05);
      }

      if (this.velocity < 3) {
        this.wingFrame = Math.floor((frames % 12) / 4);
      } else {
        this.wingFrame = 1;
      }

      // 바닥 충돌
      if (this.y + this.radius >= V_HEIGHT - groundHeight) {
        this.y = V_HEIGHT - groundHeight - this.radius;
        triggerGameOver(true);
      }

      // 천장 충돌 방지
      if (this.y - this.radius <= 0) {
        this.y = this.radius;
        this.velocity = 0;
      }
    },

    draw() {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rotation);

      const skin = SKINS[currentSkin];

      // 그림자
      ctx.beginPath();
      ctx.ellipse(0, 15, 12, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
      ctx.fill();

      // 몸통 테두리
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#000000';

      // 몸통
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2);
      ctx.fillStyle = skin.bodyColor;
      ctx.fill();
      ctx.stroke();

      // 논병아리 특유의 목/뺨 적갈색 깃털
      if (currentSkin === 'grebe') {
        ctx.beginPath();
        ctx.arc(6, 2, 7, 0, Math.PI * 2);
        ctx.fillStyle = skin.neckColor;
        ctx.fill();
      }

      // 배 (Belly)
      ctx.beginPath();
      ctx.ellipse(-2, 4, 10, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = skin.bellyColor;
      ctx.fill();

      // 날개 (Wing Animation - 3 frames)
      ctx.save();
      const wingYOffset = this.wingFrame === 0 ? -4 : (this.wingFrame === 1 ? 0 : 4);
      ctx.translate(-5, wingYOffset);
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 5, -0.2, 0, Math.PI * 2);
      ctx.fillStyle = skin.wingColor;
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 눈 (Eye)
      ctx.beginPath();
      ctx.arc(8, -4, 5, 0, Math.PI * 2);
      ctx.fillStyle = skin.eyeColor;
      ctx.fill();
      ctx.stroke();

      // 동공 (Pupil)
      ctx.beginPath();
      ctx.arc(10, -4, 2, 0, Math.PI * 2);
      ctx.fillStyle = skin.pupilColor;
      ctx.fill();

      // 눈 반사광
      ctx.beginPath();
      ctx.arc(11, -5, 0.8, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // 부리 (Beak)
      ctx.beginPath();
      if (currentSkin === 'grebe') {
        // 논병아리의 뾰족하고 날렵한 검은 부리와 흰 끝부분
        ctx.moveTo(13, -1);
        ctx.lineTo(24, 1);
        ctx.lineTo(13, 4);
        ctx.closePath();
        ctx.fillStyle = skin.beakColor;
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(20, 0.5);
        ctx.lineTo(24, 1);
        ctx.lineTo(20, 2.5);
        ctx.closePath();
        ctx.fillStyle = skin.beakTip;
        ctx.fill();
      } else {
        // 클래식 오렌지 도톰한 부리
        ctx.moveTo(12, -2);
        ctx.lineTo(23, 2);
        ctx.lineTo(12, 6);
        ctx.closePath();
        ctx.fillStyle = skin.beakColor;
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  };

  // --- 파이프 (기둥) 시스템 ---
  const pipes = [];
  const PIPE_WIDTH = 56;
  const PIPE_MIN_HEIGHT = 60;
  const PIPE_SPAWN_INTERVAL = 110;

  function spawnPipe() {
    const diff = DIFFICULTIES[currentDifficulty];
    const maxTop = V_HEIGHT - groundHeight - diff.gap - PIPE_MIN_HEIGHT;
    const topHeight = Math.floor(Math.random() * (maxTop - PIPE_MIN_HEIGHT)) + PIPE_MIN_HEIGHT;
    const bottomY = topHeight + diff.gap;
    const bottomHeight = V_HEIGHT - groundHeight - bottomY;

    pipes.push({
      x: V_WIDTH,
      topHeight: topHeight,
      bottomY: bottomY,
      bottomHeight: bottomHeight,
      passed: false
    });
  }

  function updatePipes() {
    const diff = DIFFICULTIES[currentDifficulty];

    if (frames % PIPE_SPAWN_INTERVAL === 0) {
      spawnPipe();
    }

    for (let i = pipes.length - 1; i >= 0; i--) {
      const p = pipes[i];
      p.x -= diff.speed;

      // 점수 획득
      if (!p.passed && p.x + PIPE_WIDTH / 2 < bird.x) {
        p.passed = true;
        score++;
        if (window.sounds) window.sounds.playPoint();

        // 10점마다 낮/밤 자동 변경
        if (score % 10 === 0) {
          isNight = !isNight;
        }

        // 최고 점수 갱신 확인
        if (score > highScore) {
          highScore = score;
          isNewHighScore = true;
          try {
            localStorage.setItem('flappy_highscore', highScore);
          } catch (e) {}
        }
      }

      // 충돌 판정 (자비로운 4px 인셋)
      const inset = 4;
      const birdBox = {
        left: bird.x - bird.radius + inset,
        right: bird.x + bird.radius - inset,
        top: bird.y - bird.radius + inset,
        bottom: bird.y + bird.radius - inset
      };

      if (
        birdBox.right > p.x &&
        birdBox.left < p.x + PIPE_WIDTH &&
        birdBox.top < p.topHeight
      ) {
        triggerGameOver(false);
      }

      if (
        birdBox.right > p.x &&
        birdBox.left < p.x + PIPE_WIDTH &&
        birdBox.bottom > p.bottomY
      ) {
        triggerGameOver(false);
      }

      if (p.x + PIPE_WIDTH < -10) {
        pipes.splice(i, 1);
      }
    }
  }

  function drawPipeBody(x, y, w, h, isTop) {
    ctx.save();

    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#53a021');
    grad.addColorStop(0.2, '#7dd934');
    grad.addColorStop(0.5, '#a4ec5b');
    grad.addColorStop(0.8, '#53a021');
    grad.addColorStop(1, '#346614');

    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#1b3b0a';
    ctx.strokeRect(x, y, w, h);

    const rimW = w + 8;
    const rimH = 24;
    const rimX = x - 4;
    const rimY = isTop ? y + h - rimH : y;

    const rimGrad = ctx.createLinearGradient(rimX, 0, rimX + rimW, 0);
    rimGrad.addColorStop(0, '#53a021');
    rimGrad.addColorStop(0.2, '#8fe53f');
    rimGrad.addColorStop(0.5, '#b8f86f');
    rimGrad.addColorStop(0.8, '#53a021');
    rimGrad.addColorStop(1, '#2c5810');

    ctx.fillStyle = rimGrad;
    ctx.fillRect(rimX, rimY, rimW, rimH);
    ctx.strokeRect(rimX, rimY, rimW, rimH);

    if (isTop) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.fillRect(x, rimY - 4, w, 4);
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.fillRect(x, rimY + rimH, w, 6);
    }

    ctx.restore();
  }

  function drawPipes() {
    for (const p of pipes) {
      drawPipeBody(p.x, 0, PIPE_WIDTH, p.topHeight, true);
      drawPipeBody(p.x, p.bottomY, PIPE_WIDTH, p.bottomHeight, false);
    }
  }

  // --- 배경 렌더링 ---
  function drawBackground() {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, V_HEIGHT - groundHeight);
    if (!isNight) {
      skyGrad.addColorStop(0, '#4ec0ca');
      skyGrad.addColorStop(0.7, '#88d7df');
      skyGrad.addColorStop(1, '#d8f4ff');
    } else {
      skyGrad.addColorStop(0, '#0c1b33');
      skyGrad.addColorStop(0.6, '#182b4a');
      skyGrad.addColorStop(1, '#2c476c');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, V_WIDTH, V_HEIGHT - groundHeight);

    if (isNight) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(V_WIDTH - 60, 70, 24, 0, Math.PI * 2);
      ctx.fillStyle = '#fffae0';
      ctx.shadowColor = '#fff5a0';
      ctx.shadowBlur = 15;
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(V_WIDTH - 52, 65, 20, 0, Math.PI * 2);
      ctx.fillStyle = '#223859';
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      const stars = [
        [30, 40], [90, 80], [150, 30], [220, 60], [280, 110], [50, 140], [320, 40]
      ];
      stars.forEach(([sx, sy], idx) => {
        const twinkle = Math.sin(frames * 0.05 + idx) * 0.5 + 0.5;
        ctx.globalAlpha = twinkle;
        ctx.fillRect(sx, sy, 2, 2);
      });
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      clouds.forEach(c => {
        drawCloud(c.x, c.y, c.scale);
      });
    }

    ctx.save();
    const cityBaseY = V_HEIGHT - groundHeight;
    ctx.fillStyle = isNight ? '#142236' : '#7ec699';
    drawCitySilhouette(cityBaseY);
    ctx.restore();
  }

  function drawCloud(cx, cy, scale) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.arc(16, -6, 20, 0, Math.PI * 2);
    ctx.arc(36, 0, 16, 0, Math.PI * 2);
    ctx.arc(20, 8, 16, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCitySilhouette(baseY) {
    const buildingWidth = 36;
    const count = Math.ceil(V_WIDTH / buildingWidth) + 2;
    for (let i = 0; i < count; i++) {
      const bx = i * buildingWidth - (cityOffset % buildingWidth);
      const h = 40 + ((i * 37) % 55);
      ctx.fillRect(bx, baseY - h, buildingWidth - 2, h);

      ctx.fillStyle = isNight ? '#f7d070' : '#a2ddba';
      if ((i + 2) % 3 !== 0) {
        for (let wy = baseY - h + 8; wy < baseY - 10; wy += 12) {
          ctx.fillRect(bx + 6, wy, 4, 6);
          ctx.fillRect(bx + 16, wy, 4, 6);
          ctx.fillRect(bx + 26, wy, 4, 6);
        }
      }
      ctx.fillStyle = isNight ? '#142236' : '#7ec699';
    }
  }

  // --- 지면 렌더링 ---
  function drawGround() {
    const gy = V_HEIGHT - groundHeight;

    ctx.fillStyle = '#73bf2e';
    ctx.fillRect(0, gy, V_WIDTH, 14);

    ctx.fillStyle = '#9ee647';
    ctx.fillRect(0, gy, V_WIDTH, 4);

    ctx.fillStyle = '#558d20';
    ctx.fillRect(0, gy + 14, V_WIDTH, 3);

    ctx.fillStyle = '#ded895';
    ctx.fillRect(0, gy + 17, V_WIDTH, groundHeight - 17);

    ctx.save();
    ctx.strokeStyle = '#cbb86e';
    ctx.lineWidth = 3;
    const stripeSpacing = 16;
    for (let x = -stripeSpacing * 2; x < V_WIDTH + stripeSpacing; x += stripeSpacing) {
      const sx = x - (groundOffset % stripeSpacing);
      ctx.beginPath();
      ctx.moveTo(sx, gy + 17);
      ctx.lineTo(sx - 12, V_HEIGHT);
      ctx.stroke();
    }
    ctx.restore();

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#3e2815';
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(V_WIDTH, gy);
    ctx.stroke();
  }

  // --- 점수 HUD ---
  function drawScoreHUD() {
    ctx.save();
    ctx.font = 'bold 36px "Segoe UI", -apple-system, sans-serif';
    ctx.textAlign = 'center';

    const text = score.toString();
    const x = V_WIDTH / 2;
    const y = 80;

    ctx.lineWidth = 6;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(text, x, y);

    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  // --- 시작 화면 UI ---
  function drawReadyScreen() {
    ctx.save();
    ctx.textAlign = 'center';

    ctx.font = '900 38px "Segoe UI", sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#000000';
    ctx.strokeText('FLAPPY BIRD', V_WIDTH / 2, 160);
    ctx.fillStyle = '#f8d030';
    ctx.fillText('FLAPPY BIRD', V_WIDTH / 2, 160);

    ctx.font = 'bold 16px "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#000000';
    ctx.strokeText('✨ 논병아리 특별 에디션 ✨', V_WIDTH / 2, 192);
    ctx.fillText('✨ 논병아리 특별 에디션 ✨', V_WIDTH / 2, 192);

    const btnY = 380;
    const pulse = Math.sin(frames * 0.1) * 3;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    roundRect(V_WIDTH / 2 - 110, btnY + pulse - 20, 220, 48, 24, true, false);

    ctx.font = 'bold 18px "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('스페이스 / 터치하여 시작!', V_WIDTH / 2, btnY + pulse + 10);

    ctx.font = '13px "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillText('아래에서 새 스킨과 난이도를 고르세요', V_WIDTH / 2, 450);

    ctx.restore();
  }

  // --- 게임 오버 화면 UI ---
  let scoreBoardAnim = 0;

  function drawGameOverScreen() {
    ctx.save();

    ctx.textAlign = 'center';
    ctx.font = '900 36px "Segoe UI", sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#000000';
    ctx.strokeText('GAME OVER', V_WIDTH / 2, 140);
    ctx.fillStyle = '#e8453c';
    ctx.fillText('GAME OVER', V_WIDTH / 2, 140);

    scoreBoardAnim = Math.min(1, scoreBoardAnim + 0.08);
    const boxW = 270;
    const boxH = 160;
    const boxX = (V_WIDTH - boxW) / 2;
    const targetY = 175;
    const boxY = targetY + (1 - scoreBoardAnim) * 150;

    ctx.fillStyle = '#dfd399';
    roundRect(boxX, boxY, boxW, boxH, 12, true, false);

    ctx.lineWidth = 4;
    ctx.strokeStyle = '#543824';
    roundRect(boxX, boxY, boxW, boxH, 12, false, true);

    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.fillStyle = '#d27932';
    ctx.fillText('MEDAL', boxX + 65, boxY + 36);

    ctx.fillStyle = '#c7b375';
    ctx.beginPath();
    ctx.arc(boxX + 65, boxY + 85, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#614728';
    ctx.stroke();

    drawMedal(boxX + 65, boxY + 85, score);

    ctx.textAlign = 'right';
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.fillStyle = '#d27932';
    ctx.fillText('SCORE', boxX + boxW - 25, boxY + 38);

    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(score.toString(), boxX + boxW - 25, boxY + 68);
    ctx.fillText(score.toString(), boxX + boxW - 25, boxY + 68);

    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.fillStyle = '#d27932';
    ctx.fillText('BEST', boxX + boxW - 25, boxY + 105);

    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(highScore.toString(), boxX + boxW - 25, boxY + 135);
    ctx.fillText(highScore.toString(), boxX + boxW - 25, boxY + 135);

    if (isNewHighScore && score > 0) {
      ctx.save();
      ctx.fillStyle = '#ff2a2a';
      roundRect(boxX + boxW - 90, boxY + 115, 36, 18, 5, true, false);
      ctx.font = '900 10px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText('NEW', boxX + boxW - 72, boxY + 128);
      ctx.restore();
    }

    if (scoreBoardAnim >= 0.95) {
      const btnY = 370;
      const pulse = Math.sin(frames * 0.1) * 2;
      ctx.fillStyle = '#53a021';
      roundRect(V_WIDTH / 2 - 80, btnY + pulse, 160, 46, 10, true, false);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      roundRect(V_WIDTH / 2 - 80, btnY + pulse, 160, 46, 10, false, true);

      ctx.textAlign = 'center';
      ctx.font = 'bold 18px "Segoe UI", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('다시 시작 ↺', V_WIDTH / 2, btnY + pulse + 28);

      ctx.font = '12px "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.fillText('스페이스 또는 화면 터치', V_WIDTH / 2, btnY + 70);
    }

    ctx.restore();
  }

  // --- 메달 그리기 ---
  function drawMedal(mx, my, currentScore) {
    let medalColor = null;
    let gleamColor = '#ffffff';

    if (currentScore >= 40) {
      medalColor = '#bce6f2'; // 플래티넘
      gleamColor = '#ffffff';
    } else if (currentScore >= 30) {
      medalColor = '#f5c531'; // 골드
      gleamColor = '#fff6b2';
    } else if (currentScore >= 20) {
      medalColor = '#d9dfe2'; // 실버
      gleamColor = '#ffffff';
    } else if (currentScore >= 10) {
      medalColor = '#cd7f32'; // 브론즈
      gleamColor = '#f3b482';
    }

    if (!medalColor) return;

    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, 19, 0, Math.PI * 2);
    ctx.fillStyle = medalColor;
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = gleamColor;
    ctx.stroke();

    const sparkAngle = frames * 0.06;
    const sparkX = mx + Math.cos(sparkAngle) * 9;
    const sparkY = my + Math.sin(sparkAngle) * 9;

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sparkX, sparkY, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function roundRect(x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }

  function triggerGameOver(hitGround) {
    if (currentState === STATE.GAMEOVER) return;

    currentState = STATE.GAMEOVER;
    scoreBoardAnim = 0;
    screenShake = 12;
    flashEffect = 6;

    if (window.sounds) {
      window.sounds.playHit();
      if (!hitGround) {
        setTimeout(() => {
          window.sounds.playDie();
        }, 120);
      }
      if (score >= 10) {
        setTimeout(() => {
          window.sounds.playMedal();
        }, 600);
      }
    }

    spawnBurst(bird.x, bird.y);
  }

  function handleAction() {
    if (window.sounds) window.sounds.init();

    if (currentState === STATE.READY) {
      currentState = STATE.PLAYING;
      bird.flap();
    } else if (currentState === STATE.PLAYING) {
      bird.flap();
    } else if (currentState === STATE.GAMEOVER) {
      if (scoreBoardAnim >= 0.7) {
        restartGame();
      }
    }
  }

  function restartGame() {
    currentState = STATE.READY;
    score = 0;
    isNewHighScore = false;
    pipes.length = 0;
    particles.length = 0;
    bird.reset();
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      e.preventDefault();
      handleAction();
    } else if (e.code === 'KeyP') {
      isPaused = !isPaused;
    } else if (e.code === 'KeyR' && currentState === STATE.GAMEOVER) {
      restartGame();
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handleAction();
  });

  function gameLoop() {
    frames++;

    ctx.save();
    if (screenShake > 0) {
      const sx = (Math.random() - 0.5) * screenShake;
      const sy = (Math.random() - 0.5) * screenShake;
      ctx.translate(sx, sy);
      screenShake = Math.max(0, screenShake - 0.8);
    }

    if (currentState !== STATE.GAMEOVER) {
      const diff = DIFFICULTIES[currentDifficulty];
      groundOffset += diff.speed;
      cityOffset += diff.speed * 0.3;
      clouds.forEach(c => {
        c.x -= c.speed;
        if (c.x < -60) c.x = V_WIDTH + 40;
      });
    }

    drawBackground();

    if (currentState === STATE.PLAYING) {
      updatePipes();
    }
    drawPipes();

    drawGround();

    updateParticles();
    drawParticles();

    bird.update();
    bird.draw();

    if (currentState === STATE.READY) {
      drawReadyScreen();
    } else if (currentState === STATE.PLAYING) {
      drawScoreHUD();
    } else if (currentState === STATE.GAMEOVER) {
      drawGameOverScreen();
    }

    if (flashEffect > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flashEffect / 6})`;
      ctx.fillRect(0, 0, V_WIDTH, V_HEIGHT);
      flashEffect--;
    }

    ctx.restore();

    requestAnimationFrame(gameLoop);
  }

  window.setSkin = function (skinId) {
    if (SKINS[skinId]) {
      currentSkin = skinId;
      try {
        localStorage.setItem('flappy_skin', skinId);
      } catch (e) {}
    }
  };

  window.setDifficulty = function (diffId) {
    if (DIFFICULTIES[diffId]) {
      currentDifficulty = diffId;
      try {
        localStorage.setItem('flappy_diff', diffId);
      } catch (e) {}
    }
  };

  window.toggleTheme = function () {
    isNight = !isNight;
    return isNight;
  };

  window.triggerFlap = handleAction;

  requestAnimationFrame(gameLoop);
})();
