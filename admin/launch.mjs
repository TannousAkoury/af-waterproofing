// Keep the local editor independent of the window displaying its sign-in code.
import {spawn} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {readFileSync, unlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {createEditor} from './server.mjs';

const url = 'http://127.0.0.1:4177/admin/';
const script = fileURLToPath(import.meta.url);
const project = createHash('sha256').update(script).digest('hex').slice(0,20);
// The code stays in the user's temporary folder, outside the website and Git.
const state = join(tmpdir(), 'af-editor-' + project + '.json');
function readState() {
  try { return JSON.parse(readFileSync(state,'utf8')); }
  catch { return null; }
}

function serve() {
  const {server,code} = createEditor();
  const id = randomBytes(16).toString('hex');
  let lastVisit = Date.now();
  server.prependListener('request', (req,res) => {
    if (req.url === '/admin/') res.setHeader('X-AF-Instance',id);
    if (req.url.startsWith('/admin/')) lastVisit = Date.now();
  });
  server.listen(4177,'127.0.0.1',() => {
    writeFileSync(state,JSON.stringify({id,code}),{mode:0o600});
    process.on('exit',() => {
      if (readState()?.id === id) unlinkSync(state);
    });
    // Stop Admin removes this instance's file. Also end unused sessions.
    const timer = setInterval(() => {
      if (readState()?.id === id && Date.now() - lastVisit < 8 * 3600000) return;
      clearInterval(timer);
      server.close();
    },1500);
  });
}

async function runningEditor() {
  let response;
  try {
    response = await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(1500)});
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') return null;
    throw new Error('Cannot reach the local editor on port 4177.');
  }
  await response.body?.cancel();
  const current = readState();
  if (!response.ok || !current?.id || response.headers.get('x-af-instance') !== current.id) {
    throw new Error('Port 4177 is in use by another program or website folder. Close it and try again.');
  }
  return current;
}

async function launch() {
  let current = await runningEditor();
  if (process.argv.includes('--stop')) {
    if (current) {
      unlinkSync(state);
      await delay(1700);
    }
    return;
  }
  if (!current) {
    const worker = spawn(process.execPath,[script,'--worker'],{
      detached:true, windowsHide:true, stdio:'ignore'
    });
    worker.unref();
    for (let i = 0; i < 50 && !current; i++) {
      await delay(100);
      current = await runningEditor();
    }
    if (!current) throw new Error('Could not start the editor. Run node admin/server.mjs to see the error.');
  }
  console.log('\n  AF Waterproofing   |   Website editor\n\n  ' + url +
    '\n\n  Sign-in code     ' + current.code +
    '\n\n  You can close this window. Start Admin shows the code again.' +
    '\n  Double-click Stop Admin when you finish editing.\n');
  if (process.argv.includes('--open') && process.platform === 'win32') {
    spawn('explorer.exe',[url],{windowsHide:true}).on('error',()=>console.log('Open the address above in your browser.'));
  }
}

if (process.argv.includes('--worker')) serve();
else launch().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
