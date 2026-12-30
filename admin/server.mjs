// A local-only editor. Online static hosts use Pages CMS and GitHub for authorization.
import {createServer} from 'node:http';
import {randomBytes, createHash} from 'node:crypto';
import {readFileSync, writeFileSync, renameSync, readdirSync, unlinkSync, realpathSync} from 'node:fs';
import {join, extname, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {pages, validate} from './fields.mjs';
import {createVisitorStore} from './visitor-store.mjs';

const base = fileURLToPath(new URL('../', import.meta.url));
const mediaDir = 'assets/web/';
const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript',
  '.json':'application/json', '.woff2':'font/woff2', '.svg':'image/svg+xml', '.webp':'image/webp',
  '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.gif':'image/gif', '.avif':'image/avif'
};
const staticFiles = new Set([...Object.values(pages), 'content/site.json', 'assets/af-mark.svg',
  'assets/fonts/inter-tight.woff2','assets/fonts/manrope.woff2','css/style.css','js/content.js',
  'js/includes.js','js/script.js','js/three-scene.js','js/vendor/three.min.js',
  'content/visitors.json','js/visitors.js','admin/dashboard.mjs','admin/dashboard.css',
  'admin/index.html','admin/admin.css','admin/editor.mjs','admin/fields.mjs']);
const mediaFile = /^assets\/web\/[\w .()-]+\.(webp|jpe?g|png|avif|gif)$/i;
const isUpload = /^assets\/web\/upload-[0-9a-f]{24}\.webp$/;
const revision = text => createHash('sha256').update(text).digest('hex');

function writeAtomically(file, data) {
  const temp = file + '.' + randomBytes(8).toString('hex') + '.tmp';
  writeFileSync(temp,data,{flag:'wx'});
  renameSync(temp,file);
}

function offlineCopy(file, raw) {
  // Encode the entire document as a string. No editor input is interpreted as code.
  JSON.parse(raw);
  writeAtomically(file,'window.afLocalContent = JSON.parse(' + JSON.stringify(raw) + ');\n');
}

