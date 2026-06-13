import { useState, useRef, useEffect, ChangeEvent, FormEvent, useCallback } from 'react'
import ReactMarkdown from 'react-markdown'
import Header from './Header'
import './Dashboard.scss'

const API = 'http://localhost:5000'

type Tool = 'auto' | 'ebsa' | 'pspa' | 'spic'

interface Thread {
  thread_id: string
  title: string
  created_at?: string
}

interface HistoryTurn {
  role: 'user' | 'assistant'
  content: string | Record<string, unknown>
}

interface Condition {
  name: string
  icd11_code: string
  dsm5_code?: string
  likelihood: string
  reasoning: string
}

interface RiskAssessment {
  suicidal_ideation: string
  self_harm_risk: string
  harm_to_others: string
  protective_factors?: string[]
}

interface InteractionResult {
  drug1: string
  drug2: string
  severity: string
  interaction_found: boolean
  rxnorm_description?: string
}

interface Source {
  label: string
  url: string
  type: string
}

interface AnalysisData {
  tool: Tool
  symptom_analysis?: {
    possible_conditions?: Condition[]
    red_flags?: { symptom: string; associated_condition: string; action: string }[]
    recommended_tests?: { test: string; reason: string; test_type?: string }[]
    risk_assessment?: RiskAssessment
    psychiatric_formulation?: {
      predisposing: string[]
      precipitating: string[]
      protective: string[]
    }
  }
  icd11_results?: { code?: string; description?: string; name?: string }[]
  pubmed_results?: { title?: string; url?: string; abstract?: string }[]
  interaction_results?: InteractionResult[]
  pseudoscience_flags?: { substance: string; reason: string }[]
  all_sources?: Source[]
}

interface Message {
  role: 'user' | 'assistant'
  text: string
  analysisData?: AnalysisData
}

const SEVERITY_COLORS: Record<string, string> = {
  high: '#dc2626',
  HIGH: '#dc2626',
  CONTRAINDICATED: '#7c1d1d',
  MODERATE: '#d97706',
  moderate: '#d97706',
  medium: '#d97706',
  LOW: '#16a34a',
  low: '#16a34a',
  NONE: '#6b7280',
  none_reported: '#6b7280',
  imminent: '#7c1d1d',
}

function SeverityBadge({ value }: { value: string }) {
  const color = SEVERITY_COLORS[value] ?? '#667eea'
  return (
    <span className="severity-badge" style={{ background: `${color}1a`, color }}>
      {value.toUpperCase()}
    </span>
  )
}

