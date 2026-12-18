// حسابات النجارين: قائمة بكل النجارين مع تسديد سريع من السطر نفسه، وفتح الحساب الكامل عند الحاجة.
// الدفع مقدماً هو الأصل: يُسدَّد للنجار قبل التنفيذ، ثم تُسجَّل البنود التي صمّمها فتُخصم من رصيده المقدَّم.
import { confirmDialog } from '../../ui/dialog.js';
import { el } from '../../core/dom.js';
import { getAll, getKV, setKV } from '../../infrastructure/db/store.js';
import { addMoney } from '../../infrastructure/repositories/ledgerRepository.js';
import { deleteCarpenterForever, deleteExpenseForever } from '../../infrastructure/repositories/purgeRepository.js';
import { formatEGP, formatDate, parsePiastres, localToday, uid, moneyInputText } from '../../core/formatters.js';
import {
  CARPENTER_PARTS_KEY, CARPENTER_PIECES, carpenterAccount, carpenterKey, carpenterPayments, carpentersFrom,
  lastPartRate, partsFor, validateCarpenterName, validateWorkLines, workTitle, workTotal,
} from '../../domain/carpenters.js';
import { toast, toastUndo } from '../../ui/ui.js';
import { navigate } from '../../shell/router.js';
import { foldHead, bindFold } from '../../ui/fold.js';

let selectedId = null; // النجار المفتوح حسابه (null = القائمة)
const memory = { piece: '', drafts: {} }; // آخر عفش اختير + ما كُتب في السطور ولم يُسجَّل بعد (يبقى بعد تحديث البطاقة)

const piastres = (input) => { try { return parsePiastres(input.value); } catch { return 0; } };
const saveCarpenter = (carpenter) => setKV('settings', carpenterKey(carpenter.id), carpenter);
const readCarpenter = (id) => getKV('settings', carpenterKey(id), null);
const money = (p) => formatEGP(p);
const field = (cls, props) => el('input', { className: cls, ...props });
const button = (text, onclick, cls = 'btn') => el('button', { className: cls, type: 'button', textContent: text, onclick });
const sortNewest = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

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

/** حالة الحساب بالكلمات: مستحق للنجار، أو مقدَّم له قبل التنفيذ، أو مصفّى. */
function standing(account) {
  if (account.remaining > 0) return { text: `مستحق له ${money(account.remaining)}`, cls: 'due' };
  if (account.overpaid > 0) return { text: `رصيد مقدَّم ${money(account.overpaid)}`, cls: 'adv' };
  return { text: account.total ? 'الحساب مصفّى' : 'لا حركات', cls: '' };
}

// ---------- القائمة: نجار في كل سطر مع تسديد سريع ----------
function listRow(carpenter, expenses, date, run, root) {
  const account = carpenterAccount(carpenter, expenses);
  const state = standing(account);
  const last = carpenterPayments(carpenter, expenses).sort(sortNewest)[0];
  const amount = field('cp-m', { placeholder: 'المبلغ', inputMode: 'decimal', title: `دفعة للنجار ${carpenter.name}` });
  const pay = run(async () => {
    const value = piastres(amount);
    if (value <= 0) throw new Error(`اكتب مبلغ الدفعة للنجار ${carpenter.name}`);
    await addMoney('expense', {
      date: date.value, category: `دفعة نجار: ${carpenter.name}`, workshop: 'carpentry',
      amountPiastres: value, notes: '', carpenterId: carpenter.id,
    });
    toast(`تم دفع ${money(value)} للنجار ${carpenter.name} ✓`);
  }, () => reloadPage(root));
  const open = () => { selectedId = carpenter.id; draw(root, true); };
  const who = el('button', { className: 'cp-who', type: 'button', onclick: open },
    el('b', { textContent: carpenter.name }),
    el('small', { className: 'cp-state ' + state.cls, textContent: state.text }),
    el('small', { className: 'cp-last', textContent: last ? `آخر دفعة: ${money(last.amountPiastres)} — ${formatDate(last.date)}` : '' }));
  return el('form', { className: 'cp-line ' + state.cls, onsubmit: (e) => { e.preventDefault(); pay(); } },
    who, amount, el('button', { className: 'btn', textContent: 'تسديد' }), button('فتح الحساب', open, 'btn light sm'));
}

