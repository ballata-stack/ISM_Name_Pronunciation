/* ISM Name & Voice. Bind this script to the teacher's Google Sheet. */
const NV = Object.freeze({
  domain: 'ismanila.org',
  roster: 'Roster',
  history: 'Submissions',
  headers: ['Full name', 'ISM email', 'Spelling status', 'Corrected full name', 'Recording link', 'Download WAV', 'Submitted at', 'Duration (s)', 'Submission ID', 'Drive file ID'],
  rate: 16000,
  maxSeconds: 30
});

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Name & Voice')
    .addItem('Set up this sheet', 'setupNameAndVoice_')
    .addItem('Choose recordings folder', 'chooseRecordingsFolder_')
    .addItem('Set Vercel site address', 'setFormAddress_')
    .addItem('Open recordings folder', 'showFolder_')
    .addToUi();
}

// Menu-only functions end in an underscore to keep them off the web RPC surface.
function setupNameAndVoice_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!sheet) throw new Error('Run setup from the Name & Voice menu in your roster spreadsheet.');
  const props = PropertiesService.getScriptProperties();
  let choice = null;
  if (!props.getProperty('FOLDER_ID')) {
    choice = promptForRecordingsFolder_(true);
    if (!choice) return;
  }
  // A Sheets prompt suspends the script. Acquire the lock after the dialog closes.
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    if (props.getProperty('SHEET_ID') && props.getProperty('SHEET_ID') !== sheet.getId()) {
      throw new Error('This script is already connected to another spreadsheet.');
    }
    const roster = prepareTab_(sheet, NV.roster);
    prepareTab_(sheet, NV.history);
    if (!props.getProperty('FOLDER_ID')) {
      if (!choice.id) {
        const folder = DriveApp.createFolder('ISM Name & Voice – recordings');
        if (folder.getSharingAccess() !== DriveApp.Access.PRIVATE) {
          folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW);
        }
        choice.id = folder.getId();
      }
      props.setProperties({FOLDER_ID: choice.id, FOLDER_RESOURCE_KEY: choice.key});
    }
    props.setProperty('SHEET_ID', sheet.getId());
    sheet.setActiveSheet(roster);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  SpreadsheetApp.getUi().alert('Your roster is ready. Enter each full name in column A and their ISM email in column B. The other columns fill in after submission.');
}

function prepareTab_(book, name) {
  const tab = book.getSheetByName(name) || book.insertSheet(name);
  if (tab.getMaxColumns() < NV.headers.length) tab.insertColumnsAfter(tab.getMaxColumns(), NV.headers.length - tab.getMaxColumns());
  const head = tab.getRange(1, 1, 1, NV.headers.length);
  const present = head.getDisplayValues()[0];
  if (present.some((s, i) => s && s !== NV.headers[i])) {
    throw new Error('The tab "' + name + '" has different headers. Rename your existing tab or move its data before running setup.');
  }
  if (tab.getLastRow() > 1 && present.some((s, i) => !s && tab.getRange(2, i + 1, tab.getLastRow() - 1, 1).getDisplayValues().some(r => r[0]))) {
    throw new Error('The tab "' + name + '" contains data under an empty header. Move that data before running setup.');
  }
  head.setValues([NV.headers]).setFontWeight('bold').setBackground('#164b36').setFontColor('#fff6d9');
  tab.setFrozenRows(1);
  [215,245,155,215,255,255,170,106].forEach((width, i) => tab.setColumnWidth(i + 1, width));
  tab.getRange('G2:G').setNumberFormat('mmm d, yyyy hh:mm:ss');
  tab.getRange('H2:H').setNumberFormat('0.0');
  tab.hideColumns(9, 2);
  return tab;
}

function setFormAddress_() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt('Vercel site address', 'Paste the production HTTPS site address students will open, with no path or query string.', ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const origin = answer.getResponseText().trim().replace(/\/$/, '').toLowerCase();
  if (!/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(origin)) {
    throw new Error('Use the full HTTPS site address, for example https://your-project.vercel.app');
  }
  PropertiesService.getScriptProperties().setProperty('VERCEL_FORM_ORIGIN', origin);
  ui.alert('Your student site is connected: ' + origin);
}

