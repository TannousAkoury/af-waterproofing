import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {fileURLToPath} from 'node:url';
import {createVisitorStore,contentRows,fromRows} from './visitor-store.mjs';
import {createEditor} from './server.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const media = () => readdirSync(root+'assets/web').map(p=>'assets/web/'+p);
const visitor = 'v'+'a'.repeat(32);
const visit = {action:'visit',visitor,type:'view',page:'home'};
const t = Date.UTC(2026,11,30,12);

test('visible browsers expire after 120s, repeat visits count as views and pulses do not',()=>{
  const store = createVisitorStore(root,media);
  assert.equal(store.record({...visit,page:'admin'},t),false);
  assert.equal(store.record({...visit,visitor:'=1+1'},t),false);
  store.record(visit,t);
  store.record({...visit,page:'projects'},t+1000);
  store.record({...visit,type:'pulse',page:'projects'},t+42000);
  const report = store.localReport(t+43000);
  assert.equal(report.active,1);
  assert.equal(report.today,1);
  assert.equal(report.views,2);
  assert.equal(report.pages.find(p=>p.page==='projects').active,1);
  assert.equal(store.localReport(t+162000).active,0);
  assert.equal(store.localReport(t+162000).views,2);
  const midnight = store.localReport(Date.UTC(2026,11,30,22));
  assert.equal(midnight.today,0);
  assert.equal(midnight.days[5].visitors,1);
  assert.equal(store.localReport(t+7*86400000).days[0].visitors,0);
});

test('content round trip keeps types, IDs and photo references and rejects bad drafts',()=>{
  const original = JSON.parse(readFileSync(root+'content/site.json','utf8'));
  const rows = contentRows(original);
  assert.deepEqual(JSON.parse(JSON.stringify(fromRows(rows,media()))),original);
  assert.throws(()=>fromRows([...rows,['__proto__','x','invalid','string']],media()));
  assert.throws(()=>fromRows([...rows,rows[0]],media()));
  assert.throws(()=>fromRows(rows,[]),/image/);
  rows.find(row=>row[1]==='hero.primary.link')[2] = 'javascript:alert(1)';
  assert.throws(()=>fromRows(rows,media()),/link/);
});

test('local traffic endpoints separate public check-ins from private reports',async t=>{
  const {server} = createEditor(root);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin = 'http://127.0.0.1:'+server.address().port;
  const post = from => fetch(origin+'/visits',{method:'POST',headers:{origin:from},body:JSON.stringify(visit)});
  assert.equal((await post('https://example.com')).status,403);
  assert.equal((await post(origin)).status,200);
  for (const name of ['visitors','sheets']) {
    const res = await fetch(origin+'/admin/api/'+name,{headers:{'X-AF-Editor':'1'}});
    assert.equal(res.status,401);
  }
  assert.equal((await fetch(origin+'/admin/sheets.js')).status,404);
});

// Minimal in-memory Apps Script doubles exercise the actual doPost handler offline.
function spreadsheet() {
  const key = 'a'.repeat(64);
  const tabs = {};
  for (const name of ['AF Visits','AF Content']) {
    const rows = [[]];
    tabs[name] = {
      rows, getLastRow:()=>rows.length, getMaxRows:()=>1000,
      deleteRows:(start,n)=>rows.splice(start-1,n),
      getRange(start,col,size) {
        return {
          setNumberFormat(){return this;},
          setValues(values){
            values.forEach((row,i)=>{
              rows[start-1+i]=row.map(v=>typeof v==='string' ? v.replace(/^'/,'') : v);
            });
          },
          getValues(){return rows.slice(start-1,start-1+size).map(r=>[...r]);},
          clearContent(){rows.splice(start-1,size);}
        };
      }
    };
  }
  const book = {getId:()=>'samplePrivateSheet',getSheetByName:name=>tabs[name]};
  const env = {
    SpreadsheetApp:{openById:()=>book,flush(){}},
    LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
    Utilities:{formatDate:()=> '20261230'},
    PropertiesService:{getScriptProperties:()=>({getProperty:name=>name==='key'?key:book.getId()})},
    ContentService:{createTextOutput:text=>({setMimeType:()=>text}),MimeType:{JSON:'json'}}
  };
  runInNewContext(readFileSync(root+'admin/sheets.js','utf8'),env);
  const post = data => JSON.parse(env.doPost({postData:{contents:JSON.stringify(data)}}));
  return {post,key,tabs};
}

test('Apps Script public calls cannot read reports or read or replace content',()=>{
  const {post,key,tabs} = spreadsheet();
  for (const action of ['report','upload','download','connect']) assert.ok(post({action}).error);
  assert.ok(post({...visit,page:'=TODAY()'}).error);
  assert.ok(post(visit).recorded);
  assert.ok(post({...visit,type:'pulse'}).recorded);
  assert.equal(tabs['AF Visits'].rows.length,2);
  const {report} = post({action:'report',key});
  assert.equal(report.active,1);
  assert.equal(report.views,1);
  assert.equal(report.today,1);
  const rows = contentRows(JSON.parse(readFileSync(root+'content/site.json','utf8')));
  rows[0][2] = '=not_a_formula';
  assert.equal(post({action:'upload',rows,key}).saved,rows.length);
  assert.deepEqual(post({action:'download',key}).rows,rows);
});
