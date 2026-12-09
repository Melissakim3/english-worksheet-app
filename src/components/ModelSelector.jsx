import { useEffect, useState } from 'react'
import { MODELS, keyStatus } from '../utils/ai.js'

export default function ModelSelector({ selectedId, onChange }) {
  const selected = MODELS.find(m => m.id === selectedId) || MODELS[0]

  // 한 줄로 단순하게 (선생님 2026-12-09)
  return (
    <div className="model-selector model-line no-print">
      <b>AI</b>
      <select value={selected.id} onChange={e => onChange(e.target.value)}>
        {MODELS.map(m => <option key={m.id} value={m.id}>{m.label} · {m.note}</option>)}
      </select>
      <KeyStatus label="Anthropic" which="anthropic" />
      <KeyStatus label="OpenAI" which="openai" />
    </div>
  )
}

// 키는 서버(Vercel 환경변수)에만 있음 — 있는지만 물어봄
function KeyStatus({ label, which }) {
  const [hasKey, setHasKey] = useState(null)
  useEffect(() => { keyStatus().then((k) => setHasKey(Boolean(k[which]))) }, [which])
  if (hasKey !== false) return null // 있으면 안 보임
  return (
    <div className={`key-status ${hasKey ? 'key-ok' : 'key-missing'}`}>
      <span className="key-dot" />
      {label}: {hasKey ? '설정됨 ✓' : '미설정 — Vercel 환경변수 확인 필요'}
    </div>
  )
}