function RightPanelEBSA({ data }: { data: AnalysisData }) {
  const analysis = data.symptom_analysis
  const conditions = analysis?.possible_conditions ?? []
  const redFlags = analysis?.red_flags ?? []
  const tests = analysis?.recommended_tests ?? []
  const icd = data.icd11_results ?? []
  const pubmed = data.pubmed_results ?? []

  return (
    <div className="panel-card">
      <h2 className="panel-title">Medical Intelligence</h2>

      {conditions.length > 0 && (
        <div className="panel-section">
          <span className="panel-section__label">Clinical Assessment</span>
          {conditions.map((c, i) => (
            <div key={i} className="assessment-item">
              <span className="assessment-item__title">{c.name}</span>
              <SeverityBadge value={c.likelihood} />
            </div>
          ))}
        </div>
      )}

      {icd.length > 0 && (
        <div className="panel-section">
          <span className="panel-section__label">ICD-11 Targets</span>
          <ul className="icd-list">
            {icd.slice(0, 6).map((item, i) => (
              <li key={i} className="icd-item">
                {item.code && <strong>{item.code}</strong>} {item.description ?? item.name ?? ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      {redFlags.length > 0 && (
        <div className="panel-section">
          <span className="panel-section__label" style={{ color: '#dc2626' }}>Red Flags</span>
          {redFlags.map((f, i) => (
            <div key={i} className="assessment-item">
              <span className="assessment-item__title">{f.symptom}</span>
            </div>
          ))}
        </div>
      )}

      {tests.length > 0 && (
        <div className="panel-section">
          <span className="panel-section__label">Recommended Tests</span>
          <ul className="icd-list">
            {tests.map((t, i) => (
              <li key={i} className="icd-item">{t.test}</li>
            ))}
          </ul>
        </div>
      )}

      {pubmed.length > 0 && (
        <div className="panel-section">
          <span className="panel-section__label">PubMed Evidence</span>
          <div className="pubmed-links">
            {pubmed.slice(0, 4).map((p, i) => (
              <a key={i} href={p.url ?? '#'} target="_blank" rel="noreferrer" className="pubmed-link">
                {p.title ?? 'View article'}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function RightPanelPSPA({ data }: { data: AnalysisData }) {
  const analysis = data.symptom_analysis
  const conditions = analysis?.possible_conditions ?? []
  const risk = analysis?.risk_assessment
  const formulation = analysis?.psychiatric_formulation
  const tests = analysis?.recommended_tests ?? []

  return (
    <div className="panel-card">
      <h2 className="panel-title">Psychiatric Assessment</h2>

      {risk && (
        <div className="panel-section">
          <span className="panel-section__label">Risk Assessment</span>
          <div className="assessment-item">
            <span className="assessment-item__title">Suicidal Ideation</span>
            <SeverityBadge value={risk.suicidal_ideation} />
          </div>
          <div className="assessment-item">
            <span className="assessment-item__title">Self-Harm Risk</span>
            <SeverityBadge value={risk.self_harm_risk} />
          </div>
          <div className="assessment-item">
            <span className="assessment-item__title">Harm to Others</span>
            <SeverityBadge value={risk.harm_to_others} />
          </div>
        </div>
      )}

      {conditions.length > 0 && (
        <div className="panel-section">
          <span className="panel-section__label">Possible Conditions</span>
          {conditions.map((c, i) => (
            <div key={i} className="assessment-item">
              <span className="assessment-item__title">{c.name} {c.dsm5_code ? `(${c.dsm5_code})` : ''}</span>
              <SeverityBadge value={c.likelihood} />
            </div>
          ))}
        </div>
      )}

      {formulation && (
        <div className="panel-section">
          <span className="panel-section__label">Biopsychosocial Formulation</span>
          {formulation.precipitating?.length > 0 && (
            <div className="icd-item">
              <strong>Precipitating:</strong> {formulation.precipitating.join(', ')}
            </div>
          )}
          {formulation.protective?.length > 0 && (
            <div className="icd-item">
              <strong>Protective:</strong> {formulation.protective.join(', ')}
            </div>
          )}
        </div>
      )}

      {tests.length > 0 && (
        <div className="panel-section">
          <span className="panel-section__label">Assessments & Tests</span>
          <ul className="icd-list">
            {tests.map((t, i) => (
              <li key={i} className="icd-item">
                {t.test} {t.test_type && <em>({t.test_type})</em>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function RightPanelSPIC({ data }: { data: AnalysisData }) {
  const interactions = data.interaction_results ?? []
  const flags = data.pseudoscience_flags ?? []
  const sources = data.all_sources ?? []

  return (
    <div className="panel-card">
      <h2 className="panel-title">Interaction Report</h2>

      {interactions.length > 0 && (
        <div className="panel-section">
          <span className="panel-section__label">Drug Pair Analysis</span>
          {interactions.map((ix, i) => (
            <div key={i} className="assessment-item" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                <span className="assessment-item__title">{ix.drug1} + {ix.drug2}</span>
                <SeverityBadge value={ix.severity} />
              </div>
              {ix.rxnorm_description && (
                <span style={{ fontSize: 12, color: '#555' }}>{ix.rxnorm_description}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {flags.length > 0 && (
        <div className="panel-section">
          <span className="panel-section__label" style={{ color: '#d97706' }}>Unverified Substances</span>
          {flags.map((f, i) => (
            <div key={i} className="assessment-item">
              <span className="assessment-item__title">{f.substance}</span>
              <SeverityBadge value="FLAGGED" />
            </div>
          ))}
        </div>
      )}

      {sources.length > 0 && (
        <div className="panel-section">
          <span className="panel-section__label">Sources</span>
          <div className="pubmed-links">
            {sources.slice(0, 6).map((s, i) => (
              <a key={i} href={s.url} target="_blank" rel="noreferrer" className="pubmed-link">
                {s.label}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function RightPanel({ data }: { data: AnalysisData | null }) {
  if (!data) {
    return (
      <div className="panel-card">
        <h2 className="panel-title">Medical Intelligence</h2>
        <p style={{ color: '#777', fontSize: 14 }}>Analysis results will appear here after you submit a query.</p>
      </div>
    )
  }
  if (data.tool === 'pspa') return <RightPanelPSPA data={data} />
  if (data.tool === 'spic') return <RightPanelSPIC data={data} />
  return <RightPanelEBSA data={data} />
}

function Dashboard() {
  const [tool, setTool] = useState<Tool>('ebsa')
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [progressSteps, setProgressSteps] = useState<string[]>([])
  const [threads, setThreads] = useState<Thread[]>([])
  const [currentThreadId, setCurrentThreadId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [streamingText, setStreamingText] = useState('')
  const [analysisData, setAnalysisData] = useState<AnalysisData | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => { scrollToBottom() }, [messages, streamingText, scrollToBottom])

  const loadThreads = useCallback(async () => {
    try {
      const res = await fetch(`${API}/threads`, { credentials: 'include' })
      if (res.ok) setThreads(await res.json())
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    fetch(`${API}/me`, { credentials: 'include' }).catch(() => {})
    loadThreads()
  }, [loadThreads])

  const loadThread = useCallback(async (threadId: string) => {
    try {
      const res = await fetch(`${API}/thread/${threadId}`, { credentials: 'include' })
      if (!res.ok) return
      const history: HistoryTurn[] = await res.json()
      const loaded: Message[] = history.map(turn => {
        if (turn.role === 'user') {
          return { role: 'user', text: turn.content as string }
        }
        const content = turn.content as Record<string, unknown>
        const text = (content?.query_response as string) ?? ''
        const data: AnalysisData = {
          tool,
          symptom_analysis: content?.symptom_analysis as AnalysisData['symptom_analysis'],
          icd11_results: content?.icd11_results as AnalysisData['icd11_results'],
          pubmed_results: content?.pubmed_results as AnalysisData['pubmed_results'],
          interaction_results: content?.interaction_results as AnalysisData['interaction_results'],
          all_sources: content?.all_sources as AnalysisData['all_sources'],
        }
        return { role: 'assistant', text, analysisData: data }
      })
      setMessages(loaded)
      const lastAssistant = [...loaded].reverse().find(m => m.role === 'assistant')
      if (lastAssistant?.analysisData) setAnalysisData(lastAssistant.analysisData)
    } catch { /* ignore */ }
  }, [tool])

  const handleThreadClick = useCallback((threadId: string) => {
    setCurrentThreadId(threadId)
    setStreamingText('')
    setProgressSteps([])
    loadThread(threadId)
  }, [loadThread])

  const handleNewConsultation = useCallback(() => {
    setCurrentThreadId(null)
    setMessages([])
    setStreamingText('')
    setProgressSteps([])
    setAnalysisData(null)
  }, [])

  const resolvedTool = useCallback((selected: Tool): Tool => {
    if (selected === 'auto') return 'ebsa'
    return selected
  }, [])

  const handleSubmit = useCallback(async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const query = input.trim()
    if (!query || loading) return

    setInput('')
    setLoading(true)
    setStreamingText('')
    setProgressSteps(['Connecting...'])

    const threadId = currentThreadId ?? crypto.randomUUID()
    if (!currentThreadId) setCurrentThreadId(threadId)

    setMessages(prev => [...prev, { role: 'user', text: query }])

    abortRef.current = new AbortController()

    try {
      const res = await fetch(`${API}/analyze`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, thread_id: threadId, tool: resolvedTool(tool) }),
        signal: abortRef.current.signal,
      })

      if (!res.ok || !res.body) throw new Error('Stream failed')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let accumulated = ''
      let finalData: AnalysisData | null = null
      let activeTool: Tool = resolvedTool(tool)

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })

        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''

        for (const line of lines) {
          if (!line.startsWith('data:')) continue
          const raw = line.slice(5).trim()
          if (!raw) continue
          try {
            const event = JSON.parse(raw)
            if (event.type === 'tool_selected') {
              activeTool = event.tool as Tool
              setProgressSteps(prev => [...prev, `Auto-selected: ${event.tool.toUpperCase()}`])
            } else if (event.type === 'progress') {
              setProgressSteps(prev => [...prev, event.message ?? ''])
            } else if (event.type === 'chat_stream') {
              accumulated += event.token ?? ''
              setStreamingText(accumulated)
            } else if (event.type === 'done') {
              if (event.data) {
                finalData = { tool: activeTool, ...event.data }
                setAnalysisData(finalData)
              }
            }
          } catch { /* malformed SSE line */ }
        }
      }

      const assistantMsg: Message = {
        role: 'assistant',
        text: accumulated,
        analysisData: finalData ?? undefined,
      }
      setMessages(prev => [...prev, assistantMsg])
      setStreamingText('')
      loadThreads()
    } catch (err: unknown) {
      if ((err as Error)?.name !== 'AbortError') {
        setMessages(prev => [...prev, { role: 'assistant', text: 'An error occurred. Please try again.' }])
      }
      setStreamingText('')
      setProgressSteps([])
    } finally {
      setLoading(false)
    }
  }, [input, loading, currentThreadId, tool, resolvedTool, loadThreads])

  const navMenu = [
    { label: 'Auto', href: '#', onClick: () => setTool('auto') },
    { label: 'EBSA', href: '#', onClick: () => setTool('ebsa') },
    { label: 'PSPA', href: '#', onClick: () => setTool('pspa') },
    { label: 'SPIC', href: '#', onClick: () => setTool('spic') },
  ]

  const toolLabel: Record<Tool, string> = {
    auto: 'Auto — Evidence-Based Symptom Analysis',
    ebsa: 'Evidence-Based Symptom Analysis',
    pspa: 'Psychiatric Symptom Pattern Analysis',
    spic: 'Smart Prescription Interaction Check',
  }

  return (
    <div className="dashboard">
      <div className="dashboard-layout">
        <aside className="left-panel">
          <div className="brand-block">
            <span className="brand-label">Health.AI</span>
          </div>

          <button className="new-consultation-button" onClick={handleNewConsultation}>
            + NEW CONSULTATION
          </button>

          <div className="sidebar-section">
            <p className="sidebar-section__label">Recent consultations</p>
            <ul className="sidebar-list">
              {threads.length === 0 && (
                <li style={{ color: '#aaa', fontSize: 13, padding: '8px 0' }}>No consultations yet</li>
              )}
              {threads.map(t => (
                <li
                  key={t.thread_id}
                  className={`sidebar-item ${t.thread_id === currentThreadId ? 'sidebar-item--active' : ''}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => handleThreadClick(t.thread_id)}
                >
                  <span className="sidebar-item__title">{t.title ?? 'Untitled'}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <main className="middle-panel">
          <Header navMenu={navMenu} activeTool={tool} />

          <section className="page-header">
            <h1 className="page-title">{currentThreadId ? 'Consultation Alpha' : 'New Consultation'}</h1>
            <p className="page-subtitle">{toolLabel[tool]}</p>
          </section>

          <section className="messages-container">
            {messages.length === 0 && !streamingText && (
              <p style={{ color: '#aaa', fontSize: 14, textAlign: 'center', marginTop: 40 }}>
                Describe your symptoms or enter your query to begin.
              </p>
            )}

            {messages.map((msg, i) => (
              <div key={i} className={`message-bubble message-bubble--${msg.role}`}>
                {msg.role === 'user' ? (
                  <p className="body-copy">{msg.text}</p>
                ) : (
                  <div className="body-copy">
                    <ReactMarkdown>{msg.text}</ReactMarkdown>
                  </div>
                )}
              </div>
            ))}

            {streamingText && (
              <div className="message-bubble message-bubble--assistant">
                <div className="body-copy">
                  <ReactMarkdown>{streamingText}</ReactMarkdown>
                  <span className="cursor-blink">▌</span>
                </div>
              </div>
            )}

            {progressSteps.length > 0 && (
              <div className="progress-steps">
                {progressSteps.map((step, i) => (
                  <div
                    key={i}
                    className={`progress-step ${i === progressSteps.length - 1 && loading ? 'progress-step--active' : 'progress-step--done'}`}
                  >
                    {i === progressSteps.length - 1 && loading ? '⟳' : '✓'} {step}
                  </div>
                ))}
              </div>
            )}

            <div ref={messagesEndRef} />
          </section>

          <form className="input-form" onSubmit={handleSubmit}>
            <div className="input-wrapper">
              <input
                type="text"
                value={input}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setInput(e.target.value)}
                placeholder={
                  tool === 'spic'
                    ? 'List your medications (e.g. Aspirin 100mg and Warfarin 5mg)…'
                    : 'Describe your symptoms or ask a clinical question…'
                }
                disabled={loading}
                className="input-field"
              />
              <button type="submit" disabled={loading || !input.trim()} className="send-button">
                {loading ? '' : '➤'}
              </button>
            </div>
          </form>
        </main>

        <aside className="right-panel">
          <RightPanel data={analysisData} />
        </aside>
      </div>
    </div>
  )
}

export default Dashboard
