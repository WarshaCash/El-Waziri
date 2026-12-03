/** بند حر: اسم مطلوب ووصف ومقاس اختياريان. */
export const freeKind = {
  id: 'free',
  label: 'بند حر (اسم/وصف/مقاس)',
  createOrder: 4,
  summary: () => 'اسم ووصف ومقاس يُكتبان يدوياً',
  normalize(def, raw) {
    const name = (raw.name || '').trim();
    if (!name) throw new Error('اسم البند مطلوب');
    const description = (raw.description || '').trim();
    const size = (raw.size || '').trim();
    return {
      specs: { name, description, size },
      description: description ? `${name}\n${description}` : name,
      sizeText: size,
    };
  },
};
