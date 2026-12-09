"use strict";

const form = byId("entry-form");
const correction = byId("corrected");
const signIn = byId("sign-in");
const errorPanel = byId("access");
let schoolUrl = "", account = null, saved = null, saving = false, micBusy = false;
let requestId = "", uncertain = false;

function changed() {
  if (uncertain) { requestId = crypto.randomUUID(); uncertain = false; }
  byId("save-error").textContent = "";
  byId("name-error").textContent = "";
}
function controls() {
  byId("submit-form").disabled = !account || saving || micBusy;
  correction.disabled = saving;
  for (const choice of form.querySelectorAll('[name="spelling"]')) choice.disabled = saving;
  byId("listen-stored").disabled = saving || micBusy;
}
const recorder = createRecorder({
  active: () => Boolean(account && !saving && !form.hidden),
  onBusy: value => { micBusy = value; controls(); },
  onChange: clip => {
    changed();
    byId("listen-stored").hidden = true;
    byId("save-local").hidden = !clip;
  }
});

function updateCorrection(focus) {
  const needed = form.elements.spelling.value === "correction";
  byId("correction-box").hidden = !needed;
  correction.required = needed;
  if (needed && focus) correction.focus();
}
form.addEventListener("change", event => {
  changed();
  if (event.target.name === "spelling") updateCorrection(true);
});
correction.addEventListener("input", changed);
byId("save-local").addEventListener("click", () => {
  if (recorder.clip) downloadBlob(recorder.clip.blob, "my-name.wav");
});

async function ownAudio() {
  if (recorder.clip) return recorder.clip;
  return parseWav(fromBase64(await schoolConnection.call("getMyAudio", saved.version)));
}
byId("listen-stored").addEventListener("click", async () => {
  const button = byId("listen-stored"); button.disabled = true;
  try { recorder.setClip(await ownAudio()); await byId("player").play().catch(() => {}); }
  catch (e) { recorder.error(messageOf(e)); }
  finally { controls(); }
});
byId("download-own").addEventListener("click", async () => {
  const button = byId("download-own"); button.disabled = true;
  try { const audio = await ownAudio(); downloadBlob(audio.blob, "my-name.wav"); }
  catch (e) { byId("receipt-error").textContent = messageOf(e); }
  finally { button.disabled = false; }
});

function showReceipt(focus) {
  form.hidden = true;
  byId("receipt").hidden = false;
  byId("receipt-heading").textContent = "Your entry is saved";
  const name = saved.status === "correction" ? saved.corrected : saved.name;
  const rosterNote = name === account.name ? "" : "Your roster lists " + account.name + ". ";
  byId("receipt-copy").textContent = rosterNote +
    (saved.status === "correction" ? "You entered the corrected spelling " : "You confirmed the spelling ") + name + ".";
  const date = new Date(saved.date).toLocaleString("en-PH", {timeZone:"Asia/Manila", dateStyle:"medium", timeStyle:"short"});
  byId("receipt-time").textContent = "Your teacher can open your recording from the roster. Saved " + date + " (Manila time).";
  paintIcons();
  if (focus) byId("receipt-heading").focus();
}
byId("edit").addEventListener("click", () => {
  form.hidden = false;
  byId("receipt").hidden = true;
  byId("receipt-error").textContent = "";
  const sameName = saved.name === account.name;
  for (const radio of form.querySelectorAll('[name="spelling"]')) radio.checked = sameName && radio.value === saved.status;
  correction.value = sameName ? saved.corrected : "";
  updateCorrection(false);
  recorder.setStored(saved.duration);
  byId("listen-stored").hidden = Boolean(recorder.clip);
  requestId = crypto.randomUUID(); uncertain = false;
  controls(); paintIcons(); byId("spelling-heading").focus();
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!account || saving || micBusy) return;
  const status = form.elements.spelling.value;
  const fixed = status === "correction" ? correction.value.trim() : "";
  byId("name-error").textContent = ""; byId("save-error").textContent = ""; recorder.error("");
  if (!status) {
    byId("name-error").textContent = "Choose whether your name is spelled correctly.";
    form.querySelector('[name="spelling"]').focus(); return;
  }
  if (status === "correction" && (!fixed || fixed === account.name)) {
    byId("name-error").textContent = "Enter the correct spelling of your full name, or choose Yes.";
    correction.focus(); return;
  }
  if (!recorder.clip && !saved) {
    recorder.error("Record your name or choose an audio file before submitting.");
    byId("record").focus(); return;
  }
  saving = true; controls(); recorder.refresh(); byId("submit-label").textContent = "Saving…";
  try {
    const payload = {requestId, version:saved?.version || "", rosterName:account.name, status, corrected:fixed};
    if (recorder.clip) payload.audio = await toBase64(recorder.clip.blob);
    saved = await schoolConnection.call("submitName", payload);
    uncertain = false; byId("restart-sign-in").hidden = true; showReceipt(true);
  } catch (e) {
    uncertain = true; byId("save-error").textContent = messageOf(e);
    byId("restart-sign-in").hidden = e.name !== "SchoolConnectionError" && schoolConnection.connected();
  } finally {
    saving = false; byId("submit-label").textContent = "Submit my entry"; controls(); recorder.refresh();
  }
});

