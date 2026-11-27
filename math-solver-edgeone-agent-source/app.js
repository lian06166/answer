import { createIcons } from './icons.js';
import { samples } from './samples.js';
import { validateResult } from './shared/result.js';
import { readSolveResponse } from './shared/api-response.js';

const $ = (id) => document.getElementById(id);
const state = { subject: '数学', image: '', imageFile: null, imageLabel: '原图', imageName: '', processing: false, busy: false, current: null, demo: false, imageVersion: 0, history: [] };
const STORAGE_KEY = 'photo-tutor-history-v1';
const CONVERSATION_KEY = 'photo-tutor-agent-conversation-v1';
const runtime = { maxImageBytes: 10 * 1024 * 1024, timeoutSeconds: 600, environment: 'edgeone-agent' };
function getConversationId() {
  try {
    let id = sessionStorage.getItem(CONVERSATION_KEY);
    if (!id || !/^[a-zA-Z0-9_.-]{6,36}$/.test(id)) {
      id = `conv_${crypto.randomUUID().replaceAll('-', '').slice(0, 31)}`;
      sessionStorage.setItem(CONVERSATION_KEY, id);
    }
    return id;
  } catch { return `conv_${crypto.randomUUID().replaceAll('-', '').slice(0, 31)}`; }
}
async function loadRuntime() {
  try {
    const response = await fetch('./solver', { cache: 'no-store', headers: { 'Makers-Conversation-Id': getConversationId() }, signal: AbortSignal.timeout(5000) });
    if (!response.ok || !(response.headers.get('content-type') || '').includes('application/json')) return;
    const config = await response.json();
    if (config.version !== 'edgeone-agent-v1' || ![5 * 1024 * 1024, 10 * 1024 * 1024].includes(config.maxImageBytes) || ![600, 3600].includes(config.timeoutSeconds)) return;
    Object.assign(runtime, config);
    $('uploadLimitHint').textContent = `原图上传 · 不降清晰度 · JPG / PNG / WEBP · 最大 ${runtime.maxImageBytes / 1024 / 1024} MB`;
  } catch { /* Conservative EdgeOne defaults apply when diagnostics are unavailable. */ }
}
const els = { dropzone: $('dropzone'), file: $('fileInput'), camera: $('cameraInput'), empty: $('dropzoneEmpty'), preview: $('previewWrap'), image: $('previewImage'), solve: $('solveButton'), result: $('resultSection'), error: $('errorNotice'), text: $('questionText') };

