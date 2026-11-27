export function validateResult(value) {
  if (!value || typeof value !== 'object' || value.status === 'unclear') {
    throw new Error(value?.message || '图片中题目或条件不完整，请上传清晰、完整的题目。');
  }
  const string = (item, max = 10000) => typeof item === 'string' && item.trim().length > 0 && item.length <= max;
  if (!string(value.text) || !string(value.answer) || !Array.isArray(value.steps) || !value.steps.length || value.steps.length > 20 || !Array.isArray(value.concepts) || value.concepts.length > 12) throw new Error('解析格式不完整，请重试。');
  if (!value.steps.every((step) => step && string(step.title, 200) && string(step.body) && (step.formula == null || typeof step.formula === 'string' && step.formula.length <= 5000)) || !value.concepts.every((item) => string(item, 100))) throw new Error('解析步骤格式不完整，请重试。');
  const result = { text: value.text, answer: value.answer, concepts: value.concepts, steps: value.steps.map(({ title, body, formula }) => ({ title, body, formula: formula || '' })) };
  for (const field of ['approach', 'mistake', 'verification', 'practice', 'practiceHint']) result[field] = typeof value[field] === 'string' ? value[field].slice(0, 10000) : '';
  if (value.summary && typeof value.summary === 'object') {
    const fields = ['focus', 'assessment', 'construction'];
    if (fields.every((field) => string(value.summary[field], 4000))) result.summary = Object.fromEntries(fields.map((field) => [field, value.summary[field].trim()]));
  }
  return result;
}