function listView(root, carpenters, expenses, run) {
  const nameInput = field('cp-name', { placeholder: 'اسم نجار جديد', maxLength: 60 });
  const addCarpenter = run(async () => {
    const carpenter = { id: uid(), name: validateCarpenterName(nameInput.value, carpenters), createdAt: localToday(), work: [] };
    await saveCarpenter(carpenter);
    toast(`تمت إضافة النجار ${carpenter.name} ✓`);
  });
  const add = el('form', { className: 'cp-add', onsubmit: (e) => { e.preventDefault(); addCarpenter(); } },
    nameInput, el('button', { className: 'btn', textContent: '＋ نجار' }));
  const date = field('cp-d', { type: 'date', value: localToday(), title: 'تاريخ الدفعة' });
  const dateBox = el('div', { className: 'cp-date' }, el('span', { textContent: 'تاريخ الدفعة:' }), date);
  const head = el('div', { className: 'cp-tabs' }, dateBox, add);
  if (!carpenters.length) return [head, el('div', { className: 'empty', textContent: 'لا يوجد نجارون بعد. أضف أول نجار من الأعلى.' })];
  const rows = carpenters.map((c) => listRow(c, expenses, date, run, root));
  const due = carpenters.reduce((s, c) => s + carpenterAccount(c, expenses).remaining, 0);
  const adv = carpenters.reduce((s, c) => s + carpenterAccount(c, expenses).overpaid, 0);
  const totals = el('div', { className: 'cp-totals' }, el('span', { textContent: `مستحق للنجارين: ${money(due)}` }),
    el('span', { textContent: `مقدَّم لهم: ${money(adv)}` }));
  return [head, el('div', { className: 'cp-list' }, ...rows), totals];
}

// ---------- الحساب الكامل ----------
function summary(account) {
  const kpi = (t, v, cls = '') => el('div', { className: 'cp-k ' + cls }, el('span', { textContent: t }), el('b', { textContent: v }));
  const third = account.overpaid > 0 && account.remaining === 0
    ? kpi('رصيد مقدَّم (قبل التنفيذ)', money(account.overpaid), 'adv') : kpi('المتبقي له', money(account.remaining), 'due');
  const counts = account.byPiece.map((g) => {
    const parts = g.parts.map((p) => (p.part ? `${p.part} × ${p.count}` : `× ${p.count}`)).join('، ');
    return el('div', {}, el('b', { textContent: `${g.piece}: ` }), parts);
  });
  return el('div', {}, el('div', { className: 'cp-kpis' }, kpi('إجمالي ما صمّمه', money(account.total)),
    kpi('المدفوع', money(account.paid)), third), counts.length ? el('div', { className: 'cp-counts' }, ...counts) : '');
}

const chipRow = (labels, current, pick) => el('div', { className: 'opts cp-chips' },
  ...labels.map((name) => el('button', {
    className: 'opt' + (name === current ? ' on' : ''), type: 'button', textContent: name, onclick: () => pick(name),
  })));

/** دفعة من داخل الحساب (يجوز أن تكون مقدماً أكبر من المتبقي). */
function payRow(carpenter, account, date, run, root) {
  const amount = field('cp-m', { placeholder: 'المبلغ', inputMode: 'decimal' });
  const all = account.remaining > 0
    ? [button('المتبقي كله', () => { amount.value = String(account.remaining / 100); }, 'btn light sm')] : [];
  const submit = run(async () => {
    const value = piastres(amount);
    if (value <= 0) throw new Error('اكتب مبلغ الدفعة');
    await addMoney('expense', {
      date: date.value, category: `دفعة نجار: ${carpenter.name}`, workshop: 'carpentry',
      amountPiastres: value, notes: '', carpenterId: carpenter.id,
    });
    toast(`تم دفع ${money(value)} للنجار ${carpenter.name} ✓`);
  }, () => reloadPage(root));
  return el('form', { className: 'cp-row', onsubmit: (e) => { e.preventDefault(); submit(); } },
    el('b', { textContent: 'دفع مقدماً:' }), amount, ...all, el('button', { className: 'btn', textContent: 'تسديد' }));
}