function toast(message) { const element = $('toast'); element.textContent = message; element.classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => element.classList.remove('show'), 3500); }
function node(tag, text, className) { const element = document.createElement(tag); if (text != null) element.textContent = text; if (className) element.className = className; return element; }
function formatMathText(value) {
  return String(value || '').split(/(\r?\n)/).map((line) => {
    if (line.includes('\n') || /[$]|\\\(|\\\[/.test(line) || /[\u3400-\u9fff]/.test(line)) return line;
    return /\\[A-Za-z]+/.test(line) ? `\\[${line.trim()}\\]` : line;
  }).join('');
}
function showError(title, message) { $('errorTitle').textContent = title; $('errorMessage').textContent = message; els.error.classList.remove('hidden'); }
function hideError() { els.error.classList.add('hidden'); }
function updateReady() { els.solve.disabled = state.busy || state.processing || !(state.image || els.text.value.trim()); }
function setBusy(busy) {
  state.busy = busy; els.solve.classList.toggle('loading', busy); els.text.disabled = busy;
  for (const id of ['chooseButton', 'cameraButton', 'sampleButton', 'removeImage', 'rotateImage', 'grade', 'style', 'showMistakes', 'retryButton', 'newQuestion', 'practiceButton']) $(id).disabled = busy;
  document.querySelectorAll('.segment').forEach((element) => { element.disabled = busy; });
  updateReady();
}
function clearImage() {
  state.imageVersion++; state.image = ''; state.imageFile = null; state.imageName = ''; state.imageLabel = '原图'; state.processing = false;
  els.file.value = ''; els.camera.value = ''; els.image.removeAttribute('src');
  els.empty.classList.remove('hidden'); els.preview.classList.add('hidden');
  $('imageStatus').textContent = '等待上传'; updateReady();
}
function loadImage(url) {
  return new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('无法读取图片，请换一张 JPG 或 PNG 图片。')); image.src = url; });
}
function readFileDataUrl(file) {
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('图片读取失败，请重新选择。')); reader.readAsDataURL(file); });
}
function displayImage() {
  els.image.src = state.image; els.empty.classList.add('hidden'); els.preview.classList.remove('hidden');
  $('fileName').textContent = state.imageName; $('fileSize').textContent = `${Math.round(state.imageFile.size / 1024)} KB · ${state.imageLabel}`;
  $('imageStatus').textContent = '图片已就绪';
}
async function selectFile(file) {
  if (state.busy || !file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast('支持 JPG、PNG、WEBP。HEIC 图片请先转为 JPG。');
  if (file.size > runtime.maxImageBytes) return toast(`图片超过 ${runtime.maxImageBytes / 1024 / 1024} MB，请手动截取题目区域；网站不会降低图片清晰度。`);
  const version = ++state.imageVersion; state.processing = true; updateReady(); $('imageStatus').textContent = '正在读取原图…';
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    if (image.naturalWidth * image.naturalHeight > 60_000_000) throw new Error('图片像素过多，请手动截取题目区域；网站不会自动缩小图片。');
    // Preserve the uploaded file byte for byte: no canvas, resizing or JPEG re-encoding.
    const original = await readFileDataUrl(file);
    if (version !== state.imageVersion) return;
    state.image = original; state.imageFile = file; state.imageLabel = '原图'; state.imageName = file.name; state.demo = false; displayImage(); hideError();
  } catch (error) { if (version === state.imageVersion) { toast(error.message); $('imageStatus').textContent = state.image ? '图片已就绪' : '等待上传'; } }
  finally { URL.revokeObjectURL(url); if (version === state.imageVersion) { state.processing = false; updateReady(); } }
}
async function rotateImage() {
  if (!state.image || state.busy || state.processing) return;
  const version = ++state.imageVersion; state.processing = true; updateReady();
  try {
    const image = await loadImage(state.image);
    const canvas = document.createElement('canvas'); canvas.width = image.naturalHeight; canvas.height = image.naturalWidth;
    const ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
    ctx.translate(canvas.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(image, 0, 0);
    // PNG preserves all decoded pixels after a 90-degree rotation.
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('无法旋转图片，请重新选择。');
    if (blob.size > runtime.maxImageBytes) throw new Error(`无损旋转后的 PNG 超过 ${runtime.maxImageBytes / 1024 / 1024} MB，已保留当前原图；请使用方向正确的原图。`);
    const rotated = await readFileDataUrl(blob);
    if (version !== state.imageVersion) return;
    state.image = rotated; state.imageFile = new File([blob], state.imageName.replace(/\.[^.]+$/, '') + '-rotated.png', { type: 'image/png' });
    state.imageName = state.imageFile.name; state.imageLabel = '无损旋转'; displayImage();
  } catch (error) { if (version === state.imageVersion) toast(error.message); }
  finally { if (version === state.imageVersion) { state.processing = false; updateReady(); } }
}
function setSubject(subject) {
  state.subject = subject;
  document.querySelectorAll('.segment').forEach((button) => { const active = button.dataset.value === subject; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); });
}
function renderResult(data, demo = false, scroll = true, subject = state.subject) {
  state.current = data; state.demo = demo;
  $('recognizedText').textContent = formatMathText(data.text); $('answerTag').textContent = `答案：${formatMathText(data.answer)}`;
  $('resultSource').textContent = demo ? `${subject} · 示例解析` : `${subject} · AI 解析`;
  $('demoNotice').classList.toggle('hidden', !demo);
  $('conceptList').replaceChildren(...data.concepts.map((item) => node('span', item)));
  $('approach').textContent = '';
  if (data.approach) $('approach').append(document.createTextNode('解题思路：'), document.createTextNode(formatMathText(data.approach)));
  const steps = data.steps.map((step, index) => {
    const article = node('article', null, 'step'); article.append(node('span', String(index + 1).padStart(2, '0'), 'step-index'));
    const details = node('details', null, 'step-content'); details.open = true;
    const summary = node('summary'); summary.append(node('h3', step.title));
    const arrow = node('i'); arrow.dataset.lucide = 'chevron-down'; summary.append(arrow);
    details.append(summary, node('p', formatMathText(step.body))); if (step.formula) details.append(node('div', formatMathText(step.formula), 'formula'));
    article.append(details); return article;
  });
  $('steps').replaceChildren(...steps); $('mistakeText').textContent = formatMathText(data.mistake);
  $('mistakeCard').classList.toggle('hidden', !data.mistake || !$('showMistakes').checked);
  $('verification').textContent = '';
  if (data.verification) $('verification').append(document.createTextNode('验算与检查 · '), document.createTextNode(formatMathText(data.verification)));
  $('verification').classList.toggle('hidden', !data.verification);
  $('learningSummary').classList.toggle('hidden', !data.summary);
  for (const [id, field] of [['summaryFocus', 'focus'], ['summaryAssessment', 'assessment'], ['summaryConstruction', 'construction']]) $(id).textContent = formatMathText(data.summary?.[field]);
  els.result.classList.remove('hidden'); createIcons(els.result);
  window.renderMathInElement?.(els.result, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '\\[', right: '\\]', display: true }, { left: '\\(', right: '\\)', display: false }], throwOnError: false, trust: false });
  if (scroll) els.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function persistHistory() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.history)); }
  catch { toast('浏览器存储不可用，这次解析仍可查看和复制。'); }
}
function renderHistory() {
  $('historyCount').textContent = `${state.history.length} 道题`;
  if (!state.history.length) {
    const empty = node('div', null, 'history-empty'); const icon = node('i'); icon.dataset.lucide = 'inbox'; empty.append(icon, node('span', '完成第一道题后，记录会出现在这里')); $('historyList').replaceChildren(empty); createIcons(empty); return;
  }
  $('historyList').replaceChildren(...state.history.map((item) => {
    const button = node('button', null, 'history-item'); button.type = 'button'; button.append(node('p', item.data.text));
    button.append(node('span', `${item.subject} · ${item.demo ? '示例' : 'AI'} · ${new Date(item.time).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}`));
    button.addEventListener('click', () => { if (state.busy) return; renderResult(item.data, item.demo, true, item.subject); }); return button;
  }));
}
function saveHistory(data, demo) {
  // Store only text explanations; never persist the uploaded image.
  state.history.unshift({ data, subject: state.subject, demo, time: Date.now() }); state.history = state.history.slice(0, 12); persistHistory(); renderHistory();
}
function showSample(index) {
  if (state.busy) return;
  const sample = samples[index]; setSubject(sample.subject); hideError();
  renderResult(sample, true); saveHistory(sample, true);
}
async function solve() {
  if (state.busy || state.processing || !(state.image || els.text.value.trim())) return;
  const payload = new FormData();
  payload.set('subject', state.subject); payload.set('grade', $('grade').value); payload.set('style', $('style').value);
  payload.set('showMistakes', String($('showMistakes').checked)); payload.set('text', els.text.value.trim());
  if (state.imageFile) payload.set('imageFile', state.imageFile, state.imageName);
  hideError(); setBusy(true); els.result.classList.add('hidden');
  // Keep the browser deadline slightly above the Agent's configured model timeout.
  const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), (runtime.timeoutSeconds + 30) * 1000);
  const labels = ['正在提交题目…', '等待模型响应…', '仍在等待，请勿关闭…']; let stage = 0;
  const label = els.solve.querySelector('.loading-label'); const loadingText = document.createTextNode(labels[0]); label.lastChild.replaceWith(loadingText);
  const interval = setInterval(() => { stage = Math.min(stage + 1, labels.length - 1); loadingText.textContent = labels[stage]; }, 5000);
  try {
    const response = await fetch('./solver', { method: 'POST', body: payload, headers: { 'Makers-Conversation-Id': getConversationId() }, signal: controller.signal });
    const body = await readSolveResponse(response);
    const result = validateResult(body); renderResult(result); saveHistory(result, false);
  } catch (error) {
    const message = error.name === 'AbortError' ? '已等待超过 10 分钟，仍未收到解析结果。请检查网络和模型服务状态后重试。' : error instanceof TypeError ? '网络连接失败，请检查网络后重试。' : error.message;
    showError('这次还没解出来', message);
  } finally { clearTimeout(timeout); clearInterval(interval); setBusy(false); }
}
function newQuestion() { if (state.busy) return; clearImage(); els.text.value = ''; state.current = null; hideError(); els.result.classList.add('hidden'); updateReady(); $('top').scrollIntoView({ behavior: 'smooth' }); }

