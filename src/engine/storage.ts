// 엔진 경계 ①: 저장소. 앱이 globalThis.__duskStorage로 넣어 준 키-값 저장소만 쓴다(서버 없음).
type KV = { get(k: string): Promise<Uint8Array | null>; set(k: string, v: Uint8Array): Promise<void>; del(k: string): Promise<void>; keys(p: string): Promise<string[]> }
const kv = () => (globalThis as any).__duskStorage as KV;
const none = async () => null;
export class AutoStorage {
  isAccount = false
  realStorage: any = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : none) })
  async Init() {}
  async setItem(k: string, v: Uint8Array) { await kv().set(k, v); return null }
  async setItemConditional(k: string, v: Uint8Array, _e: string) { return this.setItem(k, v) }
  async getItem(k: string): Promise<any> { const v = await kv().get(k); return v ? Buffer.from(v) : null }
  async getItemWithEtag(k: string) { return { value: await this.getItem(k), data: await this.getItem(k), etag: null } }
  async getCacheItems(ks: readonly string[]) { return Promise.all(ks.map((k) => this.getItem(k))) }
  async setCacheItems(es: readonly { key: string; value: Uint8Array }[]) { for (const e of es) await this.setItem(e.key, e.value) }
  async keys(p = '') { return kv().keys(p) }
  async removeItem(k: string) { await kv().del(k) }
  async checkAccountSync() { return false }
  async createAuth() { return '' }
  async flushDatabase() {}
  listItem = this.keys
  async setItems(es: readonly { key: string; value: Uint8Array }[]) { for (const e of es) await this.setItem(e.key, e.value) }
  // 가져오기: 진행 알림은 서버가 없으니 바로 끝, 되돌리기는 이번에 새로 쓴 에셋만 지운다(엔진이 기존 에셋은 목록에서 뺀다)
  async observeImportProgress() { return () => {} }
  async prepareImportRollback() {}
  async cleanupImportAssets(keys: string[], _id: string, retain = false) { if (!retain) for (const k of keys) await this.removeItem(k); return {} }
  setDbEtag() {}
  getDbEtag() { return null }
}
// 원본에 있지만 앱에 해당 없는 서버 기능은 조용히 null
for (const n of ['refreshLiveFiles', 'getWriterLockState', 'patchItem']) (AutoStorage.prototype as any)[n] ??= none;