/** سطر بند: «دولاب = [عدد] [أجر] [إضافة]» ويُحسب إجماليه فوراً، وزر الإضافة يسجّل هذا البند وحده. */
function partLine(carpenter, piece, name, hooks) {
  const custom = name === null;
  const draftKey = custom ? null : `${carpenter.id}|${piece}|${name}`;
  const draft = (draftKey && memory.drafts[draftKey]) || {};
  const nameBox = custom ? field('cp-pname', { placeholder: 'اسم البند', maxLength: 40 })
    : el('span', { className: 'cp-pname', textContent: name });
  const count = field('cp-n', {
    type: 'number', min: 0, step: 1, placeholder: '0', inputMode: 'numeric', title: 'العدد', value: draft.count || '',
  });
  const known = custom ? null : lastPartRate(carpenter, piece, name);
  const rate = field('cp-m', {
    placeholder: 'الأجر', inputMode: 'decimal', title: 'أجر القطعة (ج.م)', value: draft.rate ?? (known ? moneyInputText(known) : ''),
  });
  const sub = el('output', { className: 'cp-sub' });
  const add = el('button', { className: 'btn sm cp-add1', type: 'button', textContent: 'إضافة', onclick: () => hooks.add(self) });
  // خانة الحذف محجوزة في كل سطر: ظهور زر الحذف لا يحرّك زر الإضافة ولا باقي الخانات
  const del = custom ? el('button', {
    className: 'cp-del', type: 'button', textContent: '✕', title: 'حذف هذا البند', ariaLabel: 'حذف هذا البند',
    onclick: () => hooks.remove(self),
  }) : el('span', { className: 'cp-del-slot' });
  const node = el('div', { className: 'cp-part' + (custom ? ' custom' : '') },
    nameBox, el('span', { className: 'cp-eq', textContent: '=' }), count, rate, sub, add, del);
  const line = () => ({ part: custom ? nameBox.value : name, count: count.value, unitPiastres: piastres(rate) });
  function refresh() {
    const n = Number(count.value) || 0;
    node.classList.toggle('on', n > 0);
    sub.textContent = n > 0 && piastres(rate) > 0 ? money(n * piastres(rate)) : '';
    if (draftKey) memory.drafts[draftKey] = { count: count.value, rate: rate.value };
  }
  const enter = (e) => { if (e.key === 'Enter') { e.preventDefault(); hooks.add(self); } };
  count.oninput = refresh; rate.oninput = refresh;
  count.onkeydown = enter; rate.onkeydown = enter;
  const self = { node, line, forget: () => { if (draftKey) delete memory.drafts[draftKey]; } };
  refresh();
  return self;
}

