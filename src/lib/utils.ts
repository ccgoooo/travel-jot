import type { Hotel, LocationSource, PlaceOption, PositionPoint, TravelRecordView } from '../types'
import { extensionForMime } from './media'

export function uid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function formatDateGroup(iso: string) {
  const date = new Date(iso)
  const now = new Date()
  const prefix = date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()}年`
  return `${prefix}${date.getMonth() + 1}月${date.getDate()}日 ${weekdays[date.getDay()]}`
}

export function formatTime(iso: string) {
  const date = new Date(iso)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function formatFullDate(iso: string) {
  const date = new Date(iso)
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${weekdays[date.getDay()]} ${formatTime(iso)}`
}

export function shortDate(iso: string) {
  const date = new Date(iso)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

export function sortRecords(records: TravelRecordView[]) {
  return [...records].sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime())
}

export function groupRecords(records: TravelRecordView[]) {
  const groups: Array<{ label: string; items: TravelRecordView[] }> = []
  for (const record of sortRecords(records)) {
    const label = formatDateGroup(record.capturedAt)
    const last = groups[groups.length - 1]
    if (last?.label === label) last.items.push(record)
    else groups.push({ label, items: [record] })
  }
  return groups
}

export function placeLabel(record: Pick<TravelRecordView, 'locationName' | 'lat'>) {
  if (record.locationName.trim()) return record.locationName.trim()
  if (record.lat != null) return '已记录位置'
  return ''
}

export function sourceLabel(source: LocationSource | null) {
  if (source === 'device') return '当前位置'
  if (source === 'history') return '以前记过的地点'
  if (source === 'manual') return '自己填写'
  return '未记录位置'
}

export function uniquePlaces(records: TravelRecordView[]): PlaceOption[] {
  const places = new Map<string, PlaceOption>()
  for (const record of sortRecords(records)) {
    const name = record.locationName.trim()
    if (!name || places.has(name)) continue
    places.set(name, {
      name,
      lat: record.lat,
      lng: record.lng
    })
  }
  return [...places.values()]
}

export function haversineMeters(a: PositionPoint, b: PositionPoint) {
  const earthRadius = 6371000
  const toRad = (value: number) => (value * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function bearingDegrees(from: PositionPoint, to: PositionPoint) {
  const toRad = (value: number) => (value * Math.PI) / 180
  const y = Math.sin(toRad(to.lng - from.lng)) * Math.cos(toRad(to.lat))
  const x = Math.cos(toRad(from.lat)) * Math.sin(toRad(to.lat)) - Math.sin(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.cos(toRad(to.lng - from.lng))
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360
}

export function formatDistance(meters: number) {
  if (meters < 100) return `${Math.max(10, Math.round(meters / 10) * 10)} 米`
  if (meters < 1000) return `${Math.round(meters / 10) * 10} 米`
  if (meters < 100000) return `${(meters / 1000).toFixed(1)} 公里`
  return `${Math.round(meters / 1000)} 公里`
}

export function normalizeAngle(angle: number) {
  return ((angle % 360) + 360) % 360
}

export function geoErrorMessage(error: unknown) {
  if (typeof error === 'object' && error && 'code' in error) {
    const code = (error as { code: number }).code
    if (code === 1) return '没有获得定位权限'
    if (code === 2) return '暂时无法获取当前位置'
    if (code === 3) return '定位超时，请再试一次'
  }
  return '暂时无法获取当前位置'
}

export function getCurrentPosition(): Promise<PositionPoint> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('当前浏览器不支持定位'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy
      }),
      reject,
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    )
  })
}

export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist()
  } catch {
    // Storage still works when persistent storage is not granted.
  }
}

type ShareOutcome = 'shared' | 'downloaded' | 'cancelled'

export async function shareRecordMedia(record: TravelRecordView): Promise<ShareOutcome> {
  const extension = extensionForMime(record.mime, record.kind)
  const filename = `旅行随手记-${shortDate(record.capturedAt)}.${extension}`
  const file = new File([record.blob], filename, { type: record.mime || record.blob.type })

  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      throw error
    }
  }

  const url = URL.createObjectURL(file)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
  return 'downloaded'
}

export function hotelLabel(hotel: Hotel | null) {
  return hotel?.name?.trim() || '酒店'
}
