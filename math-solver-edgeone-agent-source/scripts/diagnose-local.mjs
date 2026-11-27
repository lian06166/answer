import { handleSolve } from '../server/solve.js';
for (const size of [2, 4, 8, 10]) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ subject: '数学', grade: '高二', style: '循序渐进', showMistakes: 'true', text: '' })) form.set(key, value);
  form.set('imageFile', new File([Buffer.alloc(size * 1024 * 1024, 137)], 'test.png', { type: 'image/png' }));
  try {
    const response = await handleSolve(new Request('http://localhost:4173/solver', { method: 'POST', body: form }), {}, () => { throw new Error('No upstream requests allowed'); });
    console.log(`${size} MB: HTTP ${response.status}`);
  } catch (error) { console.log(`${size} MB: ${error.name}: ${error.message}`); }
}