/** تسجيل ما صمّمه النجار: اختر العفش ← اكتب العدد أمام البند ← «إضافة» بجانبه تسجّل هذا البند فوراً. */
function workRow(carpenter, date, run, customParts) {
  let piece = CARPENTER_PIECES.includes(memory.piece) ? memory.piece : '';
  let lines = [];
  const box = el('div', { className: 'cp-work' });
  const list = el('div', { className: 'cp-parts' });
  const save = run(async (row) => {
    const [entry] = validateWorkLines({ date: date.value, piece, lines: [row.line()], notes: '' });
    const fresh = await readCarpenter(carpenter.id);
    await saveCarpenter({ ...fresh, work: [...(fresh.work || []), { id: uid(), ...entry }] });
    if (!partsFor(piece, customParts).includes(entry.part)) { // البند الجديد يُحفظ ليظهر سطراً جاهزاً في المرات القادمة
      const saved = await getKV('settings', CARPENTER_PARTS_KEY, {});
      await setKV('settings', CARPENTER_PARTS_KEY, { ...saved, [piece]: [...new Set([...(saved[piece] || []), entry.part])] });
    }
    row.forget();
    toast(`تم تسجيل ${workTitle(entry)} × ${entry.count} ✓`);
  });
  const remove = (row) => { lines = lines.filter((l) => l !== row); row.node.remove(); };
  const hooks = { add: (row) => save(row), remove };
  const build = () => {
    lines = piece ? partsFor(piece, customParts).map((name) => partLine(carpenter, piece, name, hooks)) : [];
    list.replaceChildren(...lines.map((l) => l.node));
  };
  const addCustom = () => {
    const extra = partLine(carpenter, piece, null, hooks);
    lines.push(extra);
    list.append(extra.node);
    extra.node.querySelector('input').focus();
  };
  const draw = () => {
    const more = el('button', { className: 'opt cp-more', type: 'button', textContent: '＋ بند آخر', onclick: addCustom });
    box.replaceChildren(el('b', { textContent: 'العفش' }),
      chipRow(CARPENTER_PIECES, piece, (name) => { piece = name; memory.piece = name; build(); draw(); }),
      ...(piece ? [el('b', { textContent: `${piece} — العدد والأجر لكل بند` }), list, more] : []));
  };
  build();
  draw();
  return el('form', { className: 'cp-row cp-form', onsubmit: (e) => e.preventDefault() }, box);
}

/** زر أيقونة بلا نص: يُعطى اسماً يقرؤه قارئ الشاشة ويظهر كتلميح. */
const labelled = (node, text) => { node.setAttribute('aria-label', text); node.title = text; return node; };

/** دفعات التسديد بالتواريخ (الأحدث أولاً) مع إجماليها. */
function paymentsTable(carpenter, expenses, run, root) {
  const pays = carpenterPayments(carpenter, expenses).sort(sortNewest);
  if (!pays.length) return el('div', { className: 'empty', textContent: 'لا توجد دفعات تسديد بعد.' });
  const drop = (e) => run(async () => {
    const message = `حذف دفعة ${money(e.amountPiastres)} نهائياً؟\nستُمحى من حساب النجار ومن الخزينة كأنها لم تكن.`;
    if (!(await confirmDialog({ title: 'حذف دفعة', message, confirmText: 'حذف نهائياً', danger: true }))) return;
    await deleteExpenseForever(e.id);
  }, () => reloadPage(root));
  const tr = (e) => el('tr', { className: 'cp-pay' }, el('td', { className: 'd', textContent: formatDate(e.date) }),
    el('td', { className: 'm', textContent: money(e.amountPiastres) }),
    el('td', { className: 'x' }, labelled(button('✕', drop(e), 'btn sm danger'), 'حذف هذه الدفعة')));
  const sum = pays.reduce((s, e) => s + e.amountPiastres, 0);
  const foot = el('tr', { className: 'cp-sum' }, el('td', { className: 'd', textContent: `الإجمالي (${pays.length} دفعة)` }),
    el('td', { className: 'm', textContent: money(sum) }), el('td', { className: 'x' }));
  return el('table', { className: 'cp-hist pays' }, el('tbody', {}, ...pays.map(tr), foot));
}

/** ما صمّمه النجار بالتواريخ (الأحدث أولاً). */
function workTable(carpenter, run, root) {
  const rows = [...(carpenter.work || [])].sort(sortNewest);
  if (!rows.length) return el('div', { className: 'empty', textContent: 'لم تُسجَّل تصميمات بعد.' });
  const drop = (w) => run(async () => {
    const fresh = await readCarpenter(carpenter.id);
    await saveCarpenter({ ...fresh, work: fresh.work.filter((x) => x.id !== w.id) });
    toastUndo(`تم حذف «${workTitle(w)} × ${w.count}»`, async () => {
      const current = await readCarpenter(carpenter.id);
      await saveCarpenter({ ...current, work: [...current.work, w] });
      reloadPage(root);
    });
  });
  const tr = (w) => el('tr', {}, el('td', { className: 'd', textContent: formatDate(w.date) }),
    el('td', { className: 't', textContent: `${workTitle(w)} × ${w.count}  (${money(w.unitPiastres)} للقطعة)` }),
    el('td', { className: 'm', textContent: money(workTotal(w)) }),
    el('td', { className: 'x' }, labelled(button('✕', drop(w), 'btn sm danger'), 'حذف هذا التسجيل')));
  return el('table', { className: 'cp-hist work' }, el('tbody', {}, ...rows.map(tr)));
}

