const canvas = document.getElementById('fireworks');
const ctx = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let sparks = [];

function resize() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
}
addEventListener('resize', resize);
resize();

function firework(x = Math.random() * canvas.width, y = Math.random() * canvas.height * 0.6) {
  const hue = Math.random() * 360;
  for (let i = 0; i < 50; i++) {
    const angle = (i / 50) * Math.PI * 2;
    const speed = 1 + Math.random() * 3.5;
    sparks.push({ x, y, hue, life: 70, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed });
  }
}

function animate() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  sparks = sparks.filter(s => s.life-- > 0);
  for (const s of sparks) {
    s.x += s.vx;
    s.y += s.vy;
    s.vy += 0.035;
    ctx.fillStyle = `hsla(${s.hue}, 95%, 68%, ${s.life / 70})`;
    ctx.fillRect(s.x, s.y, 3, 3);
  }
  requestAnimationFrame(animate);
}

function confetti(count) {
  const box = document.getElementById('confetti');
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    p.className = 'piece';
    p.style.left = Math.random() * 100 + '%';
    p.style.background = `hsl(${Math.random() * 360}, 90%, 65%)`;
    p.style.animationDuration = 2 + Math.random() * 3 + 's';
    p.addEventListener('animationend', () => p.remove());
    box.appendChild(p);
  }
}

document.getElementById('celebrate').addEventListener('click', () => {
  if (calm) return;
  confetti(150);
  for (let i = 0; i < 5; i++) setTimeout(firework, i * 200);
});

if (!calm) {
  animate();
  confetti(80);
  setInterval(firework, 900);
}

// Song: starts with the page. Most browsers block sound until the visitor
// taps once, so in that case a "Tap to open" screen is shown.
const song = document.getElementById('song');
const opener = document.getElementById('opener');

function playSong() {
  song.currentTime = 0;
  return song.play();
}

playSong().catch(() => { opener.hidden = false; });

opener.addEventListener('click', () => {
  opener.hidden = true;
  playSong().catch(() => {});
  if (!calm) confetti(80);
});

document.getElementById('celebrate').addEventListener('click', () => {
  playSong().catch(() => {});
});

// Private message form
const statusLine = document.getElementById('status');

document.getElementById('msgForm').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  try {
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: document.getElementById('message').value }),
    });
    const data = await res.json();
    if (!res.ok) { statusLine.textContent = data.error; return; }
    form.reset();
    statusLine.textContent = 'Thank you! Your message has been sent.';
  } catch {
    statusLine.textContent = 'Network problem, please try again.';
  }
});
