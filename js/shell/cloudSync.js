// واجهة التخزين على Google Sheets في الإطار العام: شاشة الدخول بكلمة المرور، شاشة التحميل الأول، مؤشر الاتصال والحفظ،
// تنبيه عدم الاتصال، وتحديث الشاشة الحالية تلقائياً عند وصول بيانات من جهاز آخر. لا توجد هنا أي إعدادات للمدير.
import { el } from '../core/dom.js';
import {
  startCloud, onCloudState, getCloudState, onRemoteChange, onCloudNotice, refreshNow,
} from '../infrastructure/sync/cloudStore.js';
import { toast } from '../ui/ui.js';
import { cloudEnabled } from '../infrastructure/sync/cloudConfig.js';
import { navigate } from './router.js';

const SAVE_SHIELD_DELAY_MS = 250;
const EDITING_ROUTES = /^#\/(invoices\/(new|exceptional)|invoice\/edit|collect)/;
const CHIP_LABEL = { online: 'متصل', offline: 'بلا اتصال', error: 'تعذّرت المزامنة' };

function chipText(state) {
  if (state.status === 'online' && state.pending) return `جارٍ إرسال ${state.pending}…`;
  if (state.status === 'offline' && state.pending) return `بلا اتصال (${state.pending} بانتظار الإرسال)`;
  return CHIP_LABEL[state.status] || '';
}

const show = (node) => document.body.append(node);

function gateCard(...children) {
  return el('div', { className: 'gate' }, el('div', { className: 'gate-card' },
    el('img', { className: 'gate-logo', src: 'assets/logo.webp', alt: '', onerror: (e) => { e.target.style.display = 'none'; } }),
    el('h2', { textContent: 'معرض و ورشة أولاد الحاج حمادة نافع وزيري' }),
    ...children));
}

// ===== شاشة الدخول =====
let loginGate = null;

function askPassword(message) {
  return new Promise((resolve) => {
    const input = el('input', { type: 'password', placeholder: 'كلمة المرور', autocomplete: 'current-password', required: true });
    const problem = el('p', { className: 'err', textContent: message || '' });
    const submit = el('button', { className: 'btn', type: 'submit', textContent: 'دخول' });
    const form = el('form', { className: 'gate-form' }, input, problem, submit);
    form.onsubmit = (event) => {
      event.preventDefault();
      submit.disabled = true;
      submit.textContent = 'جارٍ التحقق…';
      resolve(input.value);
    };
    loginGate?.remove();
    loginGate = gateCard(el('p', { className: 'gate-sub', textContent: 'أدخل كلمة المرور للدخول إلى النظام' }), form);
    show(loginGate);
    input.focus();
  });
}

const loginDone = () => { loginGate?.remove(); loginGate = null; };

// ===== التحميل الأول وفشله =====
function showFatal(message) {
  return new Promise((resolve) => {
    const retry = el('button', { className: 'btn', type: 'button', textContent: 'إعادة المحاولة' });
    const gate = gateCard(el('p', { className: 'err', textContent: message }), retry);
    retry.onclick = () => { gate.remove(); resolve(); };
    show(gate);
  });
}

async function bootWithRetry() {
  for (;;) {
    const text = el('p', { className: 'gate-sub', textContent: 'جارٍ تحميل البيانات…' });
    const loading = gateCard(text, el('div', { className: 'spin' }));
    show(loading);
    try {
      await startCloud({ askPassword, loginDone });
      return;
    } catch (error) {
      await showFatal(`تعذّر تحميل البيانات: ${error.message}`);
    } finally {
      loading.remove();
    }
  }
}

// ===== المؤشرات =====
function mountChip() {
  const chip = el('button', { className: 'sync-chip', type: 'button', onclick: () => refreshNow({ background: true }) });
  document.querySelector('.top-actions')?.prepend(chip);
  return chip;
}

function mountSaving() {
  const shield = el('div', { className: 'save-shield', hidden: true }, el('div', { className: 'save-toast', textContent: 'جارٍ الحفظ…' }));
  show(shield);
  let timer = null;
  return (saving) => {
    clearTimeout(timer);
    if (saving) timer = setTimeout(() => { shield.hidden = false; }, SAVE_SHIELD_DELAY_MS); else shield.hidden = true;
  };
}

function offlineBanner(state) {
  const existing = document.querySelector('.offline-banner');
  if (state.status !== 'offline') return existing?.remove();
  const waiting = state.pending ? ` (${state.pending} تغيير بانتظار الإرسال)` : '';
  const text = `تعمل بدون اتصال: تُحفظ تغييراتك على هذا الجهاز وتُرسل تلقائياً فور عودة الإنترنت${waiting}.`;
  if (existing) { existing.firstChild.textContent = text; return undefined; }
  const banner = el('div', { className: 'banner no-print offline-banner' }, el('span', { textContent: text }),
    el('button', { textContent: 'إعادة المحاولة', onclick: () => refreshNow({ background: true }) }));
  document.querySelector('main')?.prepend(banner);
  return undefined;
}

function showUpdatesBanner() {
  if (document.querySelector('.sync-banner')) return;
  const banner = el('div', { className: 'banner no-print sync-banner' },
    el('span', { textContent: 'وصلت بيانات أحدث من جهاز آخر.' }),
    el('button', { textContent: 'تحديث الشاشة', onclick: () => { banner.remove(); navigate(); } }));
  document.querySelector('main')?.prepend(banner);
}

/** وصلت بيانات جديدة: تُحدَّث الشاشة فوراً، إلا إن كان المستخدم يكتب في نموذج فيُترك له قراره. */
function onRemoteData() {
  const active = document.activeElement;
  const typing = active?.closest?.('#view') && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
  if (EDITING_ROUTES.test(location.hash) || typing) showUpdatesBanner(); else navigate();
}

/** يُستدعى مرة عند فتح التطبيق وقبل أول عرض. بدون رابط Google Sheets في cloudConfig.js يعمل النظام محلياً فقط. */
export async function startCloudSync() {
  if (!cloudEnabled()) return;
  const chip = mountChip();
  const setSaving = mountSaving();
  const paint = (state) => {
    chip.textContent = chipText(state);
    chip.dataset.status = state.status;
    chip.title = state.error || (state.lastSyncAt ? `آخر تحديث: ${new Date(state.lastSyncAt).toLocaleTimeString('en-GB')}` : '');
    setSaving(state.saving);
    offlineBanner(state);
  };
  onCloudState(paint);
  onRemoteChange(onRemoteData);
  onCloudNotice((text) => toast(text));
  await bootWithRetry();
  paint(getCloudState());
}
