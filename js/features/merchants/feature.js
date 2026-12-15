import { renderMerchants } from './merchantsPage.js';

export const merchantsFeature = {
  id: 'merchants',
  routes: [{ path: '/merchants', title: 'فواتير التجار', render: renderMerchants }],
  nav: [{
    id: 'merchants', order: 25, label: 'التجار', path: '/merchants',
    icon: 'M3 9l1-5h16l1 5M3 9h18M5 9v11h14V9M9 20v-6h6v6',
  }],
};
