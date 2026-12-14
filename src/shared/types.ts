// Data types and the IPC interface contract. Changes need the user's approval.
// Every path is a posix path relative to the vault root (for example "日記/2026-10-06.md").

export type NoteEventKind = 'create' | 'edit' | 'open'

export interface Note {
  id: number
  path: string
  title: string
  createdAt: number // ms epoch
  modifiedAt: number // ms epoch
  eventDate: string | null // YYYY-MM-DD
  contentHash: string
}

export interface NoteEvent {
  noteId: number
  ts: number
  kind: NoteEventKind
}

/** Compact data for note lists (autocompletion, Quick switcher, clicking links) */
export interface NoteSummary {
  path: string
  title: string
  eventDate: string | null
  modifiedAt: number
}

/** A piece of text; match = true marks a search hit or the link itself (highlighted by the renderer) */
export interface TextSegment {
  text: string
  match: boolean
}

export interface Backlink {
  path: string // source note
  title: string
  line: number // 1-based
  context: TextSegment[] // the line's text, with match = true on the link
}

export interface SearchHit {
  path: string
  title: string
  snippet: TextSegment[]
}

/** Graph edge types */
export type LinkType = 'wikilink' | 'same_session' | 'same_day' | 'sequence' | 'semantic'

export interface GraphNode {
  path: string
  title: string
  eventDate: string | null
  /** Dates with create / edit events (local time zone YYYY-MM-DD, ascending), for the graph's "written time" filter */
  activeDays: string[]
}

export interface GraphEdge {
  source: string // note path
  target: string
  type: LinkType
  weight: number
}

/** Graph data: only notes that exist; wikilink targets not yet created are left out. A pair of notes may have edges of several types. */
export interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

/** Events for the timeline's "written time" mode */
export interface ActivityEvent {
  path: string
  title: string
  ts: number
  kind: 'create' | 'edit'
}

/** A note in the time context */
export interface TimeContextNote {
  path: string
  title: string
  eventDate: string | null
}

/** One work session in which the note was edited */
export interface TimeContextSession {
  /** First and last edit event of the whole session (ms epoch) */
  start: number
  end: number
  /** Notes edited in the session, this one included */
  noteCount: number
  /** More than sessionMaxNotes notes: treated as a batch, produces no Session edges, notes not listed */
  batch: boolean
  /** Other notes edited in the session, by first edit (empty when batch) */
  notes: TimeContextNote[]
}

/** The time part of a note's Hybrid links (sessions, same day, sequence neighbors) */
export interface TimeContext {
  eventDate: string | null
  /** Sequence: the neighbors among dated notes in the same folder */
  previous: TimeContextNote | null
  next: TimeContextNote | null
  /** Same day: event dates within sameDayWindowDays, nearest first, then by path */
  sameDay: TimeContextNote[]
  /** Sessions that edited this note, newest first */
  sessions: TimeContextSession[]
}

/** A semantically similar note */
export interface SimilarNote {
  path: string
  title: string
  /** Cosine similarity 0–1 */
  similarity: number
}

/** Everything the right panel's Hybrid links tab shows (added with the user's approval, 2026-12-14) */
export interface HybridLinks extends TimeContext {
  /** Up to 3 most similar notes at or above semanticThreshold; null = this note has no vector yet */
  similar: SimilarNote[] | null
}

/** Time edge parameters, stored in <vault>/.knowmon/settings.json */
export interface TimeSettings {
  /** A gap between edits longer than this many minutes starts a new session */
  sessionGapMinutes: number
  /** A session editing more notes than this is treated as a batch operation and produces no same_session edges */
  sessionMaxNotes: number
  /** event_dates at most this many days apart count as same_day (0 = the same day) */
  sameDayWindowDays: number
}

/** Semantic edge parameters, stored in <vault>/.knowmon/settings.json */
export interface SemanticSettings {
  /** Similarity (0–1) threshold */
  semanticThreshold: number
  /** Maximum number of notes each note links to */
  semanticMaxPerNote: number
}

/** Cloud chat providers (chat only; embeddings always use Ollama) */
export type CloudProvider = 'openai' | 'gemini' | 'custom'
export type ChatProvider = 'ollama' | CloudProvider

