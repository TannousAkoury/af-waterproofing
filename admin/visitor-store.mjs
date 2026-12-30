import {createHash} from 'node:crypto';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';
import {readFileSync,writeFileSync,unlinkSync,mkdirSync,renameSync} from 'node:fs';
import stats from './sheets.js';
import {validate} from './fields.mjs';

const beirut = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Beirut'});
const dayAt = now => Number(beirut.format(now).replaceAll('-',''));
const endpoint = /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]{12,}\/exec$/;

export function contentRows(data) {
  const rows = [];
  function walk(page,path,value) {
    if (value && typeof value === 'object') {
      for (const [name,child] of Object.entries(value)) walk(page,[...path,name],child);
    } else rows.push([page,path.join('.'),String(value),typeof value]);
  }
  for (const [name,value] of Object.entries(data)) walk(name,[],value);
  return rows;
}

export function fromRows(rows,media) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Send your saved content to the sheet first.');
  const data = Object.create(null);
  for (const [page,path,value,type] of rows) {
    const fields = [page,...String(path).split('.')];
    const invalid = new Error('Invalid field in AF Content. Check the page, field and type columns.');
    if (fields.length > 10) throw invalid;
    let node = data;
    for (const [i,key] of fields.entries()) {
      if (typeof key !== 'string' || !/^(?:[A-Za-z][A-Za-z0-9]*|0|[1-9]\d{0,3})$/.test(key) ||
          ['constructor','prototype','length'].includes(key) || Array.isArray(node) !== /^\d+$/.test(key)) throw invalid;
      if (i < fields.length-1) {
        node[key] ??= /^\d+$/.test(fields[i+1]) ? [] : Object.create(null);
        node = node[key];
        if (typeof node !== 'object') throw invalid;
      } else {
        if (Object.hasOwn(node,key)) throw invalid;
        if (type === 'string') node[key] = String(value);
        else if (type === 'number' && /^\d+$/.test(value)) node[key] = Number(value);
        else if (type === 'boolean' && /^(true|false)$/i.test(value)) node[key] = String(value).toLowerCase()==='true';
        else throw invalid;
      }
    }
  }
  const error = validate(data,media);
  if (error) throw new Error(error);
  return data;
}

async function google(config,action,payload = {}) {
  if (!config) throw new Error('Connect Google Sheets first.');
  if (!endpoint.test(config.url) || !/^[a-f0-9]{64}$/.test(config.key)) throw new Error('Check the web app URL and private key.');
  let result;
  try {
    const signal = AbortSignal.timeout(25000);
    let response = await fetch(config.url,{method:'POST',redirect:'manual',signal,
      body:JSON.stringify({action,key:config.key,...payload})});
    // Apps Script ContentService sends its output through a one-time Google URL.
    // Never forward the POST body or credential across a redirect.
    if ([302,303].includes(response.status)) {
      const url = new URL(response.headers.get('location'));
      if (url.origin !== 'https://script.googleusercontent.com') throw new Error();
      response = await fetch(url,{redirect:'error',signal});
    }
    if (!response.ok) throw new Error();
    result = await response.json();
    if (!result || typeof result !== 'object') throw new Error();
  } catch {
    throw new Error('Could not reach Google Sheets. Check your connection, web app URL and deployment access.');
  }
  if (result.error) throw new Error(result.error);
  return result;
}

export function createVisitorStore(root,media,options = {}) {
  const local = [];
  const dir = options.settingsDir || join(process.env.LOCALAPPDATA || homedir(),'AF-Waterproofing');
  const name = createHash('sha256').update(resolve(root)).digest('hex').slice(0,20);
  const settings = join(dir,name+'.json');
  const target = join(root,'content/visitors.json');
  const request = options.request || google;
  let config;
  try { config = JSON.parse(readFileSync(settings,'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  function publishTarget(url) {
    // Only the public collector address belongs in the website folder.
    writeFileSync(target+'.tmp',JSON.stringify({url},null,2)+'\n');
    renameSync(target+'.tmp',target);
  }
  function prune(now) {
    const day = dayAt(now);
    const first = stats.weekDays(day)[0];
    while (local.length && local[0][0] < first) local.shift();
    return day;
  }
  return {
    record(event,now=Date.now()) {
      if (!event || !stats.visitValid(event)) return false;
      const day = prune(now);
      stats.updateVisits(local,event,now,day);
      return true;
    },
    localReport(now=Date.now()) {
      return stats.visitorReport(local,now,prune(now));
    },
    status() {
      return {book:config?.book || '',script:readFileSync(join(root,'admin/sheets.js'),'utf8')};
    },
    async action(input) {
      switch (input.action) {
        case 'connect': {
          const next = {url:input.url,key:input.key};
          const {book} = await request(next,'connect');
          if (typeof book !== 'string' || !/^[A-Za-z0-9_-]{12,}$/.test(book)) throw new Error('Run setup in your Google Sheet.');
          next.book = book;
          mkdirSync(dir,{recursive:true,mode:0o700});
          writeFileSync(settings+'.tmp',JSON.stringify(next),{mode:0o600});
          renameSync(settings+'.tmp',settings);
          config = next;
          publishTarget(next.url);
          return {book};
        }
        case 'disconnect':
          publishTarget('');
          if (config) unlinkSync(settings);
          config = undefined;
          return {book:''};
        case 'report': {
          const {report} = await request(config,'report');
          if (!report?.pages || !report.days) throw new Error('No visitor report returned by Google Sheets.');
          return {report};
        }
        case 'upload': {
          const data = JSON.parse(readFileSync(join(root,'content/site.json'),'utf8'));
          const rows = contentRows(data);
          const {saved} = await request(config,'upload',{rows});
          if (saved !== rows.length) throw new Error('Google Sheets did not confirm the save.');
          return {saved};
        }
        case 'download': {
          const {rows} = await request(config,'download');
          return {data:fromRows(rows,media())};
        }
        default: throw new Error('Unknown Sheets operation.');
      }
    }
  };
}
