export type MediaKind = 'photo' | 'video'
export type LocationSource = 'device' | 'history' | 'manual'
export type AddMode = 'photo' | 'video' | 'album'
export type TabId = 'home' | 'wishlist' | 'hotel' | 'review'

export interface TravelRecord {
  id: string
  kind: MediaKind
  blob: Blob
  mime: string
  caption: string
  locationName: string
  lat: number | null
  lng: number | null
  locationSource: LocationSource | null
  capturedAt: string
  createdAt: string
  durationMs?: number
}

export interface TravelRecordView extends TravelRecord {
  mediaUrl: string
}

export interface WishItem {
  id: string
  text: string
  done: boolean
  createdAt: string
  updatedAt: string
}

export interface PositionPoint {
  lat: number
  lng: number
  accuracy?: number
}

export interface Hotel extends PositionPoint {
  name: string
  setAt: string
}

export interface PlaceOption {
  name: string
  lat: number | null
  lng: number | null
}
