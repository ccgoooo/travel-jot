import { useEffect, useRef, useState } from 'react'
import {
  BedDouble, Bookmark, Camera, ChevronRight, Dices, Footprints, Images, Plus, Video, X
} from 'lucide-react'
import { AddFlow } from './components/AddFlow'
import { RecordDetail } from './components/RecordDetail'
import { HomePage } from './pages/HomePage'
import { HotelPage } from './pages/HotelPage'
import { ReviewPage } from './pages/ReviewPage'
import { WishlistPage } from './pages/WishlistPage'
import {
  deleteRecordFromDb, deleteWishItemFromDb, getAllRecords, getAllWishlist, getHotel,
  putRecord, putWishItem, saveHotel as persistHotel
} from './lib/db'
import {
  requestPersistentStorage, shareRecordMedia, sortRecords, uid, uniquePlaces
} from './lib/utils'
import type {
  AddMode, Hotel, TabId, TravelRecord, TravelRecordView, WishItem
} from './types'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface ToastState {
  id: number
  message: string
  tone: 'info' | 'error'
}

const navItems: Array<{ id: TabId; label: string; icon: typeof Footprints }> = [
  { id: 'home', label: '足迹', icon: Footprints },
  { id: 'wishlist', label: '想去', icon: Bookmark }
]

