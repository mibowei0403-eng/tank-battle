const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const enemiesEl = document.getElementById('enemies');
const gameOverScreen = document.getElementById('gameOverScreen');
const startScreen = document.getElementById('startScreen');
const gameOverText = document.getElementById('gameOverText');
const finalScoreEl = document.getElementById('finalScore');
const restartBtn = document.getElementById('restartBtn');
const startBtn = document.getElementById('startBtn');

const TILE_SIZE = 32;
const COLS = 25;
const ROWS = 18;
const PLAYER_SPEED = 2;
const ENEMY_SPEED = 1.5;
const BULLET_SPEED = 5;

let gameState = 'menu'; // menu, playing, paused, gameover
let score = 0;
let lives = 3;
let enemiesRemaining = 0;
let frameCount = 0;

// Map codes: 0=empty, 1=brick, 2=steel, 3=base
const LEVEL_MAP = [
    [2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2],
    [2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2],
    [2,0,1,1,0,1,1,0,1,1,0,1,1,1,0,1,1,0,1,1,0,1,1,0,2],
    [2,0,1,1,0,1,1,0,1,1,0,0,0,0,0,1,1,0,1,1,0,1,1,0,2],
    [2,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,0,0,2],
    [2,0,1,1,0,2,2,0,1,1,0,0,0,0,0,1,1,0,2,2,0,1,1,0,2],
    [2,0,1,1,0,2,2,0,1,1,0,1,1,1,0,1,1,0,2,2,0,1,1,0,2],
    [2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2],
    [2,0,1,1,0,1,1,0,1,0,1,1,3,1,1,0,1,0,1,1,0,1,1,0,2],
    [2,0,1,1,0,1,1,0,1,0,0,0,0,0,0,0,1,0,1,1,0,1,1,0,2],
    [2,0,0,0,0,0,0,0,0,0,1,1,0,1,1,0,0,0,0,0,0,0,0,0,2],
    [2,0,1,1,0,2,2,0,1,0,1,0,0,0,1,0,1,0,2,2,0,1,1,0,2],
    [2,0,1,1,0,2,2,0,1,0,1,0,0,0,1,0,1,0,2,2,0,1,1,0,2],
    [2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2],
    [2,0,1,1,0,1,1,0,1,1,0,1,1,1,0,1,1,0,1,1,0,1,1,0,2],
    [2,0,1,1,0,1,1,0,1,1,0,0,0,0,0,1,1,0,1,1,0,1,1,0,2],
    [2,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,0,0,2],
    [2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2],
];

let walls = [];
let player = null;
let enemies = [];
let bullets = [];
let particles = [];
let base = null;

class Tank {
    constructor(x, y, color, isPlayer = false) {
        this.x = x;
        this.y = y;
        this.width = 28;
        this.height = 28;
        this.color = color;
        this.isPlayer = isPlayer;
        this.direction = 'up';
        this.speed = isPlayer ? PLAYER_SPEED : ENEMY_SPEED;
        this.cooldown = 0;
        this.maxCooldown = isPlayer ? 20 : 60;
        this.alive = true;
        this.moveTimer = 0;
    }

    draw() {
        if (!this.alive) return;
        ctx.save();
        ctx.translate(this.x + this.width/2, this.y + this.height/2);

        let angle = 0;
        if (this.direction === 'right') angle = Math.PI/2;
        else if (this.direction === 'down') angle = Math.PI;
        else if (this.direction === 'left') angle = -Math.PI/2;
        ctx.rotate(angle);

        // Body
        ctx.fillStyle = this.color;
        ctx.fillRect(-12, -12, 24, 24);

        // Tracks
        ctx.fillStyle = '#333';
        ctx.fillRect(-14, -12, 4, 24);
        ctx.fillRect(10, -12, 4, 24);

        // Turret
        ctx.fillStyle = this.isPlayer ? '#4a9' : '#a44';
        ctx.fillRect(-6, -6, 12, 12);

        // Barrel
        ctx.fillStyle = '#666';
        ctx.fillRect(-2, -18, 4, 14);

        ctx.restore();
    }

