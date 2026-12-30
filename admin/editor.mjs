import { schema, pages, validate } from './fields.mjs';
import { dashboard } from './dashboard.mjs';

const $ = selector => document.querySelector(selector);
const frame = $('#frame');
const library = $('#media');
const pageSelect = $('#page');
const workspace = $('#workspace');
let data, saved, media, version, chooseImage;
let section = 'hero', itemIndex = 0, page = 'home';
let mobile = window.innerWidth < 790;
let dirty = false, saving = false, noticeTimer;

function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(text, onClick, cls) {
  const node = element('button', text, cls);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}
function thumbnail(path) {
  const img = element('img');
  img.src = '../' + path.replace(/^\//,'');
  img.alt = '';
  return img;
}
function notify(text) {
  clearTimeout(noticeTimer);
  $('#notice').textContent = text;
  $('#notice').hidden = false;
  noticeTimer = setTimeout(() => $('#notice').hidden = true, 6000);
}

async function request(route, method = 'GET', value) {
  const upload = value instanceof Blob;
  let response;
  try {
    response = await fetch('api/' + route, {
      method, cache:'no-store',
      headers:{'X-AF-Editor':'1','Content-Type':upload ? 'image/webp' : 'application/json'},
      body:upload ? value : JSON.stringify(value)
    });
  } catch {
    throw new Error('Editor disconnected. Double-click Start Admin.cmd, then try again in this tab.');
  }
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Start the local editor from the website folder.');
  const result = await response.json();
  if (response.status === 401) {
    workspace.hidden = true;
    $('#hosted').hidden = true;
    $('#login').hidden = false;
    $('#signin').hidden = false;
    $('#code').focus();
  }
  if (!response.ok) throw new Error(result.error || 'Request failed.');
  return result;
}

function setStatus() {
  dirty = JSON.stringify(data) !== JSON.stringify(saved);
  $('#status').textContent = saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved locally';
  $('#status').classList.toggle('dirty',dirty);
  $('#reset').disabled = $('#save').disabled = !dirty || saving;
}
function update(scroll = false) {
  setStatus();
  renderPreview(scroll);
}

const openDashboard = dashboard({
  request,notify,isDirty:()=>dirty || saving,
  loadDraft(draft) {
    data = draft;
    setStatus();
    changePage();
  }
});

async function start() {
  const result = await request('site');
  media = result.media;
  if (!dirty) {
    saved = result.data;
    data = structuredClone(saved);
    version = result.version;
  }
  $('#signin').hidden = true;
  workspace.hidden = false;
  setStatus();
  changePage();
  await openDashboard();
}

$('#login').onsubmit = async event => {
  event.preventDefault();
  try {
    await request('login','POST',{code:$('#code').value.trim()});
    $('#code').value = '';
    $('#login-error').textContent = '';
    await start();
  } catch (error) { $('#login-error').textContent = error.message; }
};
$('#logout').onclick = async () => {
  if (dirty && !confirm('Discard unsaved changes and sign out?')) return;
  try {
    await request('logout','POST');
    dirty = false;
    location.reload();
  } catch (error) { notify(error.message); }
};
$('#reset').onclick = () => {
  if (!confirm('Discard all unsaved changes?')) return;
  data = structuredClone(saved);
  buildForm();
  update(true);
};
$('#save').onclick = async () => {
  const error = validate(data,media);
  if (error) return notify(error);
  saving = true;
  setStatus();
  const snapshot = structuredClone(data);
  try {
    const result = await request('site','PUT',{data:snapshot,version});
    version = result.version;
    saved = snapshot;
    notify('Saved to this computer. Use “View saved page” to check the result.');
  } catch (error) { notify(error.message); }
  finally { saving = false; setStatus(); }
};
window.addEventListener('beforeunload', event => {
  if (dirty) { event.preventDefault(); event.returnValue = true; }
});

// Scale a real page at desktop or phone width instead of squeezing a desktop layout.
function scaleFrame() {
  const stage = $('#stage');
  if (!stage.clientWidth) return;
  const width = mobile ? 390 : 1280;
  const scale = Math.min(1,stage.clientWidth / width);
  $('#screen').style.width = width * scale + 'px';
  frame.style.width = width + 'px';
  frame.style.height = Math.ceil(stage.clientHeight / scale) + 'px';
  frame.style.transform = 'scale(' + scale + ')';
}
new ResizeObserver(scaleFrame).observe($('#stage'));
function setDevice(phone) {
  mobile = phone;
  $('#phone').setAttribute('aria-pressed',String(phone));
  $('#desktop').setAttribute('aria-pressed',String(!phone));
  scaleFrame();
}
$('#phone').onclick = () => setDevice(true);
$('#desktop').onclick = () => setDevice(false);
$('#open-preview').onclick = () => {
  workspace.classList.add('previewing');
  scaleFrame();
  renderPreview(true);
};
$('#close-preview').onclick = () => workspace.classList.remove('previewing');

const targets = {
  home:{services:'#services',approach:'main .split',projects:'#projects'},
  about:{approach:'main .split:last-child'},projects:{items:'.project'},services:{items:'.service'},
  process:{steps:'.steps li',guide:'.demo-link'},contact:{form:'#inspection'},
  guide:{slab:'article',wall:'article:last-child'},
  site:{contact:'.site-footer',footer:'.site-footer',banner:'.contact-band',numbers:'.metrics'}
};
function renderPreview(scroll) {
  const win = frame.contentWindow;
  if (!win?.afPreview || !data) return;
  win.afPreview(data);
  const doc = frame.contentDocument;
  if (page === 'home' && section === 'slides') {
    const slides = doc.querySelectorAll('.slide');
    const index = Math.min(itemIndex,slides.length - 1);
    slides.forEach((slide,i) => slide.classList.toggle('active',i === index));
    doc.querySelector('.position').textContent = String(index + 1).padStart(2,'0');
    doc.querySelector('.slider-controls').style.setProperty('--progress',100 * (index + 1) / slides.length + '%');
  }
  if (scroll) {
    const selector = targets[page]?.[section];
    const nodes = selector && doc.querySelectorAll(selector);
    if (nodes?.length) (nodes[itemIndex] || nodes[0]).scrollIntoView({behavior:'instant',block:'center'});
    else win.scrollTo({top:0,behavior:'instant'});
  }
}
frame.addEventListener('load',async () => {
  const win = frame.contentWindow;
  await win.afReady;
  if (win !== frame.contentWindow || !win.afPreview) return;
  const doc = frame.contentDocument;
  doc.addEventListener('click', event => {
    if (event.target.closest('a,button')) event.preventDefault();
    event.stopPropagation();
  },true);
  doc.addEventListener('submit', event => event.preventDefault(),true);
  renderPreview(true);
});

function changePage() {
  page = pageSelect.value;
  section = schema.find(f => f.name === page).fields[0].name;
  itemIndex = 0;
  frame.src = $('#visit').href = '../' + pages[page];
  buildForm();
  $('aside').scrollTop = 0;
  workspace.classList.remove('previewing');
  setDevice(mobile);
}
schema.forEach(f => pageSelect.add(new Option(f.label,f.name)));
pageSelect.onchange = changePage;

function control(record, field, owner) {
  const key = field.name;
  if (field.fields) {
    const box = element('fieldset', '', 'controls');
    box.append(element('legend', field.label));
    for (const sub of field.fields) box.append(control(record[key],sub));
    return box;
  }
  if (field.type === 'image') {
    const box = element('div',field.label,'photo-field');
    const row = element('div','','photo-choice');
    function paint() {
      row.replaceChildren();
      if (record[key]) row.append(thumbnail(record[key]));
      row.append(button(record[key] ? 'Change photo' : 'Choose photo', () => showMedia(set)));
      if (!field.required && record[key]) row.append(button('Remove',()=>set(''),'danger'));
    }
    function set(path) {
      record[key] = path;
      paint();
      refreshSummary(owner,record);
      update();
    }
    paint();
    box.append(row);
    if (field.description) box.append(element('span',field.description,'hint'));
    return box;
  }
  const label = element('label',field.label);
  const input = element(field.type === 'text' ? 'textarea' : 'input');
  if (field.type === 'boolean') {
    input.type = 'checkbox';
    input.checked = !!record[key];
    label.prepend(input);
  } else {
    if (field.type === 'number') {input.type='number';input.min=0;input.max=3;}
    if (field.type === 'color') input.type='color';
    if (key === 'email') input.type='email';
    input.value = record[key] ?? field.default ?? '';
    if (field.type === 'text') input.rows = 4;
    input.required = field.required;
    if (key === 'id' && record.id) input.readOnly = true;
    label.append(input);
  }
  input.name = key;
  if (field.description) label.append(element('span',field.description,'hint'));
  input.addEventListener('input', () => {
    record[key] = input.type === 'checkbox' ? input.checked : input.type === 'number' ? Number(input.value) : input.value;
    refreshSummary(owner,record);
    update();
  });
  return label;
}

function refreshSummary(summary, item) {
  if (!summary) return;
  summary.replaceChildren();
  if (item.image) summary.append(thumbnail(item.image));
  summary.append(element('span',item.title || item.alt || 'New item'));
}
function entries(field,record,heading) {
  const items = record[field.name];
  const list = element('div','','controls entries');
  function paint(expanded) {
    heading.textContent = field.label + ' (' + items.length + ')';
    list.replaceChildren();
    items.forEach((item, i) => {
      const detail = element('details');
      const summary = element('summary');
      refreshSummary(summary,item);
      const controls = element('div','','controls');
      const actions = element('div','','actions');
      const move = step => {
        items.splice(i,1);
        items.splice(i+step,0,item);
        paint(i+step);
        update(true);
      };
      const up = button('Move up',()=>move(-1));
      const down = button('Move down',()=>move(1));
      up.disabled = i === 0;
      down.disabled = i === items.length-1;
      const remove = button('Remove',()=>{
        if (!confirm('Remove this item from the page? Its photo stays in the library.')) return;
        items.splice(i,1);
        paint();
        itemIndex = 0;
        update(true);
      },'danger');
      remove.disabled = items.length === 1;
      actions.append(up,down,remove);
      controls.append(actions);
      field.fields.forEach(sub=>controls.append(control(item,sub,summary)));
      detail.append(summary,controls);
      detail.open = i === expanded;
      detail.ontoggle = () => {
        if (!detail.open || !detail.isConnected) return;
        for (const other of list.children) if (other !== detail) other.open = false;
        itemIndex = i;
        section = field.name;
        renderPreview(true);
        summary.scrollIntoView({block:'nearest'});
      };
      list.append(detail);
    });
    const add = button('＋ Add ' + ({steps:'step',slides:'slide',items:page === 'services'?'service':'project'}[field.name]),()=>{
      const row = {};
      for (const f of field.fields) row[f.name] = f.default ?? '';
      if ('id' in row) row.id = (page === 'services' ? 'service-' : 'project-') + crypto.randomUUID().slice(0,8);
      items.push(row);
      itemIndex = items.length - 1;
      paint(itemIndex);
      update(true);
      list.querySelector('details[open] input')?.focus();
    });
    list.append(add);
  }
  paint();
  return list;
}

function buildForm() {
  const record = data[page];
  const fields = $('#fields');
  fields.replaceChildren();
  for (const group of schema.find(f=>f.name===page).fields) {
    const detail = element('details');
    const summary = element('summary',group.label + (group.list ? ' (' + record[group.name].length + ')' : ''));
    detail.append(summary);
    if (group.list) detail.append(entries(group,record,summary));
    else {
      const controls = element('div','','controls');
      group.fields.forEach(field=>controls.append(control(record[group.name],field)));
      detail.append(controls);
    }
    detail.open = section === group.name;
    detail.ontoggle = () => {
      if (!detail.open || !detail.isConnected) return;
      for (const other of fields.children) if (other !== detail) other.open = false;
      section = group.name;
      itemIndex = 0;
      renderPreview(true);
      summary.scrollIntoView({block:'nearest'});
    };
    fields.append(detail);
  }
}

function showMedia(choose) {
  chooseImage = choose;
  $('#search').value = '';
  mediaNote('Upload a JPG, PNG, WebP or AVIF image. Photos are saved locally as WebP.');
  displayPhotos();
  library.showModal();
}
function mediaNote(message) {
  $('#media-message').textContent = message;
}
function displayPhotos() {
  const query = $('#search').value.trim().toLowerCase();
  const grid = $('#photos');
  grid.replaceChildren();
  for (const path of media.filter(name => name.toLowerCase().includes(query))) {
    const name = path.split('/').pop();
    const card = element('div');
    const tile = button('',()=>{
      chooseImage(path);
      library.close();
    },'tile');
    tile.append(thumbnail(path),element('span',name));
    tile.title = name;
    card.append(tile);
    if (name.startsWith('upload-') && !JSON.stringify(data).includes(path) && !JSON.stringify(saved).includes(path)) {
      card.append(button('Delete upload',async()=>{
        if (!confirm('Delete this unused upload from this computer?')) return;
        try {
          await request('photo','DELETE',{name:path});
          media = media.filter(file=>file!==path);
          displayPhotos();
        } catch (error) { mediaNote(error.message); }
      },'danger'));
    }
    grid.append(card);
  }
  if (!grid.children.length) grid.append(element('p','No matching photos.'));
}
$('#search').oninput = displayPhotos;
$('#close-library').onclick = () => library.close();
$('#upload-btn').onclick = () => $('#upload').click();
$('#upload').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (!['image/jpeg','image/webp','image/png','image/avif'].includes(file.type) || file.size > 20 * 1024 * 1024) {
    return mediaNote('Choose a JPG, PNG, WebP or AVIF image under 20 MB.');
  }
  const select = chooseImage;
  $('#upload-btn').disabled = true;
  mediaNote('Preparing photo…');
  try {
    const bitmap = await createImageBitmap(file);
    const ratio = Math.min(1,2048/Math.max(bitmap.width,bitmap.height));
    const canvas = element('canvas');
    canvas.width = Math.max(1,Math.round(bitmap.width*ratio));
    canvas.height = Math.max(1,Math.round(bitmap.height*ratio));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    const photo = await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.86));
    if (photo?.type !== 'image/webp') throw new Error('Use a browser with WebP support to upload photos.');
    const {name} = await request('photo','POST',photo);
    media.unshift(name);
    if (library.open && select === chooseImage) {
      select(name);
      library.close();
    }
  } catch (error) { mediaNote(error.message); }
  finally { $('#upload-btn').disabled = false; }
};

if (location.hostname === '127.0.0.1') {
  $('#hosted').hidden = true;
  start().catch(error => {
    $('#login').hidden = false;
    if (error.message !== 'Sign in to edit the site.') {
      $('#login-error').textContent = error.message;
    }
  });
}