try {
  const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  if (Array.isArray(value)) state.history = value.slice(0, 12).filter((item) => { try { item.data = validateResult(item.data); return ['数学', '物理', '化学'].includes(item.subject) && Number.isFinite(item.time); } catch { return false; } });
} catch { state.history = []; }
$('chooseButton').addEventListener('click', () => els.file.click()); $('cameraButton').addEventListener('click', () => els.camera.click());
els.file.addEventListener('change', () => selectFile(els.file.files[0])); els.camera.addEventListener('change', () => selectFile(els.camera.files[0]));
$('removeImage').addEventListener('click', clearImage); $('rotateImage').addEventListener('click', rotateImage);
$('sampleButton').addEventListener('click', () => showSample(samples.findIndex((item) => item.subject === state.subject)));
els.dropzone.addEventListener('click', (event) => { if (event.target === els.dropzone && !state.busy) els.file.click(); });
els.dropzone.addEventListener('keydown', (event) => { if ((event.key === 'Enter' || event.key === ' ') && event.target === els.dropzone && !state.busy) { event.preventDefault(); els.file.click(); } });
els.dropzone.addEventListener('dragover', (event) => { event.preventDefault(); if (!state.busy) els.dropzone.classList.add('dragging'); });
els.dropzone.addEventListener('dragleave', () => els.dropzone.classList.remove('dragging'));
els.dropzone.addEventListener('drop', (event) => { event.preventDefault(); els.dropzone.classList.remove('dragging'); selectFile(event.dataTransfer.files[0]); });
document.addEventListener('paste', (event) => { const item = [...(event.clipboardData?.items || [])].find((item) => item.type.startsWith('image/')); if (item && !state.busy) { event.preventDefault(); selectFile(item.getAsFile()); } });
document.querySelectorAll('.segment').forEach((button) => button.addEventListener('click', () => setSubject(button.dataset.value)));
els.text.addEventListener('input', () => { hideError(); updateReady(); }); els.solve.addEventListener('click', solve); $('retryButton').addEventListener('click', solve);
$('showMistakes').addEventListener('change', () => { if (state.current) $('mistakeCard').classList.toggle('hidden', !$('showMistakes').checked || !state.current.mistake); });
$('newQuestion').addEventListener('click', newQuestion);
$('practiceButton').addEventListener('click', () => {
  if (!state.current?.practice) { newQuestion(); toast('上传一道新题，继续练习。'); return; }
  $('practiceDialog')?.remove();
  const dialog = node('dialog', null, 'practice-dialog'); dialog.id = 'practiceDialog'; dialog.append(node('span', '迁移练习', 'section-kicker'), node('h2', '自己试着做一遍'), node('p', state.current.practice));
  const details = node('details'); details.append(node('summary', '做完了？查看提示与参考答案'), node('p', state.current.practiceHint || '用本题的方法重新推导，核对条件和单位。')); dialog.append(details);
  const close = node('button', '完成练习', 'primary-button'); close.addEventListener('click', () => dialog.close()); dialog.append(close); document.body.append(dialog); dialog.showModal();
});
$('copyResult').addEventListener('click', async () => {
  if (!state.current) return;
  const data = state.current; const summary = data.summary ? `\n\n考查总结\n考查重点：${data.summary.focus}\n考查方式：${data.summary.assessment}\n关键构造过程：${data.summary.construction}` : '';
  const text = `${state.demo ? '【示例解析】' : '【AI 解析，请核对】'}\n${data.text}\n\n答案：${data.answer}\n\n${data.steps.map((step, index) => `${index + 1}. ${step.title}\n${step.body}${step.formula ? '\n' + step.formula : ''}`).join('\n\n')}\n\n${data.mistake ? '易错提醒：' + data.mistake : ''}\n${data.verification}${summary}`;
  try { await navigator.clipboard.writeText(text); toast('解析已复制，可以整理到笔记里。'); }
  catch { const area = node('textarea', text); area.style.position = 'fixed'; area.style.top = '0'; document.body.append(area); area.select(); const copied = document.execCommand('copy'); area.remove(); toast(copied ? '解析已复制' : '复制不可用，请手动选择解析文本。'); }
});
$('printResult').addEventListener('click', () => window.print());
let printDetails = [];
window.addEventListener('beforeprint', () => { printDetails = [...document.querySelectorAll('.step details')].map((element) => [element, element.open]); printDetails.forEach(([element]) => { element.open = true; }); });
window.addEventListener('afterprint', () => { printDetails.forEach(([element, open]) => { element.open = open; }); });
$('clearHistory').addEventListener('click', () => { state.history = []; persistHistory(); renderHistory(); toast('本机题目记录已清空'); });
document.addEventListener('keydown', (event) => { if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') { event.preventDefault(); if (!els.solve.disabled) solve(); } });
setSubject('数学'); renderHistory(); createIcons(); updateReady(); loadRuntime();
