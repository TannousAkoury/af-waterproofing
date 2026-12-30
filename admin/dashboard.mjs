const $ = selector => document.querySelector(selector);
const names = {home:'Home',about:'About us',services:'Services',process:'Our process',projects:'Projects',contact:'Contact',guide:'3D guide'};
const count = value => value.toLocaleString('en');
const clock = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',hour:'2-digit',minute:'2-digit',second:'2-digit'});

function draw(report) {
  for (const metric of ['active','today','views']) $('#'+metric).textContent = count(report[metric]);
  $('#traffic-rows').replaceChildren();
  for (const item of report.pages.sort((a,b)=>b.active-a.active || b.views-a.views)) {
    const tr = $('#traffic-rows').insertRow();
    tr.insertCell().textContent = names[item.page];
    tr.insertCell().textContent = count(item.active);
    tr.insertCell().textContent = count(item.views);
    if (item.active) tr.className = 'present';
  }
  const chart = $('#chart');
  chart.replaceChildren();
  const max = Math.max(1,...report.days.map(d=>d.visitors));
  report.days.forEach(({date,visitors},i)=>{
    const day = String(date);
    const label = day.slice(6)+'/'+day.slice(4,6);
    const col = document.createElement('div');
    col.setAttribute('role','listitem');
    col.title = label+' · '+count(visitors)+' visitors';
    const value = document.createElement('b');
    value.textContent = count(visitors);
    const bar = document.createElement('span');
    bar.style.height = (visitors / max * 78)+'%';
    if (visitors) bar.className = 'bar';
    const caption = document.createElement('small');
    caption.textContent = i===6 ? 'Today' : label;
    col.append(value,bar,caption);
    chart.append(col);
  });
}

export function dashboard({request,loadDraft,isDirty,notify}) {
  let view,connected=false,revision=0,busy=false;
  const source = $('#source');
  const sheets = input => request('sheets','POST',input);
  function connection(book) {
    connected = Boolean(book);
    $('#setup').hidden = connected;
    $('#connected').hidden = !connected;
    $('#connection-status').textContent = connected ? 'Connected' : 'Not connected';
    $('#connection-status').classList.toggle('linked',connected);
    $('#sheet-link').href = connected ? 'https://docs.google.com/spreadsheets/d/'+book+'/edit' : '';
    source.options[1].disabled = !connected;
    source.value = connected ? 'sheets' : 'local';
    $('#sheets-link').textContent = connected ? 'Manage Google Sheets →' : 'Connect Google Sheets →';
  }

  async function refresh() {
    if (view !== 'visitors' || $('#workspace').hidden || document.hidden || $('#refresh').disabled) return;
    const current = ++revision;
    const local = source.value === 'local';
    $('#local-info').hidden = !local;
    $('#remote-info').hidden = local;
    $('#refresh').disabled = true;
    $('#last-update').textContent = 'Updating…';
    try {
      const result = local ? await request('visitors') : (await sheets({action:'report'})).report;
      if (revision !== current) return;
      draw(result);
      $('#report').hidden = false;
      $('#report-error').textContent = '';
      $('#last-update').textContent = 'Updated '+clock.format(result.at)+' Beirut · Refreshes every 20 seconds';
    } catch (error) {
      if (revision !== current) return;
      $('#report').hidden = true;
      $('#report-error').textContent = error.message;
      $('#last-update').textContent = 'Data unavailable';
    } finally {
      if (revision === current) $('#refresh').disabled = false;
    }
  }

  function open() {
    if ($('#workspace').hidden) return;
    revision++;
    view = ['#visitors','#sheets'].includes(location.hash) ? location.hash.slice(1) : 'editor';
    for (const id of ['editor','visitors','sheets']) $('#'+id).hidden = id!==view;
    for (const link of document.querySelectorAll('.section-nav a')) {
      if (link.hash === '#'+view) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    for (const id of ['save','reset','status']) $('#'+id).hidden = view!=='editor';
    $('#report').hidden = true;
    $('#report-error').textContent = '';
    $('#refresh').disabled = false;
    if (view === 'visitors') refresh();
  }
  window.addEventListener('hashchange',open);
  source.onchange = open;
  $('#refresh').onclick = refresh;
  $('#show-remote').onclick = () => { source.value = 'sheets'; };
  document.addEventListener('visibilitychange',refresh);
  setInterval(refresh,20000);

  function message(text,error=false) {
    const result = $('#sheet-result');
    result.hidden = !text;
    result.textContent = text;
    result.classList.toggle('error',error);
    if (view === 'sheets') $('#sheets').scrollTop = 0;
    else if (text) notify(text);
  }
  $('#copy-script').onclick = async () => {
    const script = $('#script-text');
    try {
      await navigator.clipboard.writeText(script.value);
      message('Script copied. Paste it into Code.gs in the Apps Script editor.');
    } catch {
      script.hidden = false;
      script.select();
      message('Select the script and copy it into Code.gs.');
    }
  };

  async function perform(input) {
    if (busy) return;
    busy = true;
    const buttons = document.querySelectorAll('#sheets button');
    buttons.forEach(b=>b.disabled=true);
    message('Contacting Google Sheets…');
    try {
      const result = await sheets(input);
      switch (input.action) {
        case 'connect':
          connection(result.book);
          $('#connect').reset();
          message('Connected. Choose “Send saved content” to fill the spreadsheet.');
          break;
        case 'disconnect':
          connection('');
          message('Disconnected locally. The spreadsheet is unchanged.');
          break;
        case 'upload':
          message('Saved '+result.saved+' fields in AF Content.');
          break;
        case 'download':
          if (isDirty()) throw new Error('Save or discard your changes before loading a draft.');
          loadDraft(result.data);
          message('');
          location.hash = 'editor';
          notify('Loaded the spreadsheet as a draft. Review before saving.');
          break;
      }
    } catch (error) { message(error.message,true); }
    finally { busy = false; buttons.forEach(b=>b.disabled=false); }
  }
  $('#connect').onsubmit = event => {
    event.preventDefault();
    perform({action:'connect',url:$('#web-app').value.trim(),key:$('#sheet-key').value.trim()});
  };
  $('#disconnect').onclick = () => {
    if (confirm('Remove this computer’s connection and the local tracking address? Any previously deployed site keeps reporting until you publish again or disable the web app.')) perform({action:'disconnect'});
  };
  $('#upload-site').onclick = () => {
    if (isDirty()) return message('Save or discard the editor changes first.',true);
    if (confirm('Replace the AF Content tab with the website saved on this computer?')) perform({action:'upload'});
  };
  $('#download-site').onclick = () => {
    if (isDirty()) return message('Save or discard the editor changes first.',true);
    perform({action:'download'});
  };
  return async () => {
    try {
      const state = await request('sheets');
      $('#script-text').value = state.script;
      connection(state.book);
    } catch (error) { message(error.message,true); }
    open();
  };
}
