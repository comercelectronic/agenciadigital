// Diners del professor (action «ajut» de joc-resultats): node tests/ajuts.test.js
const Module = require('module'); const assert = require('assert');
const stores = {}; const mk = (n) => stores[n] || (stores[n] = { d: {}, async get(k) { return this.d[k] ? JSON.parse(this.d[k]) : null; }, async setJSON(k, v) { this.d[k] = JSON.stringify(v); }, async delete(k) { delete this.d[k]; }, async list({ prefix = '' } = {}) { return { blobs: Object.keys(this.d).filter(k => k.startsWith(prefix)).map(key => ({ key })) }; } });
const orig = Module._load; Module._load = function (r, ...a) { if (r === '@netlify/blobs') return { getStore: mk, connectLambda() {} }; return orig.call(this, r, ...a); };
process.env.TEACHER_PASSWORD = 'profe';
const { handler } = require('../netlify/functions/joc-resultats.js');
const call = async (b) => { const r = await handler({ httpMethod: 'POST', body: JSON.stringify(b) }); return { st: r.statusCode, j: JSON.parse(r.body) }; };
(async () => {
  const A = { classe: 'CM10-2B', id: 'alumne-0001' }, B = { classe: 'CM10-2B', id: 'alumne-0002' };
  await call({ action: 'submit', ...A, data: { nom: 'A' } }); await call({ action: 'submit', ...B, data: { nom: 'B' } });
  assert.equal((await call({ action: 'ajut', password: 'mal', import: 500, alumnes: [A] })).st, 401);
  assert.equal((await call({ action: 'ajut', password: 'profe', import: 0, alumnes: [A] })).st, 400);
  assert.equal((await call({ action: 'ajut', password: 'profe', import: 200000, alumnes: [A] })).st, 400);
  assert.equal((await call({ action: 'ajut', password: 'profe', import: 500, alumnes: [{ classe: 'x y', id: '1' }] })).st, 400);
  let r = await call({ action: 'ajut', password: 'profe', import: 500, motiu: 'Premi', alumnes: [A, B] }); assert.equal(r.st, 200); assert.equal(r.j.n, 2);
  await call({ action: 'ajut', password: 'profe', import: -100.4, alumnes: [A] });
  // la revisió d'un projecte no esborra els ajuts
  await call({ action: 'review', password: 'profe', ...A, task: 'pla-forn', status: 'approved', grade: 7 });
  r = await call({ action: 'reviews', ...A }); assert.equal(r.j.ajuts.length, 2); assert.equal(r.j.ajuts[0].import, 500); assert.equal(r.j.ajuts[1].import, -100); assert.equal(r.j.ajuts[0].motiu, 'Premi'); assert.ok(r.j.reviews['pla-forn']);
  assert.notEqual(r.j.ajuts[0].id, r.j.ajuts[1].id);
  r = await call({ action: 'reviews', ...B }); assert.equal(r.j.ajuts.length, 1);
  r = await call({ action: 'list', password: 'profe', classe: 'CM10-2B' }); assert.equal(r.j.results.find(x => x.id === A.id).ajuts.length, 2);
  console.log('✔ ajuts del professor al servidor');
})().catch(e => { console.error(e); process.exit(1); });
