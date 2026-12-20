import { renderSecurity } from './securityPage.js';

export const securityFeature = {
  id: 'security',
  routes: [{ path: '/security', title: 'المستخدمون والأمان', render: renderSecurity }],
  nav: [{
    id: 'security', order: 95, label: 'المستخدمون والأمان', path: '/security',
    icon: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  }],
};
