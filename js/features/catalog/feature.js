import { renderCatalog } from './catalogAdmin.js';

export const catalogFeature = {
  id: 'catalog',
  routes: [{ path: '/catalog', title: 'الأقسام والاستايلات', render: renderCatalog }],
  navSub: [{ parent: 'settings', label: 'الأقسام والاستايلات', path: '/catalog', order: 20 }],
};
