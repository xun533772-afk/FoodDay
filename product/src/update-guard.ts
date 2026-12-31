type Account = {
  ready: boolean
  preferencesSaved: boolean
  restoringSession?: boolean
  busy?: boolean
  readingSettings?: boolean
  recoveryPending?: boolean
  settingsConflict?: boolean
  authEmail?: string
  authPassword?: string
  recoveryPassword?: string
}
type Workspace = {
  dirty?: boolean
  editingMenu?: boolean
  editor?: unknown
  dialog?: unknown
  selected?: unknown
  showTransfer?: boolean
  awaitingWorkspace?: boolean
  status?: { ready: boolean; phase: string; pending?: number; confirmed?: number; held?: boolean } | null
}

// Do not expose any form contents or user identifiers to the service worker.
export function canRefresh(account: Account, book: Workspace) {
  const s = book.status
  return Boolean(
    account.ready && account.preferencesSaved && !account.restoringSession &&
    !account.busy && !account.readingSettings && !account.recoveryPending &&
    !account.settingsConflict && !account.authEmail && !account.authPassword &&
    !account.recoveryPassword && !book.dirty && !book.editingMenu && !book.editor &&
    !book.dialog && !book.selected && !book.showTransfer && !book.awaitingWorkspace &&
    (!s || (s.ready && s.phase === 'synced' && !s.pending && !s.confirmed && !s.held)),
  )
}
