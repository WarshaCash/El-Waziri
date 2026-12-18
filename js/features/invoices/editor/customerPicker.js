// اختيار العميل في شاشة الفاتورة: مربع بحث واحد بقائمة نتائج (combobox) وخيار «عميل جديد» داخل القائمة نفسها.
// يدعم لوحة المفاتيح (↑ ↓ Enter Esc) وقارئ الشاشة، ويكشف تكرار العميل عند الحفظ.
import { el } from '../../../core/dom.js';
import { normText, normalizePhone, toLatinDigits } from '../../../core/validators.js';
import { lab } from '../../../ui/controls.js';
import { confirmDialog } from '../../../ui/dialog.js';

const MAX_SHOWN = 30;
const NEW = 'new';
const digitsOf = (text) => toLatinDigits(text).replace(/\D/g, '');
const labelOf = (c) => `${c.name}${c.phone ? ' — ' + c.phone : ''}`;
let comboSeq = 0;

/**
 * options: { customers, exceptional, editing, paymentsLocked, preselectId, onChange }
 *  - exceptional: فاتورة استثنائية (الهاتف اختياري، والعميل اليدوي هو الخيار الأول والافتراضي)
 *  - editing: فاتورة قائمة (لا إضافة عميل جديد)، وpaymentsLocked يمنع تغيير العميل بعد وجود دفعات
 * يعيد { fields, manualBox, current(), resolve() } — resolve() غير متزامنة لأنها قد تسأل عن عميل مكرر.
 */