export default function App() {
  const [tab, setTab] = useState<TabId>('home')
  const [records, setRecords] = useState<TravelRecordView[]>([])
  const [wishlist, setWishlist] = useState<WishItem[]>([])
  const [hotel, setHotel] = useState<Hotel | null>(null)
  const [loading, setLoading] = useState(true)
  const [addMode, setAddMode] = useState<AddMode | null>(null)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState<TravelRecordView | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const recordsRef = useRef<TravelRecordView[]>([])
  const toastTimerRef = useRef<number | null>(null)

  function showToast(message: string, tone: 'info' | 'error' = 'info') {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    setToast({ id: Date.now(), message, tone })
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200)
  }

  useEffect(() => {
    recordsRef.current = records
  }, [records])

  useEffect(() => {
    let cancelled = false
    void requestPersistentStorage()
    Promise.all([getAllRecords(), getAllWishlist(), getHotel()])
      .then(([storedRecords, storedWishlist, storedHotel]) => {
        if (cancelled) return
        const views = sortRecords(storedRecords.map((record) => ({
          ...record,
          mediaUrl: URL.createObjectURL(record.blob)
        })))
        setRecords(views)
        setWishlist(storedWishlist)
        setHotel(storedHotel)
      })
      .catch(() => {
        if (!cancelled) showToast('本地记录读取失败，请刷新后再试', 'error')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [])

  useEffect(() => () => {
    recordsRef.current.forEach((record) => URL.revokeObjectURL(record.mediaUrl))
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
  }, [])

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as BeforeInstallPromptEvent)
    }
    const handleInstalled = () => setInstallEvent(null)
    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  async function installApp() {
    if (!installEvent) return
    await installEvent.prompt()
    await installEvent.userChoice
    setInstallEvent(null)
  }

  async function addRecords(incoming: Omit<TravelRecord, 'id' | 'createdAt'>[]) {
    const createdAt = new Date().toISOString()
    const created = incoming.map((record) => ({
      ...record,
      id: uid(),
      createdAt
    }))
    try {
      for (const record of created) await putRecord(record)
    } catch (error) {
      throw error
    }
    const views: TravelRecordView[] = created.map((record) => ({
      ...record,
      mediaUrl: URL.createObjectURL(record.blob)
    }))
    setRecords((current) => sortRecords([...views, ...current]))
    showToast(views.length > 1 ? `已收好 ${views.length} 条新记录` : '这一刻已收好')
  }

  async function updateRecord(record: TravelRecordView, patch: Partial<TravelRecordView>) {
    const next: TravelRecordView = { ...record, ...patch }
    if (patch.locationName !== undefined && patch.locationName !== record.locationName && record.lat == null) {
      next.locationSource = patch.locationName ? 'manual' : null
    }
    const { mediaUrl: _mediaUrl, ...stored } = next
    await putRecord(stored)
    setRecords((current) => current.map((item) => item.id === record.id ? next : item))
    setSelectedRecord(next)
  }

  async function removeRecord(record: TravelRecordView) {
    await deleteRecordFromDb(record.id)
    URL.revokeObjectURL(record.mediaUrl)
    setRecords((current) => current.filter((item) => item.id !== record.id))
    setSelectedRecord(null)
  }

  async function shareRecord(record: TravelRecordView) {
    try {
      const outcome = await shareRecordMedia(record)
      if (outcome === 'downloaded') showToast('当前浏览器不能直接调起分享，媒体已保存到本机')
    } catch {
      showToast('分享没有完成，请再试一次', 'error')
    }
  }

  async function addWish(text: string) {
    const now = new Date().toISOString()
    const item: WishItem = { id: uid(), text, done: false, createdAt: now, updatedAt: now }
    await putWishItem(item)
    setWishlist((current) => [item, ...current])
  }

  async function updateWish(item: WishItem, patch: Partial<WishItem>) {
    const next = { ...item, ...patch, updatedAt: new Date().toISOString() }
    await putWishItem(next)
    setWishlist((current) => current.map((entry) => entry.id === item.id ? next : entry))
  }

  async function removeWish(item: WishItem) {
    if (!window.confirm('从想去清单里删除这一条？')) return
    await deleteWishItemFromDb(item.id)
    setWishlist((current) => current.filter((entry) => entry.id !== item.id))
    showToast('已从清单移除')
  }

  async function saveHotel(next: Hotel | null) {
    await persistHotel(next)
    setHotel(next)
  }

  function goToTab(next: TabId) {
    setTab(next)
    window.scrollTo({ top: 0 })
    document.querySelector('.app-scroll')?.scrollTo({ top: 0 })
  }

  return (
    <div className="app-frame">
      <div className={`app-shell tab-${tab}`}>
        <div className="app-scroll">
          <div className="page-transition" key={tab}>
            {tab === 'home' && (
              <HomePage
                records={records}
                loading={loading}
                onAdd={(mode) => setAddMode(mode)}
                onSelect={setSelectedRecord}
                onShare={(record) => { void shareRecord(record) }}
                installPrompt={installEvent ? () => { void installApp() } : null}
              />
            )}
            {tab === 'wishlist' && (
              <WishlistPage
                items={wishlist}
                onAdd={addWish}
                onUpdate={updateWish}
                onDelete={removeWish}
                toast={showToast}
              />
            )}
            {tab === 'hotel' && (
              <HotelPage hotel={hotel} onSaveHotel={saveHotel} toast={showToast} />
            )}
            {tab === 'review' && (
              <ReviewPage
                records={records}
                onShare={(record) => { void shareRecord(record) }}
                onAdd={(mode) => setAddMode(mode)}
                toast={showToast}
              />
            )}
          </div>
        </div>

        <nav className="bottom-nav" aria-label="主导航">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <button key={item.id} className={tab === item.id ? 'active' : ''} onClick={() => goToTab(item.id)} aria-current={tab === item.id ? 'page' : undefined}>
                <Icon size={22} /><span>{item.label}</span>
              </button>
            )
          })}
          <button className="nav-add" onClick={() => setAddMenuOpen(true)} aria-label="添加新记录">
            <span><Plus size={27} strokeWidth={2.6} /></span><em>添加</em>
          </button>
          <button className={tab === 'hotel' ? 'active' : ''} onClick={() => goToTab('hotel')} aria-current={tab === 'hotel' ? 'page' : undefined}>
            <BedDouble size={22} /><span>回酒店</span>
          </button>
          <button className={tab === 'review' ? 'active' : ''} onClick={() => goToTab('review')} aria-current={tab === 'review' ? 'page' : undefined}>
            <Dices size={22} /><span>回顾</span>
          </button>
        </nav>
      </div>

      {addMenuOpen && (
        <div className="sheet-layer" role="dialog" aria-modal="true" aria-label="添加记录">
          <button className="sheet-backdrop" onClick={() => setAddMenuOpen(false)} aria-label="关闭添加菜单" />
          <section className="add-menu-sheet">
            <header><div><span>新的一刻</span><h2>想记下什么？</h2></div><button className="icon-button" onClick={() => setAddMenuOpen(false)} aria-label="关闭"><X size={22} /></button></header>
            <div className="add-menu-options">
              <button onClick={() => { setAddMenuOpen(false); setAddMode('photo') }}>
                <span className="menu-icon photo"><Camera size={24} /></span><strong>拍张照</strong><ChevronRight size={20} />
              </button>
              <button onClick={() => { setAddMenuOpen(false); setAddMode('video') }}>
                <span className="menu-icon video"><Video size={24} /></span><strong>拍段小视频</strong><ChevronRight size={20} />
              </button>
              <button onClick={() => { setAddMenuOpen(false); setAddMode('album') }}>
                <span className="menu-icon album"><Images size={24} /></span><strong>从相册选择</strong><ChevronRight size={20} />
              </button>
            </div>
          </section>
        </div>
      )}

      {addMode && (
        <AddFlow
          key={addMode}
          initialMode={addMode}
          places={uniquePlaces(records)}
          onClose={() => setAddMode(null)}
          onSave={addRecords}
          toast={showToast}
        />
      )}

      {selectedRecord && (
        <RecordDetail
          record={selectedRecord}
          onClose={() => setSelectedRecord(null)}
          onUpdate={updateRecord}
          onDelete={removeRecord}
          onShare={shareRecord}
          toast={showToast}
        />
      )}

      {toast && <div className={`toast ${toast.tone}`} key={toast.id} role="status">{toast.message}</div>}
    </div>
  )
}