async function loadAccount() {
  account = null; form.hidden = true; signIn.hidden = true; errorPanel.hidden = true;
  byId("receipt").hidden = true; byId("full-name").textContent = "";
  byId("account-detail").textContent = "Looking up your ISM roster entry…";
  try {
    account = await schoolConnection.call("getMyEntry");
    saved = account.saved;
    requestId = crypto.randomUUID();
    byId("full-name").textContent = account.name;
    byId("account-detail").textContent = account.email;
    if (saved) showReceipt(false);
    else { form.hidden = false; controls(); recorder.refresh(); }
  } catch (e) {
    errorPanel.hidden = false; byId("account-detail").textContent = "School sign-in required";
    byId("access-title").textContent = "We couldn’t open your roster entry";
    byId("access-message").textContent = messageOf(e); byId("access-title").focus();
  }
  paintIcons(); paintHero();
}
async function showSignIn(returnedFromGoogle) {
  account = null; form.hidden = true; errorPanel.hidden = true; byId("receipt").hidden = true;
  signIn.hidden = false; byId("full-name").textContent = ""; byId("account-detail").textContent = "School sign-in";
  byId("school-login").disabled = true;
  try {
    const response = await fetch("/config.json", {cache:"no-store"});
    if (!response.ok) throw new Error();
    const config = await response.json();
    if (!config.schoolAppUrl) throw new Error();
    schoolUrl = config.schoolAppUrl;
    byId("sign-in-message").textContent = returnedFromGoogle
      ? "The sign-in connection expired or the form opened in a different browser profile. Start here again and keep both tabs open."
      : "Use the ISM Google email on your roster.";
    byId("school-login").disabled = false;
  } catch {
    byId("sign-in-message").textContent = "Your teacher is still connecting school sign-in. Try again after setup.";
  }
}
byId("try-load").addEventListener("click", loadAccount);
function restart() { schoolConnection.forget(); location.replace(location.pathname); }
byId("change-account").addEventListener("click", restart);
byId("restart-sign-in").addEventListener("click", restart);
byId("school-login").addEventListener("click", () => {
  try { schoolConnection.start(schoolUrl); }
  catch (e) { byId("sign-in-message").textContent = messageOf(e); }
});
window.addEventListener("resize", () => { paintIcons(); paintHero(); });
window.addEventListener("pageshow", () => { paintIcons(); paintHero(); });
const returnedFromGoogle = new URLSearchParams(location.hash.slice(1)).has("state");
if (schoolConnection.restore()) loadAccount(); else showSignIn(returnedFromGoogle);
paintIcons(); paintHero();
