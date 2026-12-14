import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { IPC } from '../shared/channels'
import type {
  AgentChunk,
  AnswerChunk,
  KnowmonAPI,
  LlmStatus,
  SummaryChunk,
  VaultChange
} from '../shared/types'

/** Subscribes to an event pushed from main and returns an unsubscribe function */
function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_e: Electron.IpcRendererEvent, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: KnowmonAPI = {
  vault: {
    pick: () => ipcRenderer.invoke(IPC.vaultPick),
    getCurrent: () => ipcRenderer.invoke(IPC.vaultGetCurrent),
    tree: () => ipcRenderer.invoke(IPC.vaultTree),
    assets: () => ipcRenderer.invoke(IPC.vaultAssets),
    onChange: (cb) => subscribe<VaultChange>(IPC.vaultChanged, cb)
  },
  notes: {
    read: (path) => ipcRenderer.invoke(IPC.notesRead, path),
    write: (path, content) => ipcRenderer.invoke(IPC.notesWrite, path, content),
    create: (path) => ipcRenderer.invoke(IPC.notesCreate, path),
    createFolder: (path) => ipcRenderer.invoke(IPC.notesCreateFolder, path),
    saveAttachment: (notePath, fileName, data) =>
      ipcRenderer.invoke(IPC.notesSaveAttachment, notePath, fileName, data),
    addFile: (folder, fileName, data) =>
      ipcRenderer.invoke(IPC.notesAddFile, folder, fileName, data),
    rename: (from, to) => ipcRenderer.invoke(IPC.notesRename, from, to),
    remove: (path) => ipcRenderer.invoke(IPC.notesRemove, path),
    list: () => ipcRenderer.invoke(IPC.notesList)
  },
  links: {
    backlinks: (path) => ipcRenderer.invoke(IPC.linksBacklinks, path),
    hybrid: (path) => ipcRenderer.invoke(IPC.linksHybrid, path)
  },
  search: {
    query: (q, limit) => ipcRenderer.invoke(IPC.searchQuery, q, limit)
  },
  graph: {
    get: () => ipcRenderer.invoke(IPC.graphGet)
  },
  timeline: {
    activity: (from, to) => ipcRenderer.invoke(IPC.timelineActivity, from, to)
  },
  settings: {
    getTime: () => ipcRenderer.invoke(IPC.settingsGetTime),
    setTime: (s) => ipcRenderer.invoke(IPC.settingsSetTime, s),
    getSemantic: () => ipcRenderer.invoke(IPC.settingsGetSemantic),
    setSemantic: (s) => ipcRenderer.invoke(IPC.settingsSetSemantic, s)
  },
  llm: {
    status: () => ipcRenderer.invoke(IPC.llmStatus),
    retry: () => ipcRenderer.invoke(IPC.llmRetry),
    onStatus: (cb) => subscribe<LlmStatus>(IPC.llmStatusChanged, cb),
    setSettings: (s) => ipcRenderer.invoke(IPC.llmSetSettings, s),
    setApiKey: (provider, key) => ipcRenderer.invoke(IPC.llmSetApiKey, provider, key),
    retrieve: (q, opts) => ipcRenderer.invoke(IPC.llmRetrieve, q, opts),
    summarize: (req) => ipcRenderer.invoke(IPC.llmSummarize, req),
    cancel: (id) => ipcRenderer.invoke(IPC.llmCancel, id),
    onSummary: (cb) => subscribe<SummaryChunk>(IPC.llmSummary, cb),
    ask: (req) => ipcRenderer.invoke(IPC.llmAsk, req),
    onAnswer: (cb) => subscribe<AnswerChunk>(IPC.llmAnswer, cb),
    agent: (req) => ipcRenderer.invoke(IPC.llmAgent, req),
    onAgent: (cb) => subscribe<AgentChunk>(IPC.llmAgentChunk, cb),
    confirm: (id, step, decision) => ipcRenderer.invoke(IPC.llmConfirm, id, step, decision)
  },
  export: {
    pdf: (opts) => ipcRenderer.invoke(IPC.exportPdf, opts)
  },
  git: {
    status: () => ipcRenderer.invoke(IPC.gitStatus),
    setup: (s) => ipcRenderer.invoke(IPC.gitSetup, s),
    commit: (message) => ipcRenderer.invoke(IPC.gitCommit, message),
    push: () => ipcRenderer.invoke(IPC.gitPush),
    suggestMessage: () => ipcRenderer.invoke(IPC.gitSuggest)
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
