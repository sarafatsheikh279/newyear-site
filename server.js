const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mysql = require('mysql2/promise');

const PORT = process.env.PORT || 3000;

// Passwords are not written in code: they come from the .env file
const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'nyuser',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'newyeardb',
  connectionLimit: 5,
});

const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/script.js': ['script.js', 'text/javascript; charset=utf-8'],
  '/photo.png': ['photo.png', 'image/png'],
  '/music.mp3': ['music.mp3', 'audio/mpeg'],
};

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

const visitorIp = req => req.headers['x-real-ip'] || req.socket.remoteAddress;

// Anti-spam: one message per visitor every 10 seconds
const lastPost = new Map();

async function saveMessage(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });

  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 2000) return send(res, 413, { error: 'Message is too long' });
  }

  let message;
  try {
    message = String(JSON.parse(body).message || '').trim();
  } catch {
    return send(res, 400, { error: 'Invalid data' });
  }
  if (!message || message.length > 200) {
    return send(res, 400, { error: 'Please enter a message' });
  }

  const ip = visitorIp(req);
  if (Date.now() - (lastPost.get(ip) || 0) < 10000) {
    return send(res, 429, { error: 'Please wait 10 seconds and try again' });
  }
  lastPost.set(ip, Date.now());

  await db.execute('INSERT INTO messages (message) VALUES (?)', [message]);
  send(res, 201, { ok: true });
}

// Private page for the owner: username "admin", password from .env
const failed = new Map();
const hash = s => crypto.createHash('sha256').update(s).digest();
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

async function adminPage(req, res) {
  const ip = visitorIp(req);
  const record = failed.get(ip) || { count: 0, since: Date.now() };
  if (Date.now() - record.since > 15 * 60000) Object.assign(record, { count: 0, since: Date.now() });
  if (record.count >= 10) {
    res.writeHead(429);
    return res.end('Too many attempts. Try again after 15 minutes.');
  }

  const header = req.headers.authorization || '';
  const given = Buffer.from(header.replace(/^Basic /, ''), 'base64').toString();
  const password = process.env.ADMIN_PASSWORD;
  if (!password || !crypto.timingSafeEqual(hash(given), hash(`admin:${password}`))) {
    if (header) failed.set(ip, { ...record, count: record.count + 1 });
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Messages", charset="UTF-8"' });
    return res.end('Login required');
  }

  const [rows] = await db.query('SELECT message, created_at FROM messages ORDER BY id DESC LIMIT 500');
  const items = rows.map(m => `<tr><td>${esc(m.created_at.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }))}</td><td>${esc(m.message)}</td></tr>`).join('');

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>My messages</title>
<style>body{font-family:system-ui;padding:16px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;text-align:left;overflow-wrap:anywhere}</style>
<h1>My messages (${rows.length})</h1>
<table><tr><th>Time (IST)</th><th>Message</th></tr>${items}</table>`);
}

http.createServer((req, res) => {
  const url = req.url.split('?')[0];

  const handler = { '/api/messages': saveMessage, '/admin': adminPage }[url];
  if (handler) {
    return handler(req, res).catch(err => {
      console.error(err.message);
      send(res, 500, { error: 'Server error' });
    });
  }

  const entry = files[url];
  if (!entry) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Page not found');
  }
  fs.readFile(path.join(__dirname, 'public', entry[0]), (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      return res.end('Server error');
    }
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    if (range) {
      const start = Number(range[1]);
      const end = Math.min(range[2] ? Number(range[2]) : data.length - 1, data.length - 1);
      if (start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${data.length}` });
        return res.end();
      }
      res.writeHead(206, {
        'Content-Type': entry[1],
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${start}-${end}/${data.length}`,
        'Content-Length': end - start + 1,
      });
      return res.end(data.subarray(start, end + 1));
    }
    res.writeHead(200, { 'Content-Type': entry[1], 'Content-Length': data.length, 'Accept-Ranges': 'bytes' });
    res.end(data);
  });
}).listen(PORT, () => console.log(`Running on port ${PORT}`));
