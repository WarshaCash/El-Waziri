import { renderPrint } from './printView.js';

export const printingFeature = {
  id: 'printing',
  routes: [
    { path: '/print', title: 'الطباعة بالقوالب', render: renderPrint, navPath: '/invoices' },
  ],
};
