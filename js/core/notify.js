// تنبيه من طبقات لا تعرف الواجهة (مثل قاعدة البيانات): يُرسَل حدثاً تلتقطه الواجهة وتعرضه بحوارها.
// إن لم يلتقطه أحد (أو لا توجد نافذة أصلاً) يُستعمل alert إن وُجدت كحل أخير حتى لا يضيع التنبيه.
export function notify(message) {
  const host = globalThis;
  if (typeof host.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    const handled = !host.dispatchEvent(new CustomEvent('app:notice', { cancelable: true, detail: { message } }));
    if (handled) return;
  }
  host.alert?.(message);
}