function parseRecordingsFolder_(value) {
  const text = String(value || '').trim();
  if (/^[\w-]+$/.test(text)) return {id: text, key: ''};
  const url = /^https:\/\/drive\.google\.com(\/[^?#\s]*)(?:\?([^#\s]*))?(?:#[^\s]*)?$/i.exec(text);
  if (url) {
    const pathId = /^\/(?:drive\/(?:u\/\d+\/)?)?folders\/([\w-]+)\/?$/i.exec(url[1]);
    const query = url[2] || '';
    const keyMatch = /(?:^|&)resourcekey=([\w-]+)(?:&|$)/i.exec(query);
    const key = keyMatch ? keyMatch[1] : '';
    if (pathId) return {id: pathId[1], key: key};
    if (/^\/(?:drive\/(?:u\/\d+\/)?)?open\/?$/i.test(url[1])) {
      const queryId = /(?:^|&)id=([\w-]+)(?:&|$)/i.exec(query);
      if (queryId) return {id: queryId[1], key: key};
    }
  }
  throw new Error('Copy the folder link from Google Drive, or paste its folder ID.');
}

function openRecordingsFolder_(id, key) {
  return key ? DriveApp.getFolderByIdAndResourceKey(id, key) : DriveApp.getFolderById(id);
}

function promptForRecordingsFolder_(allowCreate) {
  const ui = SpreadsheetApp.getUi();
  const message = 'Paste the link or ID of a Google Drive folder where your school account can add files.' +
    (allowCreate ? ' Leave it blank to have the script create a private recordings folder.' : '');
  const answer = ui.prompt('Choose recordings folder', message, ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return null;
  const input = answer.getResponseText().trim();
  if (allowCreate && !input) return {id: '', key: ''};
  const choice = parseRecordingsFolder_(input);
  let folder;
  try {
    folder = openRecordingsFolder_(choice.id, choice.key);
    choice.name = folder.getName();
  } catch (error) {
    throw new Error('Your ISM account could not open that folder. Check the folder link and your Drive access.');
  }
  if (folder.isTrashed()) throw new Error('That folder is in the trash. Choose an active folder or restore it in Drive.');
  return choice;
}

function chooseRecordingsFolder_() {
  const choice = promptForRecordingsFolder_(false);
  if (!choice) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    PropertiesService.getScriptProperties().setProperties({FOLDER_ID: choice.id, FOLDER_RESOURCE_KEY: choice.key});
  } finally { lock.releaseLock(); }
  SpreadsheetApp.getUi().alert('New recordings will be saved in “' + choice.name + '”.');
}

function recordingsFolder_() {
  const settings = PropertiesService.getScriptProperties().getProperties();
  if (!settings.FOLDER_ID) throw new Error('Choose a recordings folder from the Name & Voice menu in the roster Sheet.');
  return openRecordingsFolder_(settings.FOLDER_ID, settings.FOLDER_RESOURCE_KEY);
}

function showFolder_() {
  const url = recordingsFolder_().getUrl();
  const content = HtmlService.createHtmlOutput('<p><a target="_blank" rel="noopener noreferrer" href="' + url + '">Open the recordings folder in Google Drive</a></p>').setWidth(330).setHeight(85);
  SpreadsheetApp.getUi().showModalDialog(content, 'Student recordings');
}

function doGet(event) {
  const page = HtmlService.createTemplate(connectionPage_());
  page.formOrigin = PropertiesService.getScriptProperties().getProperty('VERCEL_FORM_ORIGIN') || '';
  const state = String(event && event.parameter && event.parameter.state || '');
  page.state = /^[a-f0-9]{64}$/.test(state) ? state : '';
  return page.evaluate().setTitle('ISM Google sign-in').addMetaTag('viewport','width=device-width, initial-scale=1');
}

function studentEmail_() {
  const email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  if (!email || !/^[^@\s]+@ismanila\.org$/.test(email)) {
    throw new Error('Sign in with your @ismanila.org Google account. If you are already signed in, ask your teacher to check the school-only deployment.');
  }
  return email;
}
function openBook_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Your teacher still needs to set up this roster.');
  return SpreadsheetApp.openById(id);
}
function findStudent_(book, email) {
  const roster = book.getSheetByName(NV.roster);
  const count = roster.getLastRow() - 1;
  const rows = count > 0 ? roster.getRange(2, 1, count, 2).getDisplayValues() : [];
  const matches = [];
  rows.forEach((r, i) => { if (String(r[1]).trim().toLowerCase() === email) matches.push({row:i + 2, name:String(r[0]).trim()}); });
  if (matches.length > 1) throw new Error('Your ISM email appears more than once on the roster. Ask your teacher to keep one row for your email.');
  if (matches.length !== 1 || !matches[0].name) throw new Error('Your ISM email does not have a full name on the roster yet. Ask your teacher to add your school email and full name.');
  return matches[0];
}
function history_(book, email) {
  const tab = book.getSheetByName(NV.history);
  const last = tab.getLastRow();
  if (last < 2) return [];
  // Match the email column first, then read only this student’s submissions.
  const matches = tab.getRange(2, 2, last - 1, 1).createTextFinder(email).matchEntireCell(true).matchCase(false).useRegularExpression(false).findAll();
  return matches.map(match => tab.getRange(match.getRow(), 1, 1, NV.headers.length).getValues()[0])
    .sort((a,b) => new Date(a[6]).getTime() - new Date(b[6]).getTime());
}
function summary_(row) {
  return row ? {name:String(row[0]), status:row[2] === 'Confirmed' ? 'correct' : 'correction', corrected:String(row[3]), date:new Date(row[6]).toISOString(), duration:Number(row[7]), version:String(row[8])} : null;
}
function getMyEntry() {
  const email = studentEmail_(), book = openBook_(), student = findStudent_(book, email);
  const entries = history_(book, email);
  return {email:email, name:student.name, saved:summary_(entries[entries.length - 1])};
}
function getMyAudio(version) {
  const email = studentEmail_(), book = openBook_();
  findStudent_(book, email);
  const entries = history_(book, email), last = entries[entries.length - 1];
  if (!last || String(last[8]) !== String(version)) throw new Error('Your saved entry has changed. Reload to listen to the latest recording.');
  return Utilities.base64Encode(DriveApp.getFileById(String(last[9])).getBlob().getBytes());
}

function verifyAudio_(encoded) {
  const maxBytes = 44 + NV.rate * 2 * NV.maxSeconds;
  if (typeof encoded !== 'string' || !encoded.length || encoded.length > 4 * Math.ceil(maxBytes / 3)) throw new Error('Record a clip of 30 seconds or less before submitting.');
  let data;
  try { data = Utilities.base64Decode(encoded); } catch (err) { throw new Error('The recording could not be read. Record it again.'); }
  const digit = n => data[n] & 255;
  const n16 = n => digit(n) + 256 * digit(n + 1);
  const n32 = n => n16(n) + 65536 * n16(n + 2);
  const tag = n => String.fromCharCode(digit(n), digit(n+1), digit(n+2), digit(n+3));
  const size = data.length;
  if (size < 44 + NV.rate * 2 / 4 || size > maxBytes || (size - 44) % 2 !== 0 ||
      tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || tag(12) !== 'fmt ' || tag(36) !== 'data' ||
      n32(4) !== size-8 || n32(16) !== 16 || n16(20) !== 1 || n16(22) !== 1 ||
      n32(24) !== NV.rate || n32(28) !== NV.rate*2 || n16(32) !== 2 || n16(34) !== 16 || n32(40) !== size-44) {
    throw new Error('This recording is not a supported WAV file. Record a new clip or use Choose an audio file.');
  }
  return {bytes:data, seconds:(size - 44) / (NV.rate * 2)};
}
// Sheets interprets a leading equals sign as a formula when using setValues.
function sheetText_(v) { const s = String(v); return /^[\s]*[=+@'-]/.test(s) ? "'" + s : s; }
function mirror_(book, entry) {
  const student = findStudent_(book, String(entry[1]));
  const columns = entry.slice(2);
  columns[1] = sheetText_(columns[1]);
  book.getSheetByName(NV.roster).getRange(student.row, 3, 1, columns.length).setValues([columns]);
}
function submitName(payload) {
  const email = studentEmail_(), book = openBook_();
  if (!payload || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(payload.requestId || ''))) throw new Error('Reload the form and try submitting again.');
  findStudent_(book, email);
  const audio = payload.audio ? verifyAudio_(payload.audio) : null;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new Error('Other students are saving. Your recording is still here. Wait a moment and submit again.');
  try {
    const student = findStudent_(book, email), entries = history_(book, email);
    const last = entries[entries.length - 1];
    if (entries.some(row => String(row[8]) === payload.requestId)) {
      // Retrying after a partial write repairs the roster using the newest submission.
      mirror_(book, last); SpreadsheetApp.flush(); return summary_(last);
    }
    if (String(payload.version || '') !== (last ? String(last[8]) : '')) throw new Error('Your entry was updated in another tab. Reload this page before making another change.');
    if (payload.rosterName !== student.name) throw new Error('Your roster name has changed. Reload and check its new spelling.');
    if (payload.status !== 'correct' && payload.status !== 'correction') throw new Error('Choose whether the spelling is correct.');
    const corrected = payload.status === 'correction' && typeof payload.corrected === 'string' ? payload.corrected.trim() : '';
    if (payload.status === 'correction' && (!corrected || corrected.length > 180 || /[\u0000-\u001f\u007f]/.test(corrected) || corrected === student.name)) throw new Error('Enter your corrected full name, or mark the roster spelling as correct.');
    if (!audio && !last) throw new Error('Add a recording of your full name before submitting.');
    let file, seconds;
    if (audio) {
      const folder = recordingsFolder_();
      const safeName = student.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,' ').trim().slice(0,100);
      const filename = safeName + ' - ' + email + ' - ' + payload.requestId + '.wav';
      const files = folder.getFilesByName(filename);
      file = files.hasNext() ? files.next() : folder.createFile(Utilities.newBlob(audio.bytes, 'audio/wav', filename));
      seconds = audio.seconds;
    } else {
      file = DriveApp.getFileById(String(last[9])); seconds = Number(last[7]);
    }
    const entry = [student.name,email,payload.status === 'correct' ? 'Confirmed' : 'Correction requested',corrected,file.getUrl(),file.getDownloadUrl(),new Date(),seconds,payload.requestId,file.getId()];
    const line = entry.slice();line[0]=sheetText_(entry[0]);line[3]=sheetText_(entry[3]);
    const log = book.getSheetByName(NV.history);
    const target = log.getLastRow()+1;
    if (target > log.getMaxRows()) log.insertRowsAfter(log.getMaxRows(),100);
    log.getRange(target, 1, 1, line.length).setValues([line]);
    SpreadsheetApp.flush();
    mirror_(book, entry); SpreadsheetApp.flush();
    return summary_(entry);
  } finally { lock.releaseLock(); }
}

// This page runs inside the school-only Google deployment. The form tab is opened by this page.
function connectionPage_() {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer">
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f6f2;color:#1b3529;font:16px/1.5 system-ui,sans-serif}
main{max-width:34rem;margin:12vh auto;padding:1.5rem}section{padding:1.75rem;background:white;border:1px solid #d6e1d8;border-top:4px solid #d9b45f;border-radius:15px}
.brand{font-weight:650;color:#2f604b;font-size:.92rem}h1{font:500 clamp(1.8rem,5vw,2.6rem)/1.1 Georgia,serif;letter-spacing:-.035em;margin:1rem 0}
p{color:#485d51}button,a{display:inline-block;font:600 1rem/1.4 system-ui;color:white;background:#124e39;padding:.72rem 1rem;border:0;border-radius:8px;cursor:pointer;text-decoration:none}
button:focus-visible,a:focus-visible{outline:3px solid #a57213;outline-offset:4px}[hidden]{display:none!important}
</style></head><body data-origin="<?= formOrigin ?>" data-state="<?= state ?>"><main><section>
<div class="brand">International School Manila</div><h1>Diploma Name Spelling and Pronunciation</h1>
<p id="message" role="status">Connecting your school account…</p>
<button type="button" id="launch" hidden>Open my form</button><a id="home" target="_top" rel="noreferrer" hidden>Go to student sign-in</a>
</section></main><script>
"use strict";
const origin = document.body.dataset.origin;
const state = document.body.dataset.state;
const launch = document.getElementById("launch");
const message = document.getElementById("message");
let studentWindow = null;

if (!origin) {
  message.textContent = "Your teacher still needs to connect the Vercel site in the roster Sheet.";
} else if (!state) {
  message.textContent = "Start from the student site to connect your ISM Google account.";
  const home = document.getElementById("home"); home.href = origin; home.hidden = false;
} else {
  google.script.run.withSuccessHandler(function(entry) {
    message.textContent = "Signed in as " + entry.email + ". Keep this Google tab open until you submit your recording.";
    launch.hidden = false;
  }).withFailureHandler(function(error) {
    message.textContent = (error && error.message) || "Your roster entry could not be opened.";
    const home = document.getElementById("home"); home.href = origin; home.hidden = false;
  }).getMyEntry();
}

launch.addEventListener("click", function() {
  if (studentWindow && !studentWindow.closed) { studentWindow.focus(); return; }
  const url = new URL(origin);
  url.hash = new URLSearchParams({state:state, source:location.origin}).toString();
  studentWindow = window.open(url.href, "ism_form_" + state);
  if (studentWindow) {
    message.textContent = "Your form opened in another tab. Keep this Google tab open while you record and submit.";
    launch.textContent = "Return to my form";
  } else {
    message.textContent = "Allow a new tab for this page, then click Open my form again.";
  }
});

window.addEventListener("message", function(event) {
  const data = event.data;
  if (!studentWindow || event.source !== studentWindow || event.origin !== origin || !state ||
      !data || data.type !== "ism-form-request" || data.state !== state || !Array.isArray(data.args) ||
      typeof data.id !== "string" || !/^[0-9a-f-]{36}$/i.test(data.id)) return;
  const target = event.source;
  function reply(ok, value) {
    const out = {type:"ism-form-response", state:state, id:data.id, ok:ok};
    if (ok) out.result = value;
    else out.message = (value && value.message) || "Google could not complete this request.";
    target.postMessage(out, origin);
  }
  const rpc = google.script.run.withSuccessHandler(function(value){reply(true,value);})
    .withFailureHandler(function(error){reply(false,error);});
  if (data.method === "getMyEntry" && data.args.length === 0) rpc.getMyEntry();
  else if (data.method === "getMyAudio" && data.args.length === 1) rpc.getMyAudio(data.args[0]);
  else if (data.method === "submitName" && data.args.length === 1) rpc.submitName(data.args[0]);
  else reply(false, new Error("This request is unavailable."));
});
</script></body></html>`;
}