/** Ollama connection and models, plus the cloud chat provider; stored in the app's userData/settings.json (per machine) */
export interface LlmSettings {
  /** Ollama address (embeddings; also chat when provider = ollama) */
  baseUrl: string
  /** Ollama chat model */
  chatModel: string
  embedModel: string
  /** The provider used for chat, default 'ollama' */
  provider: ChatProvider
  /** The model id chosen for each cloud provider */
  cloudModels: Partial<Record<CloudProvider, string>>
  /** The API address when provider = custom (https, or loopback http) */
  customBaseUrl: string
  /** Used when provider = ollama */
  ollamaLimits: ChatLimits
  /** Shared by the cloud providers (OpenAI, Gemini, custom) */
  cloudLimits: ChatLimits
}

/** Context length and output limit for chat */
export interface ChatLimits {
  /** Context length (tokens). Sent to Ollama as num_ctx; also scales the character budgets for note content */
  contextTokens: number
  /** Maximum tokens per reply; null = model default */
  maxOutputTokens: number | null
}

export interface LlmStatus {
  /** The current chat provider is available (summaries, Q&A, Agent) */
  online: boolean
  /** Ollama is online (embeddings, semantic search, semantic edges) */
  ollamaOnline: boolean
  /** Problems that block chat (offline, bad API key, model not downloaded and so on), shown to the user */
  error: string | null
  /** Problems that only affect embeddings (such as Ollama offline in cloud mode), shown as a notice */
  embedError: string | null
  /** Models downloaded in Ollama */
  models: string[]
  /** Model ids available from the current cloud provider (empty when they can't be listed; manual entry still works) */
  cloudModels: string[]
  /** Which cloud providers have a saved API key (the key itself is never sent to the renderer) */
  apiKeys: Record<CloudProvider, boolean>
  /** false: the OS has no keyring, so API keys are only obfuscated on disk */
  keyEncrypted: boolean
  settings: LlmSettings
  /** Embedding progress: notes done / notes with content */
  embedded: number
  total: number
  /** Embedding is running in the background */
  busy: boolean
}

export interface RetrieveOptions {
  /** Default 20 */
  limit?: number
  /** YYYY-MM-DD, inclusive at both ends; by event_date, or the last modified date when there is none */
  from?: string
  to?: string
  /** Add graph neighbors of the top results, default true */
  expand?: boolean
}

export interface RetrieveHit {
  path: string
  title: string
  score: number
  /** Starting line of the most relevant passage (1-based) */
  line: number
  snippet: TextSegment[]
  /** Which sources matched this note */
  via: ('fulltext' | 'vector' | 'graph')[]
}

export interface RetrieveResult {
  hits: RetrieveHit[]
  /** false means no vectors were used this time (Ollama offline or not built yet) */
  vector: boolean
}

export interface SummaryRequest {
  path: string
  /** When set, only this selected text is summarized (path provides the title and context) */
  selection?: string
  /** Summary language, default 'zh-TW' */
  language?: SummaryLanguage
}

export type SummaryLanguage = 'zh-TW' | 'en'

export interface SummaryChunk {
  id: string
  delta: string
  done: boolean
  error?: string
}