async function body(req, limit) {
  let total = 0;
  const chunks = [];
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) throw new RangeError();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createEditor(root = base, code = randomBytes(6).toString('hex'), options = {}) {
  const file = join(root,'content/site.json');
  const localFile = join(root,'content/local.js');
  offlineCopy(localFile,readFileSync(file,'utf8'));
  const media = () => readdirSync(join(root, mediaDir), {withFileTypes:true})
    .filter(entry => entry.isFile() && mediaFile.test(mediaDir + entry.name))
    .map(entry => mediaDir + entry.name);
  let session, expires = 0, failures = 0, blockedUntil = 0;
  const visitors = createVisitorStore(root,media,options);

  const server = createServer(async (req, res) => {
    const send = (status, value) => {
      res.writeHead(status, {'Content-Type':'application/json'});
      res.end(JSON.stringify(typeof value === 'string' ? {error:value} : value));
    };
    const host = '127.0.0.1:' + server.address().port;
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','no-store');
    if (req.headers.host !== host) return send(403,'Use the address in the launcher.');
    try {
      const url = new URL(req.url, 'http://' + host);
      let path = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
      if (path === 'admin') {
        res.writeHead(302,{Location:'/admin/'});
        return res.end();
      }
      if (path === 'admin/') path = 'admin/index.html';
      if (path === 'visits' && req.method === 'POST') {
        if (req.headers.origin !== 'http://' + host) return send(403,'Invalid request origin.');
        const visit = JSON.parse(await body(req,256));
        if (!visitors.record(visit)) return send(400,'Invalid visit.');
        return send(200,{recorded:true});
      }
      if (!path.startsWith('admin/api/')) {
        if (req.method !== 'GET' || !(staticFiles.has(path) || mediaFile.test(path))) return send(404,'Page not found.');
        const local = realpathSync(join(root, path));
        if (!local.startsWith(resolve(root) + sep)) return send(403,'Unavailable.');
        const data = readFileSync(local);
        res.setHeader('X-Frame-Options', path.startsWith('admin/') ? 'DENY' : 'SAMEORIGIN');
        res.setHeader('Content-Type', types[extname(path).toLowerCase()]);
        return res.end(data);
      }

      if (req.headers['x-af-editor'] !== '1' ||
          (req.method !== 'GET' && req.headers.origin !== 'http://' + host)) return send(403,'Invalid request origin.');
      if (path === 'admin/api/login' && req.method === 'POST') {
        if (Date.now() < blockedUntil) return send(429,'Wait a minute before trying again.');
        const payload = JSON.parse(await body(req, 1024));
        if (payload.code !== code) {
          if (++failures >= 6) { blockedUntil = Date.now() + 60000; failures = 0; }
          return send(401,'Check the sign-in code in the launcher.');
        }
        failures = 0;
        session = randomBytes(32).toString('hex');
        expires = Date.now() + 8 * 3600000;
        res.setHeader('Set-Cookie','af_editor=' + session + '; Path=/admin/api/; SameSite=Strict; HttpOnly; Max-Age=28800');
        return send(200,{ok:true});
      }
      if (!session || Date.now() >= expires || !req.headers.cookie?.split('; ').includes('af_editor=' + session)) {
        return send(401, 'Sign in to edit the site.');
      }
      if (req.method === 'GET' && path === 'admin/api/visitors') return send(200,visitors.localReport());
      if (req.method === 'GET' && path === 'admin/api/sheets') return send(200,visitors.status());
      if (req.method === 'POST' && path === 'admin/api/sheets') {
        const input = JSON.parse(await body(req,4096));
        try { return send(200,await visitors.action(input)); }
        catch (error) { return send(400,error.message); }
      }
      if (req.method === 'POST' && path === 'admin/api/logout') {
        session = undefined;
        res.setHeader('Set-Cookie','af_editor=; Path=/admin/api/; SameSite=Strict; HttpOnly; Max-Age=0');
        return send(200,{ok:true});
      }
      if (req.method === 'GET' && path === 'admin/api/site') {
        const raw = readFileSync(file,'utf8');
        return send(200,{data:JSON.parse(raw), version:revision(raw), media:media()});
      }
      if (req.method === 'PUT' && path === 'admin/api/site') {
        const {data, version} = JSON.parse(await body(req, 1024 * 1024));
        const existing = readFileSync(file,'utf8');
        if (revision(existing) !== version) return send(409,'The site changed in another window. Refresh before editing again.');
        const error = validate(data,media());
        if (error) return send(400,error);
        const raw = JSON.stringify(data,null,2) + '\n';
        offlineCopy(localFile,raw);
        try {
          writeAtomically(file,raw);
        } catch (error) {
          offlineCopy(localFile,existing);
          throw error;
        }
        return send(200,{version:revision(raw)});
      }
      if (req.method === 'POST' && path === 'admin/api/photo') {
        const buffer = await body(req, 6 * 1024 * 1024);
        if (req.headers['content-type'] !== 'image/webp' || buffer.length < 30 ||
            buffer.toString('ascii',0,4) !== 'RIFF' || buffer.toString('ascii',8,15) !== 'WEBPVP8' ||
            buffer.readUInt32LE(4) !== buffer.length - 8) return send(400,'Choose a valid photo.');
        const name = mediaDir + 'upload-' + randomBytes(12).toString('hex') + '.webp';
        writeFileSync(join(root,name),buffer,{flag:'wx'});
        return send(201,{name});
      }
      if (req.method === 'DELETE' && path === 'admin/api/photo') {
        const {name} = JSON.parse(await body(req,1024));
        if (!isUpload.test(name) || !media().includes(name)) return send(400,'Only uploaded photos can be deleted.');
        if (readFileSync(file,'utf8').includes(name)) return send(409,'Replace this photo and save the site before deleting it.');
        unlinkSync(join(root,name));
        return send(200,{ok:true});
      }
      return send(404,'Unknown operation.');
    } catch (error) {
      if (error.code === 'ENOENT') return send(404,'File not found.');
      if (error instanceof RangeError) return send(413,'This file is too large.');
      if (error instanceof SyntaxError || error instanceof URIError) return send(400,'Invalid request.');
      console.error(error.message);
      return send(500,'The operation failed. Check the launcher for details.');
    }
  });
  return {server, code};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const {server, code} = createEditor();
  server.on('error',error => {
    console.error(error.code === 'EADDRINUSE' ? 'Port 4177 is in use. Close the other editor before restarting.' : error.message);
    process.exitCode = 1;
  });
  server.listen(4177,'127.0.0.1', () => {
    const url = 'http://127.0.0.1:4177/admin/';
    console.log('\n  AF Waterproofing   |   Website editor\n\n  ' + url + '\n\n  Sign-in code     ' + code +
      '\n\n  Keep this window open while editing. Close it to stop the editor.\n');
    if (process.argv.includes('--open') && process.platform === 'win32') {
      spawn('explorer.exe',[url],{windowsHide:true}).on('error',()=>console.log('Open the address above in your browser.'));
    }
  });
}
