// حسابات النجارين: بطاقة واحدة سريعة. اختر النجار ← سجّل ما صمّمه أو ادفع له في سطر واحد ← السجل كله في جدول واحد.
import { el } from '../../core/dom.js';
import { getAll, getKV, setKV } from '../../infrastructure/db/store.js';
import { addMoney } from '../../infrastructure/repositories/ledgerRepository.js';
import { deleteCarpenterForever, deleteExpenseForever } from '../../infrastructure/repositories/purgeRepository.js';
import { formatEGP, formatDate, parsePiastres, localToday, uid } from '../../core/formatters.js';
import {
  CARPENTER_PARTS_KEY, CARPENTER_PIECES, carpenterAccount, carpenterKey, carpenterPayments, carpentersFrom,
  lastRate, partsFor, validateCarpenterName, validateWork, workTitle, workTotal,
} from '../../domain/carpenters.js';
import { toast } from '../../ui/ui.js';
import { navigate } from '../../shell/router.js';

let selectedId = null; // النجار المفتوح (يبقى مفتوحاً بعد كل عملية)
const memory = { piece: '', part: '' }; // آخر عفش وبند سُجّلا: يبقيان مختارين فيكفي العدد والأجر

const piastres = (input) => { try { return parsePiastres(input.value); } catch { return 0; } };
const saveCarpenter = (carpenter) => setKV('settings', carpenterKey(carpenter.id), carpenter);
const readCarpenter = (id) => getKV('settings', carpenterKey(id), null);

