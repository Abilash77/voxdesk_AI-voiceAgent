import http from 'http';
import fs from 'fs';
import path from 'path';

const PORT = Number(process.env.WIDGET_DEMO_PORT || 4173);
const htmlPath = path.resolve(process.cwd(), 'widget-demo', 'index.html');

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, origin: `http://localhost:${PORT}` }));
    return;
  }
  const html = fs.readFileSync(htmlPath, 'utf8');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Widget demo site running at http://localhost:${PORT}`);
  console.log(`Override VoxDesk target via ?voxdesk=http://localhost:3000&widgetId=YOUR_ID`);
});