/** حذف نجار نهائياً مع تصميماته ودفعاته (وقيودها في الخزينة). */
const dropCarpenter = (carpenter, expenses, run, root) => run(async () => {
  const paid = carpenterPayments(carpenter, expenses).length;
  const text = `حذف النجار «${carpenter.name}» نهائياً مع ${(carpenter.work || []).length} تسجيل تصميم و${paid} دفعة؟`
    + '\nستُمحى دفعاته من الخزينة أيضاً كأنها لم تكن، ولا يمكن التراجع.';
  if (!(await confirmDialog({ title: 'حذف نجار', message: text, confirmText: 'حذف نهائياً', danger: true }))) return;
  await deleteCarpenterForever(carpenter.id);
  selectedId = null;
  toast('تم حذف النجار');
}, () => reloadPage(root));

function accountView(root, carpenter, expenses, customParts, run) {
  const account = carpenterAccount(carpenter, expenses);
  const date = field('cp-d', { type: 'date', value: localToday(), title: 'تاريخ العملية' });
  const back = button('→ القائمة', () => { selectedId = null; draw(root, true); }, 'btn light sm');
  const state = standing(account);
  const head = el('div', { className: 'cp-head' }, back, el('h4', { textContent: carpenter.name }),
    el('small', { className: 'cp-state ' + state.cls, textContent: state.text }));
  return [head, summary(account), el('div', { className: 'cp-date' }, el('span', { textContent: 'التاريخ:' }), date),
    payRow(carpenter, account, date, run, root), workRow(carpenter, date, run, customParts),
    el('h4', { className: 'cp-sec', textContent: 'دفعات التسديد' }), paymentsTable(carpenter, expenses, run, root),
    el('h4', { className: 'cp-sec', textContent: 'ما صمّمه النجار' }), workTable(carpenter, run, root),
    button('حذف هذا النجار نهائياً', dropCarpenter(carpenter, expenses, run, root), 'btn danger sm')];
}

async function draw(root, jump = false) {
  const [settings, expenses] = await Promise.all([getAll('settings'), getAll('expenses')]);
  const carpenters = carpentersFrom(settings);
  const customParts = settings.find((r) => r.key === CARPENTER_PARTS_KEY)?.value || {};
  const open = carpenters.find((c) => c.id === selectedId);
  if (!open) selectedId = null;
  const error = el('div', { className: 'err' });
  /** ينفّذ إجراءً ويعرض خطأه، ثم يحدّث البطاقة (أو ما يُمرَّر بدلاً منها). */
  const run = (task, after = () => draw(root)) => async (...args) => {
    error.textContent = '';
    try { await task(...args); await after(); } catch (e) { error.textContent = e.message; }
  };
  const body = open ? accountView(root, open, expenses, customParts, run) : listView(root, carpenters, expenses, run);
  const foldKey = root.dataset.fold; // في الرئيسية فقط: البطاقة قابلة للطي
  const head = foldKey ? foldHead('حسابات النجارين') : el('h3', { textContent: 'حسابات النجارين' });
  root.replaceChildren(head, error, ...body);
  if (foldKey) {
    const due = carpenters.reduce((sum, c) => sum + carpenterAccount(c, expenses).remaining, 0);
    bindFold(root, head, foldKey).setSummary(carpenters.length ? `${carpenters.length} نجار · مستحق ${money(due)}` : 'لا يوجد نجارون');
  }
  if (jump) root.scrollIntoView({ block: 'start' });
}

/** بطاقة حسابات النجارين (تُحدّث نفسها دون إعادة تحميل الصفحة). */
export async function carpentersPanel({ foldKey = '' } = {}) {
  const root = el('div', { className: 'card no-print cp' });
  if (foldKey) root.dataset.fold = foldKey;
  await draw(root);
  return root;
}
