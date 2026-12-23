// A small status document the page keeps in the artifact db (shared path, owner-written), so the owner and Claude can
// see from outside whether the autopilot is running, what it watches and what it last did. No private data is written.
type DocRef = { set(v: unknown): Promise<void> }
type Db = { doc(path: string): DocRef }
let docP: Promise<DocRef | null> | null = null
function statusDoc() {
  if (docP) return docP
  const bridgeUse = window.claude?.use // the artifact bridge's capability loader, not React's use()
  if (typeof bridgeUse !== 'function') return (docP = Promise.resolve(null))
  docP = (bridgeUse('db') as Promise<Db | null>).then((db) => (db ? db.doc('status/autopilot') : null)).catch(() => null)
  return docP
}
let last = 0
export async function heartbeat(v: Record<string, unknown>, force = false) {
  if (!force && Date.now() - last < 55_000) return
  last = Date.now()
  const d = await statusDoc()
  if (!d) return
  try { await d.set({ ...v, at: Date.now() }) } catch { /* not the owner, or offline */ }
}
