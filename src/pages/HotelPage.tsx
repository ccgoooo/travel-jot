import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp, Check, Compass, Crosshair, LoaderCircle, LocateFixed, MapPin, Navigation, Pencil, X
} from 'lucide-react'
import type { Hotel, PositionPoint } from '../types'
import {
  bearingDegrees, formatDistance, formatFullDate, geoErrorMessage, getCurrentPosition,
  haversineMeters, hotelLabel, normalizeAngle
} from '../lib/utils'

interface HotelPageProps {
  hotel: Hotel | null
  onSaveHotel: (hotel: Hotel | null) => Promise<void>
  toast: (message: string, tone?: 'info' | 'error') => void
}

interface ExtendedOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number
}

interface DeviceOrientationWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

export function HotelPage({ hotel, onSaveHotel, toast }: HotelPageProps) {
  const [current, setCurrent] = useState<PositionPoint | null>(null)
  const [geoError, setGeoError] = useState('')
  const [hotelName, setHotelName] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [renameDraft, setRenameDraft] = useState('')
  const [setting, setSetting] = useState(false)
  const [heading, setHeading] = useState<number | null>(null)
  const [compassEnabled, setCompassEnabled] = useState(true)
  const [compassMessage, setCompassMessage] = useState('')
  const needsCompassPermission = useRef(false)
  const imageBase = import.meta.env.BASE_URL

  useEffect(() => {
    if (!('DeviceOrientationEvent' in window)) return
    const api = window.DeviceOrientationEvent as unknown as DeviceOrientationWithPermission
    needsCompassPermission.current = typeof api.requestPermission === 'function'
    if (needsCompassPermission.current) {
      setCompassEnabled(false)
      setCompassMessage('开启手机方向感应，箭头会跟着你转')
    }
  }, [])

  useEffect(() => {
    if (!navigator.geolocation) {
      setGeoError('当前浏览器不支持定位')
      return
    }
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setCurrent({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy
        })
        setGeoError('')
      },
      (error) => setGeoError(geoErrorMessage(error)),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [])

  useEffect(() => {
    if (!compassEnabled) return
    const handleOrientation = (event: Event) => {
      const orientation = event as ExtendedOrientationEvent
      if (typeof orientation.webkitCompassHeading === 'number' && orientation.webkitCompassHeading >= 0) {
        setHeading(orientation.webkitCompassHeading)
        setCompassMessage('')
      } else if (orientation.absolute && typeof orientation.alpha === 'number') {
        setHeading(normalizeAngle(360 - orientation.alpha))
        setCompassMessage('')
      }
    }
    window.addEventListener('deviceorientationabsolute', handleOrientation)
    window.addEventListener('deviceorientation', handleOrientation)
    return () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientation)
      window.removeEventListener('deviceorientation', handleOrientation)
    }
  }, [compassEnabled])

  const distance = useMemo(() => hotel && current ? haversineMeters(current, hotel) : null, [hotel, current])
  const bearing = useMemo(() => hotel && current ? bearingDegrees(current, hotel) : null, [hotel, current])
  const arrowAngle = bearing == null ? 0 : normalizeAngle(bearing - (heading ?? 0))

  async function requestCompass() {
    try {
      const api = window.DeviceOrientationEvent as unknown as DeviceOrientationWithPermission
      const result = await api.requestPermission?.()
      if (result === 'granted') {
        setCompassEnabled(true)
        setCompassMessage('')
      } else {
        setCompassMessage('没有获得方向感应权限，目前以正北为基准')
      }
    } catch {
      setCompassMessage('方向感应没有开启，目前以正北为基准')
    }
  }

  async function saveCurrentAsHotel(name: string) {
    if (setting) return
    setSetting(true)
    try {
      const point = await getCurrentPosition()
      setCurrent(point)
      await onSaveHotel({
        name: name.trim() || '酒店',
        lat: point.lat,
        lng: point.lng,
        accuracy: point.accuracy,
        setAt: new Date().toISOString()
      })
      setHotelName('')
      toast(hotel ? '酒店位置已更新' : '已把这里设为酒店')
    } catch (error) {
      const message = geoErrorMessage(error)
      setGeoError(message)
      toast(message, 'error')
    } finally {
      setSetting(false)
    }
  }

  async function saveRename() {
    if (!hotel) return
    const name = renameDraft.trim() || '酒店'
    await onSaveHotel({ ...hotel, name })
    setRenaming(false)
  }

  async function clearHotel() {
    if (!hotel || !window.confirm('清除已经设置的酒店位置？')) return
    await onSaveHotel(null)
    toast('酒店位置已清除')
  }

  return (
    <div className="page hotel-page">
      <header className="page-heading hotel-heading">
        <div>
          <span className="heading-kicker"><Compass size={16} />回酒店</span>
          <h1>{hotel ? hotelLabel(hotel) : '今晚住哪里？'}</h1>
          <p>{hotel ? '转过街角，就离落脚处更近一点。' : '先把今晚的落脚处记下来。'}</p>
        </div>
      </header>

      {!hotel ? (
        <main className="hotel-empty-content">
          <div className="hotel-empty-photo">
            <img src={`${imageBase}images/hotel-empty.webp`} alt="傍晚的旅途道路" />
            <span><MapPin size={18} />今晚的落脚处</span>
          </div>
          <section className="hotel-setup-card">
            <label htmlFor="hotel-name">给酒店起个名字</label>
            <div className="input-with-icon">
              <MapPin size={18} />
              <input id="hotel-name" value={hotelName} onChange={(event) => setHotelName(event.target.value)} placeholder="例如：外滩边的酒店" maxLength={30} />
            </div>
            <button className="primary-button full" onClick={() => { void saveCurrentAsHotel(hotelName) }} disabled={setting}>
              {setting ? <LoaderCircle className="spin" size={19} /> : <LocateFixed size={19} />}设为酒店
            </button>
            {geoError && <div className="inline-alert"><Crosshair size={17} />{geoError}</div>}
          </section>
        </main>
      ) : (
        <main className="hotel-dashboard">
          <section className="compass-panel">
            <div className="distance-copy">
              <span>离酒店直线距离</span>
              <strong>{distance == null ? (geoError ? '无法定位' : '正在定位…') : formatDistance(distance)}</strong>
              <small>{geoError || (current?.accuracy ? `当前位置精度约 ±${Math.round(current.accuracy)} 米` : '位置会随着你的脚步更新')}</small>
            </div>

            <div className="compass-wrap">
              <div className="compass-dial" aria-label="指向酒店的方向">
                <span className="cardinal north">北</span>
                <span className="cardinal east">东</span>
                <span className="cardinal south">南</span>
                <span className="cardinal west">西</span>
                <i className="tick top" /><i className="tick right" /><i className="tick bottom" /><i className="tick left" />
                <div className="compass-needle" style={{ transform: `rotate(${arrowAngle}deg)` }}>
                  <ArrowUp size={78} strokeWidth={2.5} fill="currentColor" />
                </div>
                <span className="compass-center" />
              </div>
              <div className="compass-caption">
                <Navigation size={15} />
                {heading == null ? '箭头以正北为基准' : '箭头跟着手机方向转动'}
              </div>
            </div>
          </section>

          {compassMessage && (
            <button className="compass-permission" onClick={() => { void requestCompass() }}>
              <Compass size={19} /><span>{compassMessage}</span><strong>开启</strong>
            </button>
          )}

          <section className="hotel-info-card">
            <div className="hotel-info-title">
              <span className="hotel-pin"><MapPin size={20} /></span>
              {renaming ? (
                <div className="rename-row">
                  <input value={renameDraft} onChange={(event) => setRenameDraft(event.target.value)} maxLength={30} autoFocus />
                  <button className="icon-button" onClick={() => { void saveRename() }} aria-label="保存酒店名称"><Check size={18} /></button>
                  <button className="icon-button" onClick={() => setRenaming(false)} aria-label="取消重命名"><X size={18} /></button>
                </div>
              ) : (
                <>
                  <div><strong>{hotelLabel(hotel)}</strong><span>设为酒店 · {formatFullDate(hotel.setAt)}</span></div>
                  <button className="icon-button subtle" onClick={() => { setRenaming(true); setRenameDraft(hotel.name) }} aria-label="修改酒店名称"><Pencil size={17} /></button>
                </>
              )}
            </div>
            <div className="hotel-info-actions">
              <button className="secondary-button grow" onClick={() => { void saveCurrentAsHotel(hotel.name) }} disabled={setting}>
                {setting ? <LoaderCircle className="spin" size={18} /> : <LocateFixed size={18} />}重新设为当前位置
              </button>
              <button className="text-danger-button" onClick={() => { void clearHotel() }}>清除</button>
            </div>
          </section>
        </main>
      )}
    </div>
  )
}
