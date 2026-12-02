import http from 'node:http';
import {open, realpath} from 'node:fs/promises';
import {extname, isAbsolute, join, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const allowedFolders = new Set(['assets', 'src', 'data']);
const allowedFiles = new Set(['index.html', 'styles.css']);
const mime = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8', '.md':'text/markdown; charset=utf-8',
  '.txt':'text/plain; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png',
  '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.avif':'image/avif',
  '.woff2':'font/woff2', '.woff':'font/woff', '.wasm':'application/wasm',
};

function parseCli(args) {
  const options = {port: 4173, autoPort: true, open: false};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--open') options.open = true;
    else if (args[i] === '--port') {
      const port = Number(args[++i]);
      if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('端口须为 0 至 65535 的整数');
      options.port = port;
      options.autoPort = false;
    } else throw new Error('用法：node scripts/server.mjs [--port 4173] [--open]');
  }
  return options;
}

function reply(res, status, message) {
  res.writeHead(status, {'Content-Type':'text/plain; charset=utf-8'});
  res.end(message);
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return reply(res, 405, 'Method not allowed');
  }
  if (!/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(req.headers.host ?? '')) return reply(res, 403, 'Forbidden');
  let pathname;
  try { pathname = decodeURIComponent(req.url.split('?')[0]); }
  catch { return reply(res, 400, 'Invalid URL encoding'); }
  if (pathname === '/') pathname = '/index.html';
  const parts = pathname.slice(1).split('/');
  if (!pathname.startsWith('/') || /[\\:\x00-\x1f]/.test(pathname) ||
      parts.some(p => !p || p.startsWith('.') || /[. ]$/.test(p)) ||
      !(allowedFolders.has(parts[0]) || (parts.length === 1 && allowedFiles.has(parts[0])))) {
    return reply(res, 404, 'Not found');
  }
  let file;
  try {
    const path = await realpath(join(root, ...parts));
    const inside = relative(root, path);
    if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith('..' + sep)) return reply(res, 404, 'Not found');
    file = await open(path, 'r');
    const info = await file.stat();
    if (!info.isFile()) { await file.close(); return reply(res, 404, 'Not found'); }
    res.writeHead(200, {
      'Content-Type': mime[extname(path).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': info.size, 'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') { await file.close(); res.end(); return; }
    const stream = file.createReadStream();
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  } catch {
    if (file) await file.close().catch(() => {});
    if (!res.headersSent) reply(res, 404, 'Not found'); else res.destroy();
  }
});

function openUrl(url) {
  let command, args;
  if (process.platform === 'win32') { command = 'rundll32.exe'; args = ['url.dll,FileProtocolHandler', url]; }
  else if (process.platform === 'darwin') { command = 'open'; args = [url]; }
  else { command = 'xdg-open'; args = [url]; }
  const browser = spawn(command, args, {detached:true, stdio:'ignore', windowsHide:true});
  browser.on('error', () => console.warn('请在浏览器打开 ' + url));
  browser.unref();
}

function listen(port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
}

try {
  const options = parseCli(process.argv.slice(2));
  try { await listen(options.port); }
  catch (error) {
    if (!options.autoPort || error.code !== 'EADDRINUSE') throw error;
    await listen(0);
  }
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  console.log('Orbital Atlas  ' + url + '\n按 Ctrl+C 关闭本地服务。');
  if (options.open) openUrl(url);
} catch (error) {
  console.error('启动失败：' + error.message);
  process.exitCode = 1;
}
