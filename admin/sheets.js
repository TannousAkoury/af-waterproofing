// AF Waterproofing • Google Sheets bridge. Paste the entire file into a bound
// Apps Script project in an empty private spreadsheet. Run setup once as owner.
const AF_PAGES = ['home','about','services','process','projects','contact','guide'];
const AF_VISITS = ['Beirut day','Daily browser','Last page','Last seen (ms)', ...AF_PAGES];
const AF_CONTENT = ['Page','Field','Value','Type'];

function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('key') || (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g,'');
  props.setProperties({key:key, book:book.getId()});
  for (const [name,header] of [['AF Visits',AF_VISITS],['AF Content',AF_CONTENT]]) {
    const sheet = book.getSheetByName(name) || book.insertSheet(name);
    if (!sheet.getLastRow()) {
      sheet.getRange(1,1,1,header.length).setValues([header])
        .setBackground('#10233e').setFontColor('white').setFontWeight('bold');
      sheet.setFrozenRows(1);
      sheet.setColumnWidth(2,310);
      if (name === 'AF Content') sheet.setColumnWidth(3,520);
    }
  }
  SpreadsheetApp.getUi().alert('Keep this key private. Paste it into the Google Sheets tab of your local editor.\n\n'+key);
}

function visitValid(event) {
  return typeof event.visitor === 'string' && /^v[a-f0-9]{32}$/.test(event.visitor)
    && AF_PAGES.includes(event.page) && ['view','pulse'].includes(event.type);
}

// One row per browser per Beirut day. The server sets all timestamps and counts.
// The local preview and Apps Script both use these functions.
function updateVisits(rows,event,now,day) {
  let i = rows.length - 1;
  for (; i >= 0 && rows[i][0] === day; i--) {
    if (rows[i][1] === event.visitor) break;
  }
  if (i < 0 || rows[i][0] !== day) {
    i = rows.length;
    rows.push([day,event.visitor,event.page,now,...AF_PAGES.map(() => 0)]);
  }
  const row = rows[i];
  row[2] = event.page;
  row[3] = now;
  if (event.type === 'view') row[4 + AF_PAGES.indexOf(event.page)]++;
  return i;
}

function weekDays(day) {
  const date = new Date(Date.UTC(Math.floor(day/10000), Math.floor(day/100)%100-1, day%100));
  return Array.from({length:7},(_,i) => Number(new Date(date.getTime()-(6-i)*86400000)
    .toISOString().slice(0,10).replace(/-/g,'')));
}

function visitorReport(rows,now,day) {
  const days = weekDays(day).map(date => ({date,visitors:0}));
  const pages = AF_PAGES.map(page => ({page,active:0,views:0}));
  let active = 0, views = 0;
  for (const row of rows) {
    const bucket = days.find(d => d.date === row[0]);
    if (bucket) bucket.visitors++;
    if (row[0] !== day) continue;
    if (now-row[3] < 120000 && now >= row[3]) {
      active++;
      pages[AF_PAGES.indexOf(row[2])].active++;
    }
    pages.forEach((page,i) => {
      page.views += row[i+4];
      views += row[i+4];
    });
  }
  return {at:now,active,views,today:days[6].visitors,days,pages};
}

function readTable(sheet,width) {
  const n = sheet.getLastRow()-1;
  return n > 0 ? sheet.getRange(2,1,n,width).getValues() : [];
}

function growTable(sheet,size) {
  const max = sheet.getMaxRows();
  if (size > max) sheet.insertRowsAfter(max,size-max);
}

function handleRequest(event) {
  const props = PropertiesService.getScriptProperties();
  const isVisit = event.action === 'visit';
  if (isVisit) {
    if (!visitValid(event)) return {error:'Invalid visit.'};
  } else if (!event.key || event.key !== props.getProperty('key')) {
    return {error:'Check the connection key.'};
  }
  const book = SpreadsheetApp.openById(props.getProperty('book'));
  const traffic = book.getSheetByName('AF Visits');
  const content = book.getSheetByName('AF Content');
  if (!traffic || !content) return {error:'Run setup in your spreadsheet first.'};
  if (event.action === 'connect') return {book:book.getId()};
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (isVisit || event.action === 'report') {
      const now = Date.now();
      const day = Number(Utilities.formatDate(new Date(now),'Asia/Beirut','yyyyMMdd'));
      const rows = readTable(traffic, AF_VISITS.length);
      // Rows are chronological. Keep only the current seven calendar days.
      const oldest = weekDays(day)[0];
      let count = 0;
      while (count < rows.length && rows[count][0] < oldest) count++;
      if (count) {
        traffic.deleteRows(2,count);
        rows.splice(0,count);
      }
      if (!isVisit) return {report:visitorReport(rows,now,day)};
      const index = updateVisits(rows,event,now,day);
      growTable(traffic,index+2);
      traffic.getRange(index+2,1,1,AF_VISITS.length).setValues([rows[index]]);
      return {recorded:true};
    }
    if (event.action === 'upload') {
      if (!Array.isArray(event.rows) || !event.rows.length) return {error:'No content supplied.'};
      // Write content as plain text, including values starting with a formula sign.
      const rows = event.rows.map(row => row.map(cell => /^[=+\-@']/.test(cell) ? "'"+cell : cell));
      const old = content.getLastRow()-1;
      growTable(content,rows.length+1);
      content.getRange(2,1,rows.length,4).setNumberFormat('@').setValues(rows);
      if (old > rows.length) content.getRange(rows.length+2,1,old-rows.length,4).clearContent();
      return {saved:rows.length};
    }
    if (event.action === 'download') return {rows:readTable(content,4)};
    return {error:'Unknown request.'};
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}

function doPost(e) {
  let result;
  try {
    const body = e.postData.contents;
    const event = JSON.parse(body);
    if (event.action === 'visit' && body.length > 256) throw new Error();
    result = handleRequest(event);
  } catch {
    result = {error:'Check the Apps Script deployment and try again.'};
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

if (typeof module !== 'undefined') module.exports = {visitValid,updateVisits,visitorReport,weekDays};