export function createCustomerPicker({ customers, exceptional, editing, paymentsLocked, preselectId, onChange }) {
  const manualAllowed = !editing;
  const phoneRequired = !exceptional;
  const manualText = exceptional ? '— إدخال اسم عميل يدوياً —' : '＋ عميل جديد';
  const id = `cust-combo-${++comboSeq}`;

  let selected = null;     // { id } لعميل موجود، أو NEW، أو null (لم يُختر بعد)
  let entries = [];        // عناصر القائمة المعروضة حالياً
  let active = -1;         // العنصر المظلَّل بلوحة المفاتيح

  // ---- العناصر ----
  const input = el('input', {
    className: 'combo-input', type: 'text', placeholder: 'ابحث بالاسم أو الهاتف…', autocomplete: 'off', spellcheck: false, id: `${id}-in`,
  });
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', `${id}-list`);
  const clear = el('button', { className: 'combo-clear', type: 'button', textContent: '×', hidden: true });
  clear.setAttribute('aria-label', 'تغيير العميل');
  clear.title = 'تغيير العميل';
  const list = el('ul', { className: 'combo-list', id: `${id}-list`, hidden: true });
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'نتائج البحث عن العميل');
  const combo = el('div', { className: 'combo' }, input, clear, list);

  const nameInput = el('input', { placeholder: 'اسم العميل' });
  const phoneInput = el('input', { placeholder: phoneRequired ? '11 رقماً' : '11 رقماً (اختياري)', inputMode: 'numeric', maxLength: 11 });
  const manualBox = el('div', { className: 'new-cust' },
    el('div', { className: 'row' },
      lab(exceptional ? 'اسم العميل' : 'اسم العميل الجديد', nameInput),
      lab(phoneRequired ? 'رقم الهاتف (11 رقماً)' : 'رقم الهاتف', phoneInput)));

  // ---- القائمة ----
  const customerById = (cid) => customers.find((c) => c.id === cid);

  const entriesFor = (query) => {
    const text = normText(query), digits = digitsOf(query);
    const found = customers
      .filter((c) => !text || normText(c.name).includes(text) || (digits && (c.phone || '').includes(digits)))
      .slice(0, MAX_SHOWN).map((customer) => ({ kind: 'customer', customer }));
    const manual = manualAllowed ? [{ kind: NEW, query: query.trim() }] : [];
    return exceptional ? [...manual, ...found] : [...found, ...manual];
  };

  const optionNode = (entry, index) => {
    const li = el('li', { className: 'combo-opt', id: `${id}-o${index}` });
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', String(index === active));
    li.dataset.index = String(index);
    if (entry.kind === NEW) {
      li.classList.add('new');
      li.textContent = exceptional || !entry.query ? manualText : `＋ عميل جديد «${entry.query}»`;
    } else {
      const phone = entry.customer.phone ? el('span', { className: 'ph', textContent: entry.customer.phone }) : '';
      li.append(el('b', { textContent: entry.customer.name }), phone);
    }
    return li;
  };

  const placeList = () => {
    // القائمة ثابتة الموضع (fixed) كي لا تقصّها بطاقة الصفحة، وتنقلب للأعلى إن ضاق المكان تحتها
    const rect = input.getBoundingClientRect();
    const below = innerHeight - rect.bottom;
    Object.assign(list.style, { left: `${rect.left}px`, width: `${rect.width}px` });
    if (below < 240 && rect.top > below) {
      Object.assign(list.style, { top: 'auto', bottom: `${innerHeight - rect.top + 4}px`, maxHeight: `${Math.min(280, rect.top - 12)}px` });
    } else {
      Object.assign(list.style, { bottom: 'auto', top: `${rect.bottom + 4}px`, maxHeight: `${Math.min(280, below - 12)}px` });
    }
  };

  const paint = () => {
    list.replaceChildren(...entries.map(optionNode));
    if (manualAllowed && !entries.some((e) => e.kind === 'customer') && input.value.trim() && selected === null) {
      const none = el('li', { className: 'combo-none', textContent: 'لا يوجد عميل مطابق' });
      none.setAttribute('role', 'presentation');
      list.prepend(none);
    }
    const current = active >= 0 ? list.querySelector(`#${id}-o${active}`) : null;
    if (!current) { input.removeAttribute('aria-activedescendant'); return; }
    input.setAttribute('aria-activedescendant', current.id);
    current.scrollIntoView({ block: 'nearest' });
  };

  const open = (query) => {
    entries = entriesFor(query);
    active = entries.findIndex((e) => e.kind === 'customer');
    if (active < 0) active = entries.length ? 0 : -1;
    paint();
    list.hidden = !entries.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
    if (!list.hidden) { placeList(); addEventListener('resize', placeList); addEventListener('scroll', placeList, true); }
  };
  const close = () => {
    list.hidden = true; active = -1;
    input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant');
    removeEventListener('resize', placeList); removeEventListener('scroll', placeList, true);
  };

  // ---- الحالة ----
  const sync = () => {
    manualBox.hidden = selected !== NEW;
    clear.hidden = !selected || !!paymentsLocked;
    combo.classList.toggle('has-value', !!selected);
  };

  /** ما كُتب في البحث يُنقل لحقول العميل الجديد: 11 رقماً = هاتف، وإلا نص بلا أرقام = اسم. */
  const prefillFromSearch = (query) => {
    const text = query.trim(), digits = digitsOf(text);
    if (digits.length === 11) { if (!phoneInput.value) phoneInput.value = digits; }
    else if (text && !digits && !nameInput.value) nameInput.value = text;
  };

  const choose = (entry) => {
    const query = input.value;
    if (entry.kind === NEW) {
      selected = NEW;
      if (!exceptional) prefillFromSearch(query);
      input.value = manualText;
    } else {
      selected = { id: entry.customer.id };
      input.value = labelOf(entry.customer);
    }
    close(); sync(); onChange();
    if (selected === NEW) nameInput.focus();
  };

  const reset = () => {
    selected = null; input.value = ''; sync(); onChange(); input.focus(); open('');
  };

  input.oninput = () => {
    if (selected !== null) selected = null;   // الكتابة تلغي الاختيار الحالي وتعود للبحث
    sync(); open(input.value); onChange();
  };
  input.onfocus = () => { if (!paymentsLocked) { if (selected) input.select(); open(selected ? '' : input.value); } };
  input.onblur = () => close();
  input.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) { open(selected ? '' : input.value); return; }
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length;
      paint();
    } else if (e.key === 'Enter') {
      if (!list.hidden && active >= 0) { e.preventDefault(); choose(entries[active]); } else e.preventDefault();
    } else if (e.key === 'Escape') {
      if (!list.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
    }
  };
  // mousedown (لا click) مع منع الافتراضي: يبقى التركيز في الحقل فلا تُغلق القائمة قبل الاختيار
  list.onmousedown = (e) => {
    e.preventDefault();
    const node = e.target.closest('.combo-opt');
    if (node) choose(entries[Number(node.dataset.index)]);
  };
  clear.onclick = reset;
  phoneInput.oninput = () => { phoneInput.value = digitsOf(phoneInput.value).slice(0, 11); onChange(); };
  nameInput.oninput = onChange;

  // ---- الحالة الابتدائية ----
  const initial = editing ? editing.customerId : preselectId;
  if (initial && customerById(initial)) { selected = { id: initial }; input.value = labelOf(customerById(initial)); }
  else if (manualAllowed && (exceptional || !customers.length)) { selected = NEW; input.value = manualText; }
  if (paymentsLocked) { input.disabled = true; input.title = 'لا يمكن تغيير العميل بعد تسجيل دفعات'; }
  sync();

  const current = () => {
    if (selected === NEW) return { name: nameInput.value.trim(), phone: phoneInput.value };
    return (selected && customerById(selected.id)) || { name: '', phone: '' };
  };

  const duplicateOf = (name, phone) => {
    const byPhone = phone && customers.find((c) => c.phone === phone);
    const byName = customers.find((c) => normText(c.name) === normText(name));
    return { match: byPhone || byName, reason: byPhone ? 'رقم الهاتف' : 'الاسم' };
  };

  /** يحدد العميل عند الحفظ: { customerId } لعميل موجود أو { newCustomer } لعميل جديد (مع سؤال عن عميل مطابق إن وُجد). */
  async function resolve() {
    if (!selected) throw new Error('اختر العميل أو أضف عميلاً جديداً');
    if (selected !== NEW) return { customerId: selected.id, newCustomer: null };
    const name = nameInput.value.trim();
    if (name.length < 2) throw new Error('اكتب اسم العميل');
    const phone = phoneRequired || phoneInput.value ? normalizePhone(phoneInput.value) : '';
    const { match, reason } = duplicateOf(name, phone);
    if (match) {
      const useExisting = await confirmDialog({
        title: 'عميل مطابق موجود',
        message: `يوجد عميل محفوظ بنفس ${reason}:\n«${labelOf(match)}»\nهل تريد استخدامه بدل إنشاء عميل جديد؟`,
        confirmText: 'استخدام العميل الموجود', cancelText: 'إنشاء عميل جديد',
      });
      if (useExisting) return { customerId: match.id, newCustomer: null };
    }
    return { customerId: null, newCustomer: { name, phone } };
  }

  return { fields: [el('label', { className: 'f combo-f' }, 'العميل ', combo)], manualBox, current, resolve };
}
