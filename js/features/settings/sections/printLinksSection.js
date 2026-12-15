import { el } from '../../../core/dom.js';
import { settingsCard } from './card.js';

/** روابط سريعة لشاشتي الطباعة (القوالب، والطابعات ومقاسات الورق) من داخل الإعدادات. */
export function printLinksSection() {
  return settingsCard('الطباعة: القوالب والطابعات', el('div', { className: 'actions' },
    el('a', { className: 'btn', href: '#/print/templates', textContent: 'قوالب الطباعة' }),
    el('a', { className: 'btn', href: '#/print/printers', textContent: 'الطابعات ومقاسات الورق' })));
}