/** أقرب عنصر قابل للتمرير حول البطاقة، لنعيد الشاشة لمكانها بعد تحديث الصفحة كلها. */
function scroller(node) {
  for (let p = node.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement || document.documentElement;
}

/** يحدّث شاشة المصروفات كلها (بعد دفعة) مع بقاء مكان التمرير. */
async function reloadPage(root) {
  const top = scroller(root).scrollTop;
  await navigate();
  const fresh = document.getElementById('view')?.firstElementChild;
  if (fresh) scroller(fresh).scrollTop = top;
}

const field = (cls, props) => el('input', { className: cls, ...props });
const button = (text, onclick, cls = 'btn') => el('button', { className: cls, type: 'button', textContent: text, onclick });
const money = (p) => formatEGP(p);

function tabs(carpenters, expenses, onPick, nameInput, onAdd) {
  const chips = carpenters.map((c) => {
    const left = carpenterAccount(c, expenses).remaining;
    const chip = el('button', { className: 'opt' + (c.id === selectedId ? ' on' : ''), type: 'button', onclick: () => onPick(c.id) },
      c.name, el('small', { className: 'cp-left', textContent: left ? ` — ${money(left)}` : '' }));
    return chip;
  });
  const addButton = el('button', { className: 'btn light', textContent: '＋ نجار' });
  const add = el('form', { className: 'cp-add', onsubmit: (e) => { e.preventDefault(); onAdd(); } }, nameInput, addButton);
  return el('div', { className: 'cp-tabs' }, el('div', { className: 'opts' }, ...chips), add);
}

function summary(account) {
  const kpi = (t, v, cls = '') => el('div', { className: 'cp-k ' + cls }, el('span', { textContent: t }), el('b', { textContent: v }));
  const counts = account.byPiece.map((g) => {
    const parts = g.parts.map((p) => (p.part ? `${p.part} × ${p.count}` : `× ${p.count}`)).join('، ');
    return el('div', {}, el('b', { textContent: `${g.piece}: ` }), parts);
  });
  return el('div', {}, el('div', { className: 'cp-kpis' }, kpi('الإجمالي', money(account.total)), kpi('المدفوع', money(account.paid)),
    kpi('المتبقي', money(account.remaining), 'due')), counts.length ? el('div', { className: 'cp-counts' }, ...counts) : '');
}

const chipRow = (labels, current, pick, extra = []) => el('div', { className: 'opts cp-chips' },
  ...labels.map((name) => el('button', {
    className: 'opt' + (name === current ? ' on' : ''), type: 'button', textContent: name, onclick: () => pick(name),
  })),
  ...extra);

/** تسجيل ما صمّمه النجار مثل شاشة الفاتورة: اختر العفش ← اختر البند بداخله ← اكتب العدد والأجر. */
function workRow(carpenter, date, run, customParts) {
  const keep = memory.part && partsFor(memory.piece, customParts).includes(memory.part);
  let { piece, part } = keep ? memory : { piece: '', part: '' };
  let adding = false;
  const count = field('cp-n', { type: 'number', min: 1, step: 1, value: 1, inputMode: 'numeric', title: 'العدد' });
  const rate = field('cp-m', { placeholder: 'أجر القطعة (ج.م)', inputMode: 'decimal' });
  const other = field('cp-m', { placeholder: 'اكتب اسم البند', maxLength: 40 });
  const box = el('div', { className: 'cp-work' });
  const refill = () => {
    const last = piece && part ? lastRate(carpenter, piece, part) : null;
    rate.value = last ? String(last / 100) : '';
  };
  const draw = () => {
    const parts = piece ? partsFor(piece, customParts) : [];
    const more = piece ? [el('button', { className: 'opt' + (adding ? ' on' : ''), type: 'button', textContent: '＋ بند آخر',
      onclick: () => { adding = true; part = ''; draw(); other.focus(); } })] : [];
    const partsRow = piece ? chipRow(parts, adding ? '' : part, (name) => { part = name; adding = false; refill(); draw(); }, more) : '';
    const pickPiece = (name) => { piece = name; part = ''; adding = false; refill(); draw(); };
    box.replaceChildren(el('b', { textContent: 'العفش' }), chipRow(CARPENTER_PIECES, piece, pickPiece),
      ...(piece ? [el('b', { textContent: piece }), partsRow] : []),
      ...(adding ? [other] : []),
      ...(piece ? [el('b', { textContent: 'العدد والأجر' }), el('div', { className: 'cp-row-in' }, count, rate,
        el('button', { className: 'btn', type: 'submit', textContent: 'إضافة' }))] : []));
  };
  const submit = run(async () => {
    const chosen = adding ? other.value : part;
    const work = validateWork({ date: date.value, piece, part: chosen, count: count.value, unitPiastres: piastres(rate), notes: '' });
    const fresh = await readCarpenter(carpenter.id);
    await saveCarpenter({ ...fresh, work: [...(fresh.work || []), { id: uid(), ...work }] });
    if (adding) { // البند الجديد يُحفظ ليظهر زراً في المرات القادمة
      const saved = await getKV('settings', CARPENTER_PARTS_KEY, {});
      await setKV('settings', CARPENTER_PARTS_KEY, { ...saved, [piece]: [...new Set([...(saved[piece] || []), work.part])] });
    }
    Object.assign(memory, { piece, part: work.part });
    toast(`تم تسجيل ${workTitle(work)} × ${work.count} ✓`);
  });
  refill();
  draw();
  return el('form', { className: 'cp-row cp-form', onsubmit: (e) => { e.preventDefault(); submit(); } }, box);
}

function payRow(carpenter, account, date, run, root) {
  const amount = field('cp-m', { placeholder: 'المبلغ', inputMode: 'decimal' });
  const all = button('المتبقي كله', () => { amount.value = String(account.remaining / 100); }, 'btn light sm');
  const submit = run(async () => {
    const value = piastres(amount);
    if (value <= 0) throw new Error('اكتب مبلغ الدفعة');
    if (value > account.remaining) throw new Error(`الدفعة أكبر من المتبقي (${money(account.remaining)})`);
    await addMoney('expense', {
      date: date.value, category: `دفعة نجار: ${carpenter.name}`, workshop: 'carpentry',
      amountPiastres: value, notes: '', carpenterId: carpenter.id,
    });
    toast(`تم دفع ${money(value)} للنجار ${carpenter.name} ✓`);
  }, () => reloadPage(root));
  return el('form', { className: 'cp-row', onsubmit: (e) => { e.preventDefault(); submit(); } },
    el('b', { textContent: 'دفع:' }), amount, all, el('button', { className: 'btn', textContent: 'تسديد' }));
}

/** سجل واحد يجمع التصميمات والدفعات بترتيب التاريخ (الأحدث أولاً). */
function history(carpenter, expenses, run, root) {
  const rows = [
    ...(carpenter.work || []).map((w) => ({ kind: 'work', date: w.date, w })),
    ...carpenterPayments(carpenter, expenses).map((e) => ({ kind: 'pay', date: e.date, e })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  if (!rows.length) return el('div', { className: 'empty', textContent: 'لا توجد حركات بعد.' });
  const dropWork = (w) => run(async () => {
    if (!confirm(`حذف «${workTitle(w)} × ${w.count}»؟`)) return;
    const fresh = await readCarpenter(carpenter.id);
    await saveCarpenter({ ...fresh, work: fresh.work.filter((x) => x.id !== w.id) });
  });
  const dropPay = (e) => run(async () => {
    if (!confirm(`حذف دفعة ${money(e.amountPiastres)} نهائياً؟ ستُمحى من حساب النجار ومن الخزينة كأنها لم تكن.`)) return;
    await deleteExpenseForever(e.id);
  }, () => reloadPage(root));
  const x = (fn) => button('✕', fn, 'btn sm danger');
  const line = (r) => (r.kind === 'work'
    ? [formatDate(r.date), `${workTitle(r.w)} × ${r.w.count}  (${money(r.w.unitPiastres)} للقطعة)`, money(workTotal(r.w)), x(dropWork(r.w))]
    : [formatDate(r.date), 'دفعة', `− ${money(r.e.amountPiastres)}`, x(dropPay(r.e))]);
  const cell = (c) => (c instanceof Node ? el('td', {}, c) : el('td', { textContent: c }));
  const tr = (r) => el('tr', { className: r.kind === 'pay' ? 'cp-pay' : '' }, ...line(r).map(cell));
  return el('table', { className: 'cp-hist' }, el('tbody', {}, ...rows.map(tr)));
}

/** حذف نجار نهائياً مع تصميماته ودفعاته (وقيودها في الخزينة). */
const dropCarpenter = (carpenter, expenses, run, root) => run(async () => {
  const paid = carpenterPayments(carpenter, expenses).length;
  const text = `حذف النجار «${carpenter.name}» نهائياً مع ${(carpenter.work || []).length} تسجيل تصميم و${paid} دفعة؟`
    + '\nستُمحى دفعاته من الخزينة أيضاً كأنها لم تكن، ولا يمكن التراجع.';
  if (!confirm(text)) return;
  await deleteCarpenterForever(carpenter.id);
  selectedId = null;
  toast('تم حذف النجار');
}, () => reloadPage(root));

async function draw(root) {
  const [settings, expenses] = await Promise.all([getAll('settings'), getAll('expenses')]);
  const carpenters = carpentersFrom(settings);
  const customParts = settings.find((r) => r.key === CARPENTER_PARTS_KEY)?.value || {};
  if (!carpenters.some((c) => c.id === selectedId)) selectedId = carpenters[0]?.id ?? null;
  const open = carpenters.find((c) => c.id === selectedId);
  const error = el('div', { className: 'err' });
  /** ينفّذ إجراءً ويعرض خطأه، ثم يحدّث البطاقة (أو ما يُمرَّر بدلاً منها). */
  const run = (task, after = () => draw(root)) => async () => {
    error.textContent = '';
    try { await task(); await after(); } catch (e) { error.textContent = e.message; }
  };
  const nameInput = field('cp-name', { placeholder: 'اسم نجار جديد', maxLength: 60 });
  const addCarpenter = run(async () => {
    const carpenter = { id: uid(), name: validateCarpenterName(nameInput.value, carpenters), createdAt: localToday(), work: [] };
    await saveCarpenter(carpenter);
    selectedId = carpenter.id;
  });
  const pick = (id) => { selectedId = id; draw(root); };
  const parts = [el('h3', { textContent: 'حسابات النجارين' }), tabs(carpenters, expenses, pick, nameInput, addCarpenter), error];
  if (open) {
    const account = carpenterAccount(open, expenses);
    const date = field('cp-d', { type: 'date', value: localToday(), title: 'تاريخ العملية' });
    parts.push(summary(account), el('div', { className: 'cp-date' }, el('span', { textContent: 'التاريخ:' }), date),
      workRow(open, date, run, customParts), payRow(open, account, date, run, root),
      history(open, expenses, run, root),
      button('حذف هذا النجار نهائياً', dropCarpenter(open, expenses, run, root), 'btn danger sm'));
  } else {
    parts.push(el('div', { className: 'empty', textContent: 'لا يوجد نجارون بعد.' }));
  }
  root.replaceChildren(...parts);
}

/** بطاقة حسابات النجارين (تُحدّث نفسها دون إعادة تحميل الصفحة). */
export async function carpentersPanel() {
  const root = el('div', { className: 'card no-print cp' });
  await draw(root);
  return root;
}