    move(dx, dy) {
        if (!this.alive) return;
        const newX = this.x + dx;
        const newY = this.y + dy;

        if (newX < TILE_SIZE || newX + this.width > canvas.width - TILE_SIZE ||
            newY < TILE_SIZE || newY + this.height > canvas.height - TILE_SIZE) {
            return false;
        }

        for (const wall of walls) {
            if (wall.solid && this.collidesWith(wall, newX, newY)) {
                return false;
            }
        }

        for (const enemy of enemies) {
            if (enemy !== this && enemy.alive && this.collidesWith(enemy, newX, newY)) {
                return false;
            }
        }

        if (!this.isPlayer && player && player.alive && this.collidesWith(player, newX, newY)) {
            return false;
        }

        this.x = newX;
        this.y = newY;
        return true;
    }

    collidesWith(other, x = this.x, y = this.y) {
        return x < other.x + other.width &&
               x + this.width > other.x &&
               y < other.y + other.height &&
               y + this.height > other.y;
    }

    shoot() {
        if (!this.alive || this.cooldown > 0) return;
        this.cooldown = this.maxCooldown;

        let bx = this.x + this.width/2 - 3;
        let by = this.y + this.height/2 - 3;
        let vx = 0, vy = 0;

        if (this.direction === 'up') { vy = -BULLET_SPEED; by = this.y - 6; }
        else if (this.direction === 'down') { vy = BULLET_SPEED; by = this.y + this.height; }
        else if (this.direction === 'left') { vx = -BULLET_SPEED; bx = this.x - 6; }
        else if (this.direction === 'right') { vx = BULLET_SPEED; bx = this.x + this.width; }

        bullets.push(new Bullet(bx, by, vx, vy, this.isPlayer));
    }

    update() {
        if (this.cooldown > 0) this.cooldown--;
    }
}

class Player extends Tank {
    constructor(x, y) {
        super(x, y, '#4a9', true);
    }

    update() {
        super.update();
        if (!this.alive) return;

        let moved = false;
        if (keys['w'] || keys['arrowup']) {
            this.direction = 'up';
            moved = this.move(0, -this.speed);
        } else if (keys['s'] || keys['arrowdown']) {
            this.direction = 'down';
            moved = this.move(0, this.speed);
        } else if (keys['a'] || keys['arrowleft']) {
            this.direction = 'left';
            moved = this.move(-this.speed, 0);
        } else if (keys['d'] || keys['arrowright']) {
            this.direction = 'right';
            moved = this.move(this.speed, 0);
        }

        if (keys[' ']) {
            this.shoot();
        }
    }
}

class Enemy extends Tank {
    constructor(x, y) {
        super(x, y, '#a44', false);
        this.changeDirTimer = 0;
        this.shootTimer = 0;
    }

    update() {
        super.update();
        if (!this.alive) return;

        this.changeDirTimer--;
        this.shootTimer--;

        if (this.changeDirTimer <= 0) {
            const dirs = ['up', 'down', 'left', 'right'];
            this.direction = dirs[Math.floor(Math.random() * dirs.length)];
            this.changeDirTimer = 30 + Math.random() * 60;
        }

        let dx = 0, dy = 0;
        if (this.direction === 'up') dy = -this.speed;
        else if (this.direction === 'down') dy = this.speed;
        else if (this.direction === 'left') dx = -this.speed;
        else if (this.direction === 'right') dx = this.speed;

        if (!this.move(dx, dy)) {
            this.changeDirTimer = 0;
        }

        if (this.shootTimer <= 0) {
            this.shoot();
            this.shootTimer = 40 + Math.random() * 80;
        }
    }
}

class Bullet {
    constructor(x, y, vx, vy, isPlayer) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.width = 6;
        this.height = 6;
        this.isPlayer = isPlayer;
        this.alive = true;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        if (this.x < 0 || this.x > canvas.width || this.y < 0 || this.y > canvas.height) {
            this.alive = false;
            return;
        }