/** Date range (YYYY-MM-DD, inclusive at both ends) */
export interface DateRange {
  from: string
  to: string
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface AskRequest {
  question: string
  /** Earlier Q&A (oldest → newest), used only as conversation context */
  history?: ChatTurn[]
  /** Time range. undefined = parse it from the question; null = the user removed the range, no filter */
  range?: DateRange | null
}

export interface AskSource {
  /** Citation number [n] in the answer (1-based) */
  n: number
  path: string
  title: string
  /** Starting line of the passage (1-based) */
  line: number
  snippet: TextSegment[]
  /** event_date, or the last modified date when there is none */
  date: string
}

export interface AnswerChunk {
  id: string
  delta: string
  done: boolean
  error?: string
  /** Pushed once when retrieval finishes (before the first chunk) */
  sources?: AskSource[]
  /** The time range actually applied, pushed with sources; null = not filtered */
  range?: DateRange | null
  /** false = no vectors were used this time, pushed with sources */
  vector?: boolean
  /** Sent with done: the numbers actually cited in the answer */
  cited?: number[]
}

export type AgentToolName =
  'search_notes' | 'get_note' | 'get_neighbors' | 'list_notes_in_range' | 'create_note' | 'add_tags'

export interface AgentRequest {
  task: string
  /** Earlier tasks and final answers (oldest → newest), used only as context */
  history?: ChatTurn[]
}

/** A write tool's proposal, waiting for the user's confirmation */
export type AgentProposal =
  | { kind: 'create_note'; path: string; content: string; missingLinks: string[] }
  | {
      kind: 'add_tags'
      path: string
      title: string
      tags: string[]
      /** The frontmatter before and after the change (before is an empty string when there is no frontmatter) */
      before: string
      after: string
    }

export interface AgentStep {
  /** Step number (0-based), used by confirm */
  index: number
  tool: AgentToolName
  args: Record<string, unknown>
  status: 'running' | 'done' | 'error' | 'confirm' | 'applied' | 'rejected'
  /** A one-line description for the user */
  label: string
  /** Notes in the result (clickable) */
  notes: { path: string; title: string }[]
  error?: string
  /** Present when status = 'confirm'; applied / rejected keep the last version */
  proposal?: AgentProposal
}

export interface AgentChunk {
  id: string
  /** Text from the model (explanations between tool calls, or the final answer) */
  delta: string
  done: boolean
  error?: string
  /** A new or updated step (replacing the one with the same index) */
  step?: AgentStep
}

export interface AgentDecision {
  approved: boolean
  /** The proposal as edited by the user (only create_note's path / content and add_tags' tags can change) */
  edited?: AgentProposal
}

export interface TreeNode {
  name: string
  path: string
  kind: 'file' | 'folder'
  children?: TreeNode[]
}

export interface VaultChange {
  type: 'add' | 'change' | 'unlink'
  path: string
}

/** Kind of an uncommitted change shown in the git dialog (added with the user's approval, 2026-12-14) */
export type GitChangeKind = 'added' | 'modified' | 'deleted' | 'renamed'

/** Git sync state of the vault (added with the user's approval, 2026-12-14) */
export interface GitStatus {
  /** git could be run (`git --version` works) */
  available: boolean
  /** The vault root is itself the top level of a git repository */
  repo: boolean
  /** Set when the vault sits inside another repository: its top level (sync is refused) */
  parentRepo: string | null
  branch: string | null
  /** URL of `origin`, null when none */
  remote: string | null
  /** user.name / user.email as git resolves them for this repo; null when either is missing */
  identity: { name: string; email: string } | null
  /** Uncommitted changes outside `.knowmon/` (vault-relative paths) */
  changes: { path: string; kind: GitChangeKind }[]
  /** There are uncommitted changes anywhere, `.knowmon/` included (whether Commit is enabled) */
  dirty: boolean
  /** Commits not pushed yet; null when the branch has no upstream (never pushed) */
  ahead: number | null
}

/** Git sync setup (added with the user's approval, 2026-12-14) */
export interface GitSetup {
  /** Sets or replaces `origin`; an empty string removes it */
  remote?: string
  /** Written to the repo's local config (`git config user.name/user.email`) */
  name?: string
  email?: string
}

/** Options for exporting the print layout to PDF (added with the user's approval, 2026-11-30) */
export interface PdfExportOptions {
  /** Suggested file name for the Save dialog; ".pdf" is added if missing, path separators are removed */
  fileName: string
  landscape?: boolean
  /** "n / N" page numbers in the footer */
  pageNumbers?: boolean
}

export interface KnowmonAPI {
  vault: {
    pick(): Promise<string | null> // folder picker dialog
    getCurrent(): Promise<string | null> // the last opened vault
    tree(): Promise<TreeNode>
    /** Every image and PDF in the vault (vault-relative, sorted), for `![[name.png]]` embeds (added with the user's approval, 2026-12-14) */
    assets(): Promise<string[]>
    onChange(cb: (c: VaultChange) => void): () => void
  }
  notes: {
    read(path: string): Promise<string> // records an open event
    write(path: string, content: string): Promise<void>
    create(path: string): Promise<void>
    createFolder(path: string): Promise<void>
    /**
     * Saves an image pasted or dropped into a note, or an image or PDF chosen with "Insert file", in the note's folder
     * (no attachments/ folder since 2026-12-14, approved), adding a number on a name clash and never overwriting.
     * Returns the vault-relative path it was saved to.
     * (Added with the user's approval, 2026-10-20; PDFs accepted since 2026-12-04, also approved.)
     */
    saveAttachment(notePath: string, fileName: string, data: Uint8Array): Promise<string>
    /**
     * Copies a Markdown note, PDF or image into a vault folder ('' = the root), from "Add file" in the sidebar header
     * or the file tree. A number is added on a name clash, never overwriting; a note is indexed as a new note.
     * Returns the vault-relative path. (Added with the user's approval, 2026-12-04; images accepted since 2026-12-14, also approved.)
     */
    addFile(folder: string, fileName: string, data: Uint8Array): Promise<string>
    rename(from: string, to: string): Promise<void>
    remove(path: string): Promise<void>
    list(): Promise<NoteSummary[]>
  }
  links: {
    backlinks(path: string): Promise<Backlink[]>
    /** The note's time links and similar notes for the Hybrid links tab; an unknown path gives an empty result */
    hybrid(path: string): Promise<HybridLinks>
  }
  search: {
    query(q: string, limit?: number): Promise<SearchHit[]>
  }
  graph: {
    get(): Promise<GraphData>
  }
  timeline: {
    /** create / edit events in [from, to), sorted by time */
    activity(from: number, to: number): Promise<ActivityEvent[]>
  }
  settings: {
    getTime(): Promise<TimeSettings>
    /** Writes and returns the values actually applied (after clamping); time edges are recomputed */
    setTime(s: Partial<TimeSettings>): Promise<TimeSettings>
    getSemantic(): Promise<SemanticSettings>
    /** Writes and returns the values actually applied (after clamping); semantic edges are recomputed */
    setSemantic(s: Partial<SemanticSettings>): Promise<SemanticSettings>
  }
  llm: {
    status(): Promise<LlmStatus>
    /** Re-checks the connection and resumes embedding */
    retry(): Promise<LlmStatus>
    onStatus(cb: (s: LlmStatus) => void): () => void
    setSettings(s: Partial<LlmSettings>): Promise<LlmStatus>
    /** Saves a cloud provider's API key (null or an empty string = delete); keys are write-only */
    setApiKey(provider: CloudProvider, key: string | null): Promise<LlmStatus>
    retrieve(query: string, opts?: RetrieveOptions): Promise<RetrieveResult>
    /** Starts a streaming summary and returns a request id; chunks are pushed through onSummary */
    summarize(req: SummaryRequest): Promise<string>
    cancel(id: string): Promise<void>
    onSummary(cb: (c: SummaryChunk) => void): () => void
    /** Starts streaming an answer and returns a request id; chunks are pushed through onAnswer. Cancel with cancel(id) */
    ask(req: AskRequest): Promise<string>
    onAnswer(cb: (c: AnswerChunk) => void): () => void
    /** Starts an agent task and returns a request id; progress is pushed through onAgent. Cancel with cancel(id) */
    agent(req: AgentRequest): Promise<string>
    onAgent(cb: (c: AgentChunk) => void): () => void
    /** Answers a write proposal (AgentStep.status = 'confirm') */
    confirm(id: string, step: number, decision: AgentDecision): Promise<void>
  }
  /** Git sync: commit and push the vault with the system git (added with the user's approval, 2026-12-14) */
  git: {
    status(): Promise<GitStatus>
    /** `git init` when needed, adds the ignore lines to .gitignore, then applies the setup */
    setup(s: GitSetup): Promise<GitStatus>
    /** Stages everything (`git add -A`) and commits; throws when there is nothing to commit */
    commit(message: string): Promise<GitStatus>
    /** `git push -u origin HEAD` */
    push(): Promise<GitStatus>
    /** A one-line English message from the staged diff, made by the current chat provider */
    suggestMessage(): Promise<string>
  }
  export: {
    /**
     * Prints the window's print layout (#print-root) to PDF and saves it where the user picks.
     * Returns the saved path, or null when the Save dialog is cancelled. (Added with the user's approval, 2026-11-30.)
     */
    pdf(opts: PdfExportOptions): Promise<string | null>
  }
}
