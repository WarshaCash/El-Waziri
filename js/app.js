// نقطة بدء التطبيق: تجمع الميزات المسجّلة وتشغّل الإطار. لا منطق عمل هنا.
// لإضافة ميزة جديدة: أنشئ features/<name>/feature.js وسجّلها في shell/registry.js.
import { FEATURES } from './shell/registry.js';
import { registerFeatures, buildNav, navigate } from './shell/router.js';
import { initChrome } from './shell/chrome.js';
import { initMobileNav } from './shell/mobileNav.js';
import { initResponsiveTables, initSheetFit } from './shell/responsiveTables.js';
import { registerPwa } from './shell/pwa.js';
import { startCloudSync } from './shell/cloudSync.js';
import { startAutoUpdate } from './shell/autoUpdate.js';

async function main() {
  registerFeatures(FEATURES);
  initChrome();
  initResponsiveTables(document.getElementById('view'));
  initSheetFit();
  registerPwa();
  startAutoUpdate();
  await startCloudSync();   // لا شيء يُعرض قبل دخول ناجح؛ القائمة تُبنى بعده حسب دور المستخدم
  buildNav(document.getElementById('nav'));
  initMobileNav();
  FEATURES.forEach((feature) => feature.onStart?.());
  addEventListener('hashchange', navigate);
  navigate();
}

main();
