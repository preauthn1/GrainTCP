// TLS 记录跟踪器回归：readAtLeast 请求的最小字节数永远不能越过当前记录边界
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const src = fs.readFileSync(new URL('./GrainTCP.js', import.meta.url), 'utf8').replace(/^import .*$/m, '').replace(/^export class /m, 'class ').replace(/^export default[^;]+;/m, '').replace(/const CFG =/, 'globalThis.CFG =') + '\nglobalThis.__t={mkTls};';
const ctx = { TextDecoder, Uint8Array, ArrayBuffer, Promise, setTimeout, clearTimeout }; vm.createContext(ctx); vm.runInContext(src, ctx); const { mkTls } = ctx.__t;
let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) >>> 0) % n;
for (let iter = 0; iter < 300; iter++) {
  const recs = []; for (let i = 0, k = 1 + rnd(40); i < k; i++) { const len = rnd(5) === 0 ? rnd(64) : rnd(16385); const r = new Uint8Array(5 + len); r.set([20 + rnd(5), 3, rnd(5), len >> 8, len & 255]); recs.push(r); }
  const all = new Uint8Array(recs.reduce((a, r) => a + r.length, 0)); let o = 0; const bounds = []; for (const r of recs) { all.set(r, o); o += r.length; bounds.push(o); }
  const t = mkTls(); t.up(new Uint8Array([22, 3, 1, 0, 5])); assert.equal(t.on, true);
  for (let p = 0; p < all.length;) { const min = t.min(); const nextB = bounds.find(b => b > p); assert.ok(p + min <= nextB, `iter ${iter}: min ${min} at ${p} crosses ${nextB}`);
    const n = Math.min(all.length - p, min + rnd(70000)); t.feed(all.subarray(p, p + n)); p += n; }
  assert.equal(t.on, true); assert.equal(t.min(), 1);
}
{ const t = mkTls(); t.up(new Uint8Array([0x47, 0x45, 0x54])); assert.equal(t.on, false); assert.equal(t.min(), 1); }
{ const t = mkTls(); t.up(new Uint8Array([22, 3, 1])); t.feed(new Uint8Array([0x48, 0x54, 0x54, 0x50])); assert.equal(t.on, false); assert.equal(t.min(), 1); }
{ const t = mkTls(); t.up(new Uint8Array([22, 3, 1])); t.feed(new Uint8Array([23, 3, 3, 0xff, 0xff])); assert.equal(t.on, false, 'oversized record disables tracking'); }
console.log('ok tls tracker: 300 random record streams, fallbacks');