        // Check walls
        for (let i = walls.length - 1; i >= 0; i--) {
            const wall = walls[i];
            if (this.collidesWith(wall)) {
                if (wall.type === 'brick') {
                    wall.hp--;
                    if (wall.hp <= 0) {
                        walls.splice(i, 1);
                        createParticles(wall.x + wall.width/2, wall.y + wall.height/2, '#c84');
                    } else {
                        createParticles(this.x, this.y, '#c84', 3);
                    }
                } else {
                    createParticles(this.x, this.y, '#888', 3);
                }
                this.alive = false;
                return;
            }
        }

        // Check tanks
        if (this.isPlayer) {
            for (const enemy of enemies) {
                if (enemy.alive && this.collidesWith(enemy)) {
                    enemy.alive = false;
                    this.alive = false;
                    score += 100;
                    enemiesRemaining--;
                    createParticles(enemy.x + enemy.width/2, enemy.y + enemy.height/2, '#a44', 15);
                    updateUI();
                    checkWin();
                    return;
                }
            }
        } else {
            if (player && player.alive && this.collidesWith(player)) {
                this.alive = false;
                lives--;
                createParticles(player.x + player.width/2, player.y + player.height/2, '#4a9', 15);
                updateUI();
                if (lives <= 0) {
                    player.alive = false;
                    gameOver(false);
                } else {
                    respawnPlayer();
                }
                return;
            }
        }

        // Check base
        if (base && this.collidesWith(base)) {
            this.alive = false;
            base.hp--;
            createParticles(base.x + base.width/2, base.y + base.height/2, '#f0f', 10);
            if (base.hp <= 0) {
                gameOver(false);
            }
            return;
        }
    }

    collidesWith(other) {
        return this.x < other.x + other.width &&
               this.x + this.width > other.x &&
               this.y < other.y + other.height &&
               this.y + this.height > other.y;
    }

    draw() {
        ctx.fillStyle = this.isPlayer ? '#ff0' : '#f80';
        ctx.fillRect(this.x, this.y, this.width, this.height);
    }
}

class Wall {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.width = TILE_SIZE;
        this.height = TILE_SIZE;
        this.type = type; // 'brick', 'steel', 'base'
        this.solid = true;
        this.hp = type === 'steel' ? 999 : (type === 'base' ? 3 : 1);
    }

    draw() {
        if (this.type === 'brick') {
            ctx.fillStyle = '#c84';
            ctx.fillRect(this.x, this.y, this.width, this.height);
            ctx.strokeStyle = '#a62';
            ctx.strokeRect(this.x, this.y, this.width, this.height);
            ctx.beginPath();
            ctx.moveTo(this.x, this.y + this.height/2);
            ctx.lineTo(this.x + this.width, this.y + this.height/2);
            ctx.moveTo(this.x + this.width/2, this.y);
            ctx.lineTo(this.x + this.width/2, this.y + this.height);
            ctx.stroke();
        } else if (this.type === 'steel') {
            ctx.fillStyle = '#888';
            ctx.fillRect(this.x, this.y, this.width, this.height);
            ctx.strokeStyle = '#666';
            ctx.strokeRect(this.x, this.y, this.width, this.height);
            ctx.fillStyle = '#aaa';
            ctx.fillRect(this.x + 4, this.y + 4, this.width - 8, this.height - 8);
        } else if (this.type === 'base') {
            ctx.fillStyle = '#f0f';
            ctx.fillRect(this.x, this.y, this.width, this.height);
            ctx.strokeStyle = '#c0c';
            ctx.lineWidth = 2;
            ctx.strokeRect(this.x, this.y, this.width, this.height);
            ctx.lineWidth = 1;
            ctx.fillStyle = '#fff';
            ctx.font = '12px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('BASE', this.x + this.width/2, this.y + this.height/2 + 4);
        }
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 6;
        this.vy = (Math.random() - 0.5) * 6;
        this.life = 20 + Math.random() * 10;
        this.color = color;
        this.size = 2 + Math.random() * 3;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life--;
        this.size *= 0.95;
    }

    draw() {
        ctx.globalAlpha = this.life / 30;
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, this.size, this.size);
        ctx.globalAlpha = 1;
    }
}

function createParticles(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
        particles.push(new Particle(x, y, color));
    }
}

