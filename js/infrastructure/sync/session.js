// جلسة الدخول على هذا الجهاز (تنتهي بعد 30 يوماً أو بتغيير كلمة المرور). كلمة المرور نفسها لا تُحفظ في أي مكان.
const KEY = 'elwaziri.workshop.session';

export function loadSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    return saved && saved.expires > Date.now() ? saved.session : null;
  } catch { return null; }
}

export const saveSession = (reply) => {
  const value = JSON.stringify({ session: reply.session, expires: reply.expires });
  try { localStorage.setItem(KEY, value); } catch { /* بلا ذاكرة: يُطلب الدخول كل مرة */ }
};

export const clearSession = () => {
  try { localStorage.removeItem(KEY); } catch { /* لا يهم */ }
};
