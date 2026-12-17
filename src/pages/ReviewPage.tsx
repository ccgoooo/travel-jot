import { useEffect, useRef, useState } from 'react'
import { Dices, MapPin, Play, RefreshCw, Share2, Smartphone, Vibrate } from 'lucide-react'
import type { AddMode, TravelRecordView } from '../types'
import { formatFullDate, placeLabel } from '../lib/utils'

interface ReviewPageProps {
  records: TravelRecordView[]
  onShare: (record: TravelRecordView) => void
  onAdd: (mode: AddMode) => void
  toast: (message: string, tone?: 'info' | 'error') => void
}

interface MotionPermissionEvent {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

export function ReviewPage({ records, onShare, onAdd, toast }: ReviewPageProps) {
  const [currentId, setCurrentId] = useState(() => records[Math.floor(Math.random() * records.length)]?.id ?? '')
  const [turning, setTurning] = useState(false)
  const [motionEnabled, setMotionEnabled] = useState(() => {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return false
    const api = window.DeviceMotionEvent as unknown as MotionPermissionEvent
    return typeof api.requestPermission !== 'function'
  })
  const previousMagnitude = useRef<number | null>(null)
  const lastShakeAt = useRef(0)
  const turnTimer = useRef<number | null>(null)
  const imageBase = import.meta.env.BASE_URL

  const current = records.find((record) => record.id === currentId) ?? records[0]
  const needsPermission = typeof window !== 'undefined' && 'DeviceMotionEvent' in window
    && typeof (window.DeviceMotionEvent as unknown as MotionPermissionEvent).requestPermission === 'function'

  function pickNext() {
    if (!records.length || turning) return
    setTurning(true)
    if (turnTimer.current) window.clearTimeout(turnTimer.current)
    turnTimer.current = window.setTimeout(() => {
      if (records.length > 1) {
        const candidates = records.filter((record) => record.id !== currentId)
        const next = candidates[Math.floor(Math.random() * candidates.length)]
        setCurrentId(next.id)
      }
      setTurning(false)
    }, 260)
  }

  useEffect(() => {
    if (!motionEnabled || !records.length) return
    const handleMotion = (event: DeviceMotionEvent) => {
      const acceleration = event.accelerationIncludingGravity
      if (!acceleration) return
      const magnitude = Math.sqrt(
        (acceleration.x ?? 0) ** 2 + (acceleration.y ?? 0) ** 2 + (acceleration.z ?? 0) ** 2
      )
      const previous = previousMagnitude.current
      previousMagnitude.current = magnitude
      if (previous == null) return
      const now = Date.now()
      if (Math.abs(magnitude - previous) > 17 && now - lastShakeAt.current > 1200) {
        lastShakeAt.current = now
        pickNext()
      }
    }
    window.addEventListener('devicemotion', handleMotion)
    return () => window.removeEventListener('devicemotion', handleMotion)
  }, [motionEnabled, records, currentId, turning])

  useEffect(() => () => {
    if (turnTimer.current) window.clearTimeout(turnTimer.current)
  }, [])

  async function enableShake() {
    try {
      const api = window.DeviceMotionEvent as unknown as MotionPermissionEvent
      const result = await api.requestPermission?.()
      if (result === 'granted') {
        setMotionEnabled(true)
        toast('摇一摇已开启')
      } else {
        toast('没有获得动作感应权限，也可以点按钮换一条', 'error')
      }
    } catch {
      toast('无法开启动作感应，也可以点按钮换一条', 'error')
    }
  }

  return (
    <div className="page review-page">
      <header className="page-heading review-heading">
        <div>
          <span className="heading-kicker"><Dices size={16} />随心回顾</span>
          <h1>翻到哪页，算哪页</h1>
          <p>{records.length ? '和过去路上的自己，再碰个面。' : '走过的路，会在这里重新遇见。'}</p>
        </div>
      </header>

      {!current ? (
        <main className="review-empty">
          <div className="review-empty-visual">
            <img src={`${imageBase}images/memory-empty.webp`} alt="旅途中的山海风景" />
            <span><Dices size={25} /></span>
          </div>
          <h2>还没有可以翻看的回忆</h2>
          <p>先记下一个瞬间，再回来试试手气。</p>
          <button className="primary-button" onClick={() => onAdd('photo')}><Smartphone size={18} />去记第一条</button>
        </main>
      ) : (
        <main className="review-content">
          <div className={`review-card ${turning ? 'turning' : ''}`}>
            <div className="review-media">
              {current.kind === 'photo'
                ? <img src={current.mediaUrl} alt={current.caption || placeLabel(current) || '旅途回忆'} />
                : <video src={current.mediaUrl} controls playsInline preload="metadata" />}
              {current.kind === 'video' && <span className="play-badge"><Play size={18} fill="currentColor" /></span>}
              <span className="review-number">第 {Math.max(1, records.findIndex((record) => record.id === current.id) + 1)} 条回忆</span>
            </div>
            <div className="review-copy">
              {placeLabel(current) && <span className="review-place"><MapPin size={15} />{placeLabel(current)}</span>}
              {current.caption ? <blockquote>“{current.caption}”</blockquote> : <p className="review-no-caption">没有文字，只有当时的画面。</p>}
              <time dateTime={current.capturedAt}>{formatFullDate(current.capturedAt)}</time>
            </div>
            <button className="review-share" onClick={() => onShare(current)} aria-label="分享这条回忆"><Share2 size={19} /></button>
          </div>

          <div className="review-controls">
            {needsPermission && !motionEnabled && (
              <button className="secondary-button full" onClick={() => { void enableShake() }}><Vibrate size={19} />开启摇一摇</button>
            )}
            <button className="primary-button full shake-button" onClick={pickNext} disabled={turning}>
              <RefreshCw size={19} className={turning ? 'spin' : ''} />摇一摇，换一条
            </button>
          </div>
        </main>
      )}
    </div>
  )
}