function initLevel() {
    walls = [];
    bullets = [];
    particles = [];
    enemies = [];

    // Parse map
    for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
            const cell = LEVEL_MAP[row][col];
            const x = col * TILE_SIZE;
            const y = row * TILE_SIZE;
            if (cell === 1) walls.push(new Wall(x, y, 'brick'));
            else if (cell === 2) walls.push(new Wall(x, y, 'steel'));
            else if (cell === 3) base = new Wall(x, y, 'base');
        }
    }

    // Spawn player
    player = new Player(TILE_SIZE * 2, TILE_SIZE * 16);

    // Spawn enemies
    const enemySpawns = [
        {x: TILE_SIZE * 1, y: TILE_SIZE * 1},
        {x: TILE_SIZE * 12, y: TILE_SIZE * 1},
        {x: TILE_SIZE * 23, y: TILE_SIZE * 1},
    ];

    enemiesRemaining = 15;
    for (let i = 0; i < 3; i++) {
        const spawn = enemySpawns[i % enemySpawns.length];
        enemies.push(new Enemy(spawn.x, spawn.y));
    }

    updateUI();
}

function respawnPlayer() {
    player.x = TILE_SIZE * 2;
    player.y = TILE_SIZE * 16;
    player.direction = 'up';
    player.alive = true;
    player.cooldown = 60;
}

function spawnEnemy() {
    const spawns = [
        {x: TILE_SIZE * 1, y: TILE_SIZE * 1},
        {x: TILE_SIZE * 12, y: TILE_SIZE * 1},
        {x: TILE_SIZE * 23, y: TILE_SIZE * 1},
    ];
    const spawn = spawns[Math.floor(Math.random() * spawns.length)];
    enemies.push(new Enemy(spawn.x, spawn.y));
}

function updateUI() {
    scoreEl.textContent = score;
    livesEl.textContent = lives;
    enemiesEl.textContent = enemiesRemaining;
}

function checkWin() {
    if (enemiesRemaining <= 0 && enemies.every(e => !e.alive)) {
        gameOver(true);
    }
}

function gameOver(won) {
    gameState = 'gameover';
    gameOverText.textContent = won ? '胜利!' : '游戏结束';
    gameOverText.style.color = won ? '#4a9' : '#e94560';
    finalScoreEl.textContent = score;
    gameOverScreen.classList.remove('hidden');
}

function gameLoop() {
    if (gameState !== 'playing') {
        requestAnimationFrame(gameLoop);
        return;
    }

    frameCount++;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw grid background
    ctx.strokeStyle = '#1a1a3e';
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += TILE_SIZE) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += TILE_SIZE) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }

    // Update and draw walls
    for (const wall of walls) {
        wall.draw();
    }
    if (base) base.draw();

    // Update and draw player
    if (player) {
        player.update();
        player.draw();
    }

    // Update and draw enemies
    for (const enemy of enemies) {
        enemy.update();
        enemy.draw();
    }

    // Spawn new enemies
    if (frameCount % 180 === 0 && enemies.filter(e => e.alive).length < 5 && enemiesRemaining > enemies.filter(e => e.alive).length) {
        spawnEnemy();
    }

    // Update and draw bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
        const bullet = bullets[i];
        bullet.update();
        bullet.draw();
        if (!bullet.alive) {
            bullets.splice(i, 1);
        }
    }

    // Update and draw particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update();
        p.draw();
        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }

    requestAnimationFrame(gameLoop);
}

// Input handling
const keys = {};
window.addEventListener('keydown', (e) => {
    keys[e.key.toLowerCase()] = true;
    if (e.key.toLowerCase() === 'p' && gameState === 'playing') {
        gameState = 'paused';
    } else if (e.key.toLowerCase() === 'p' && gameState === 'paused') {
        gameState = 'playing';
    }
});
window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
});

startBtn.addEventListener('click', () => {
    startScreen.classList.add('hidden');
    score = 0;
    lives = 3;
    enemiesRemaining = 15;
    gameState = 'playing';
    initLevel();
});

restartBtn.addEventListener('click', () => {
    gameOverScreen.classList.add('hidden');
    score = 0;
    lives = 3;
    enemiesRemaining = 15;
    gameState = 'playing';
    initLevel();
});

// Start loop
requestAnimationFrame(gameLoop);
