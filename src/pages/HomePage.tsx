import { Camera, Download, Images, MapPin, Play, Share2, Video } from 'lucide-react'
import type { AddMode, TravelRecordView } from '../types'
import { formatTime, groupRecords, placeLabel } from '../lib/utils'

interface HomePageProps {
  records: TravelRecordView[]
  loading: boolean
  onAdd: (mode: AddMode) => void
  onSelect: (record: TravelRecordView) => void
  onShare: (record: TravelRecordView) => void
  installPrompt: (() => void) | null
}

export function HomePage({ records, loading, onAdd, onSelect, onShare, installPrompt }: HomePageProps) {
  const groups = groupRecords(records)
  const placeCount = new Set(records.map((record) => record.locationName.trim()).filter(Boolean)).size
  const imageBase = import.meta.env.BASE_URL

  return (
    <div className="page home-page">
      <section className="home-hero">
        <img className="hero-photo" src={`${imageBase}images/journey-cover.webp`} alt="山间公路与旅途风景" />
        <div className="hero-shade" />
        <div className="hero-topline">
          <div className="brand-lockup"><MapPin size={17} strokeWidth={2.6} /><span>旅行随手记</span></div>
          {installPrompt && (
            <button className="install-chip" onClick={installPrompt}><Download size={15} />安装到桌面</button>
          )}
        </div>
        <div className="hero-copy">
          <span className="hero-eyebrow">{records.length ? `${records.length} 个旅途瞬间` : '一路走，一路记'}</span>
          <h1>{records.length ? '把走过的路，留在手边。' : '把今天，记在路上。'}</h1>
          <p>{records.length && placeCount ? `${placeCount} 个地点，又一次出发的理由。` : '风景、声音和当时的心情，都值得留下。'}</p>
        </div>
      </section>

      <section className="quick-actions" aria-label="添加记录">
        <button className="quick-action photo" onClick={() => onAdd('photo')}>
          <span><Camera size={23} /></span><strong>拍张照</strong>
        </button>
        <button className="quick-action video" onClick={() => onAdd('video')}>
          <span><Video size={23} /></span><strong>拍视频</strong>
        </button>
        <button className="quick-action album" onClick={() => onAdd('album')}>
          <span><Images size={23} /></span><strong>从相册</strong>
        </button>
      </section>

      <main className="home-content">
        {loading && (
          <div className="timeline-loading" aria-label="正在读取记录"><i /><i /><i /></div>
        )}

        {!loading && records.length === 0 && (
          <section className="home-empty">
            <div className="empty-photo-wrap">
              <img src={`${imageBase}images/memory-empty.webp`} alt="旅途中的海岸风景" />
              <span>第一站，等你来记</span>
            </div>
            <div className="empty-copy">
              <h2>足迹还是一张白纸</h2>
              <p>下一张照片，会是故事的开头。</p>
              <button className="primary-button" onClick={() => onAdd('photo')}><Camera size={19} />记下第一刻</button>
            </div>
          </section>
        )}

        {!loading && groups.map((group) => (
          <section className="timeline-group" key={group.label}>
            <div className="timeline-date"><span>{group.label}</span><i /></div>
            <div className="timeline-list">
              {group.items.map((record) => {
                const place = placeLabel(record)
                return (
                  <article className="record-card" key={record.id}>
                    <button className="record-open" onClick={() => onSelect(record)} aria-label="查看这条记录">
                      <div className="record-media">
                        {record.kind === 'photo' ? (
                          <img src={record.mediaUrl} alt={record.caption || place || '旅行照片'} loading="lazy" />
                        ) : (
                          <video src={record.mediaUrl} muted playsInline preload="metadata" />
                        )}
                        {record.kind === 'video' && <span className="play-badge"><Play size={18} fill="currentColor" /></span>}
                        {place && <span className="record-place"><MapPin size={14} />{place}</span>}
                      </div>
                    </button>
                    <div className="record-body">
                      <div className="record-text">
                        {record.caption ? <p>{record.caption}</p> : <p className="muted">这一刻，没有写文字。</p>}
                        <time dateTime={record.capturedAt}>{formatTime(record.capturedAt)}</time>
                      </div>
                      <button className="icon-button subtle" onClick={() => onShare(record)} aria-label="分享这条记录"><Share2 size={19} /></button>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        ))}
      </main>
    </div>
  )
}
