'use strict';
const $ = id => document.getElementById(id);
let analysis = null;
let voices = [];
let playing = false;

function loadVoices() {
  voices = speechSynthesis.getVoices();
  const sel = $('voice');
  sel.innerHTML = '';
  const auto = document.createElement('option');
  auto.value = ''; auto.textContent = 'Auto (match script language)';
  sel.appendChild(auto);
  for (const v of voices) {
    const opt = document.createElement('option');
    opt.value = v.name;
    opt.textContent = `${v.name} (${v.lang})${v.default ? ' — default' : ''}`;
    sel.appendChild(opt);
  }
}
if ('speechSynthesis' in window) {
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;
} else {
  $('stats').textContent = 'This browser has no speechSynthesis support — export SSML/SRT instead.';
  $('play').disabled = true;
}

async function loadProfiles() {
  const profiles = await (await fetch('/api/profiles')).json();
  const sel = $('profile');
  for (const [name, p] of Object.entries(profiles)) {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = `${name} — ${p.description}`;
    opt.dataset.rate = p.rate; opt.dataset.pitch = p.pitch;
    sel.appendChild(opt);
  }
  sel.value = 'narrator';
  syncSliders();
}
function syncSliders() {
  const opt = $('profile').selectedOptions[0];
  if (!opt) return;
  $('rate').value = opt.dataset.rate;
  $('pitch').value = opt.dataset.pitch;
  showSliderValues();
}
function showSliderValues() {
  $('rateVal').textContent = Number($('rate').value).toFixed(2) + '×';
  $('pitchVal').textContent = Number($('pitch').value).toFixed(2);
}

let debounce;
async function analyze() {
  const res = await fetch('/api/analyze', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: $('script').value, profile: $('profile').value }),
  });
  analysis = await res.json();
  const s = analysis.stats;
  $('stats').textContent =
    `${s.words} words · ${s.languageName} · ~${Math.round(s.estimatedSeconds)}s at this profile · ${analysis.queue.length} utterances`;
  const list = $('warnings');
  list.innerHTML = '';
  for (const w of analysis.warnings) {
    const li = document.createElement('li');
    li.className = w.level;
    li.textContent = w.message;
    list.appendChild(li);
  }
  const queue = $('queue');
  queue.innerHTML = '';
  analysis.queue.forEach((u, i) => {
    const li = document.createElement('li');
    li.id = 'utt-' + i;
    li.textContent = u.text;
    queue.appendChild(li);
  });
}
function scheduleAnalyze() { clearTimeout(debounce); debounce = setTimeout(analyze, 300); }

function pickVoiceFor(utterance) {
  const chosen = $('voice').value;
  if (chosen) return voices.find(v => v.name === chosen) || null;
  if (utterance.voiceName) {
    const named = voices.find(v => v.name.toLowerCase().includes(utterance.voiceName.toLowerCase()));
    if (named) return named;
  }
  return voices.find(v => v.lang.toLowerCase().startsWith(utterance.lang)) ||
    voices.find(v => v.default) || null;
}

function setPlayingUI(on) {
  playing = on;
  $('play').disabled = on;
  $('pause').disabled = !on;
  $('stop').disabled = !on;
  if (!on) document.querySelectorAll('#queue li.active').forEach(li => li.classList.remove('active'));
}

async function play() {
  if (!analysis) await analyze();
  speechSynthesis.cancel();
  setPlayingUI(true);
  const rateOverride = Number($('rate').value);
  const pitchOverride = Number($('pitch').value);
  for (let i = 0; i < analysis.queue.length; i++) {
    if (!playing) return;
    const item = analysis.queue[i];
    if (item.pauseBeforeMs) await new Promise(r => setTimeout(r, item.pauseBeforeMs));
    if (!playing) return;
    document.querySelectorAll('#queue li.active').forEach(li => li.classList.remove('active'));
    const li = $('utt-' + i);
    if (li) { li.classList.add('active'); li.scrollIntoView({ block: 'nearest' }); }
    await new Promise(resolve => {
      const u = new SpeechSynthesisUtterance(item.text);
      const voice = pickVoiceFor(item);
      if (voice) u.voice = voice;
      u.lang = item.lang;
      // Segment markup wins; otherwise the sliders (seeded from the profile) apply.
      u.rate = item.rate !== analysisProfileRate() ? item.rate : rateOverride;
      u.pitch = item.pitch !== analysisProfilePitch() ? item.pitch : pitchOverride;
      u.volume = item.volume;
      u.onend = resolve;
      u.onerror = resolve;
      speechSynthesis.speak(u);
    });
  }
  setPlayingUI(false);
}
function analysisProfileRate() {
  const opt = $('profile').selectedOptions[0];
  return opt ? Number(opt.dataset.rate) : 1;
}
function analysisProfilePitch() {
  const opt = $('profile').selectedOptions[0];
  return opt ? Number(opt.dataset.pitch) : 1;
}

function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

$('script').addEventListener('input', scheduleAnalyze);
$('profile').addEventListener('change', () => { syncSliders(); scheduleAnalyze(); });
$('rate').addEventListener('input', showSliderValues);
$('pitch').addEventListener('input', showSliderValues);
$('import').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  $('script').value = await file.text();
  analyze();
});
$('play').addEventListener('click', play);
$('pause').addEventListener('click', () => {
  if (speechSynthesis.paused) { speechSynthesis.resume(); $('pause').textContent = 'Pause'; }
  else { speechSynthesis.pause(); $('pause').textContent = 'Resume'; }
});
$('stop').addEventListener('click', () => { setPlayingUI(false); speechSynthesis.cancel(); });
$('downloadSsml').addEventListener('click', async () => { if (!analysis) await analyze(); download('script.ssml', analysis.ssml, 'application/ssml+xml'); });
$('downloadSrt').addEventListener('click', async () => { if (!analysis) await analyze(); download('script.srt', analysis.srt, 'text/plain'); });

loadProfiles().then(analyze);
