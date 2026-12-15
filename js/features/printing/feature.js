import { renderPrint } from './printView.js';
import { renderTemplates } from './templateAdmin.js';
import { renderPrinters } from './printerAdmin.js';
import { renderDesigner } from './designer.js';

export const printingFeature = {
  id: 'printing',
  routes: [
    { path: '/print', title: 'الطباعة بالقوالب', render: renderPrint, navPath: '/print/templates' },
    { path: '/print/templates', title: 'قوالب الطباعة', render: renderTemplates },
    { path: '/print/designer', title: 'مصمم قوالب الطباعة', render: renderDesigner, navPath: '/print/templates' },
    { path: '/print/printers', title: 'الطابعات ومقاسات الورق', render: renderPrinters },
  ],
  navSub: [
    { parent: 'settings', label: 'قوالب الطباعة', path: '/print/templates', order: 30 },
    { parent: 'settings', label: 'الطابعات ومقاسات الورق', path: '/print/printers', order: 40 },
  ],
};
