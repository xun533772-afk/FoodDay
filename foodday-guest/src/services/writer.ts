export type GatePhase = 'active' | 'busy' | 'unsupported'
// One writer for all cooperating tabs on this origin, including account changes.
export function writerGate() {
  let generation = 0,
    release: (() => void) | undefined
  return {
    owns: () => !!release,
    stop() {
      generation++
      release?.()
      release = undefined
    },
    start(locks: Pick<LockManager, 'request'> | undefined, notify: (value: GatePhase) => void) {
      if (release) return
      const at = ++generation
      if (!locks) return notify('unsupported')
      const unavailable = () => {
        if (at !== generation) return
        release?.()
        release = undefined
        notify('unsupported')
      }
      try {
        void locks
          .request(
            'foodday:fe-g-preview:writer',
            { mode: 'exclusive', ifAvailable: true },
            async (lock) => {
              if (at !== generation) return
              if (!lock) return notify('busy')
              await new Promise<void>((resolve) => {
                release = resolve
                notify('active')
              })
            },
          )
          .catch(unavailable)
      } catch {
        unavailable()
      }
    },
  }
}
export const writer = writerGate()
export function writable() {
  return typeof window === 'undefined' || writer.owns()
}
export function requireWriter() {
  if (!writable()) throw Error('当前窗口未取得写入权')
}
