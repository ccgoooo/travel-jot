import { useEffect, useState } from 'react'
import { Check, LoaderCircle, MapPin, Share2, Trash2, X } from 'lucide-react'
import type { TravelRecordView } from '../types'
import { formatDuration } from '../lib/media'
import { formatFullDate, placeLabel, sourceLabel } from '../lib/utils'

interface RecordDetailProps {
  record: TravelRecordView
  onClose: () => void
  onUpdate: (record: TravelRecordView, patch: Partial<TravelRecordView>) => Promise<void>
  onDelete: (record: TravelRecordView) => Promise<void>
  onShare: (record: TravelRecordView) => Promise<void>
  toast: (message: string, tone?: 'info' | 'error') => void
}

export function RecordDetail({ record, onClose, onUpdate, onDelete, onShare, toast }: RecordDetailProps) {
  const [caption, setCaption] = useState(record.caption)
  const [locationName, setLocationName] = useState(record.locationName)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const dirty = caption !== record.caption || locationName !== record.locationName
  const place = placeLabel(record)

  useEffect(() => {
    setCaption(record.caption)
    setLocationName(record.locationName)
  }, [record])

  async function save() {
    if (!dirty || saving) return
    setSaving(true)
    try {
      await onUpdate(record, { caption: caption.trim(), locationName: locationName.trim() })
      toast('这条记录已更新')
      onClose()
    } catch {
      toast('修改没有保存成功，请再试一次', 'error')
      setSaving(false)
    }
  }

  async function remove() {
    if (deleting) return
    if (!window.confirm('删除这条记录？照片或视频也会从这台手机里移除。')) return
    setDeleting(true)
    try {
      await onDelete(record)
      toast('记录已删除')
      onClose()
    } catch {
      toast('删除失败，请再试一次', 'error')
      setDeleting(false)
    }
  }

  return (
    <div className="detail-layer" role="dialog" aria-modal="true" aria-label="记录详情">
      <button className="detail-backdrop" onClick={onClose} aria-label="关闭详情" />
      <section className="detail-sheet">
        <header className="detail-header">
          <div>
            <span>{record.kind === 'photo' ? '照片' : `小视频${record.durationMs ? ` · ${formatDuration(record.durationMs)}` : ''}`}</span>
            <strong>{formatFullDate(record.capturedAt)}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="关闭"><X size={22} /></button>
        </header>

        <div className="detail-scroll">
          <div className="detail-media">
            {record.kind === 'photo'
              ? <img src={record.mediaUrl} alt={record.caption || place || '旅行照片'} />
              : <video src={record.mediaUrl} controls playsInline preload="metadata" />}
          </div>

          <div className="detail-form">
            <label>
              <span>随手记</span>
              <textarea value={caption} onChange={(event) => setCaption(event.target.value)} rows={3} maxLength={500} placeholder="写下这一刻…" />
            </label>
            <label>
              <span>地点 <small>{sourceLabel(record.locationSource)}</small></span>
              <div className="input-with-icon">
                <MapPin size={18} />
                <input value={locationName} onChange={(event) => setLocationName(event.target.value)} maxLength={40} placeholder="给这里起个名字（可不填）" />
              </div>
            </label>
          </div>
        </div>

        <footer className="detail-footer">
          <button className="icon-button danger" onClick={() => { void remove() }} disabled={deleting} aria-label="删除记录">
            {deleting ? <LoaderCircle className="spin" size={19} /> : <Trash2 size={19} />}
          </button>
          <button className="secondary-button" onClick={() => { void onShare(record) }}><Share2 size={18} />分享</button>
          <button className="primary-button grow" onClick={() => { void save() }} disabled={!dirty || saving}>
            {saving ? <LoaderCircle className="spin" size={18} /> : <Check size={18} />}保存修改
          </button>
        </footer>
      </section>
    </div>
  )
}
