import { useEffect, useRef, useState } from 'react'
import {
  Camera, Check, Images, LoaderCircle, MapPin, Navigation, RotateCcw, Square, Video, X
} from 'lucide-react'
import type { AddMode, LocationSource, MediaKind, PlaceOption, TravelRecord } from '../types'
import { chooseRecorderMime, formatDuration, videoDurationMs } from '../lib/media'
import { geoErrorMessage, getCurrentPosition, uid } from '../lib/utils'

const MAX_VIDEO_MS = 30000

interface StagedMedia {
  id: string
  kind: MediaKind
  blob: Blob
  mime: string
  url: string
  caption: string
  durationMs?: number
  capturedAt: string
  fileName?: string
}

interface AddFlowProps {
  initialMode: AddMode
  places: PlaceOption[]
  onClose: () => void
  onSave: (records: Omit<TravelRecord, 'id' | 'createdAt'>[]) => Promise<void>
  toast: (message: string, tone?: 'info' | 'error') => void
}

type GeoStatus = 'idle' | 'locating' | 'ready' | 'error'

export function AddFlow({ initialMode, places, onClose, onSave, toast }: AddFlowProps) {
  const [phase, setPhase] = useState<'camera' | 'pick' | 'edit'>(initialMode === 'album' ? 'pick' : 'camera')
  const [staged, setStaged] = useState<StagedMedia[]>([])
  const [cameraReady, setCameraReady] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [recording, setRecording] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [saving, setSaving] = useState(false)
  const [locationName, setLocationName] = useState('')
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [locationSource, setLocationSource] = useState<LocationSource | null>(null)
  const [geoStatus, setGeoStatus] = useState<GeoStatus>('idle')
  const [geoError, setGeoError] = useState('')

  const videoRef = useRef<HTMLVideoElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const recordStartRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const locationRequestRef = useRef(0)
  const stagedRef = useRef<StagedMedia[]>([])

  useEffect(() => {
    stagedRef.current = staged
  }, [staged])

  function stopCamera() {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setCameraReady(false)
  }

  useEffect(() => {
    if (phase !== 'camera') return
    let cancelled = false
    setCameraReady(false)
    setCameraError('')

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('当前浏览器无法直接使用相机，可以从相册选择。')
        return
      }
      try {
        const wantsAudio = initialMode === 'video'
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: wantsAudio ? { echoCancellation: true, noiseSuppression: true } : false
        })
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play().catch(() => undefined)
        }
        setCameraReady(true)
      } catch (error) {
        if (cancelled) return
        const name = error instanceof DOMException ? error.name : ''
        if (name === 'NotAllowedError' || name === 'SecurityError') setCameraError('没有获得相机或麦克风权限，可以在浏览器设置里允许，或改从相册选择。')
        else if (name === 'NotFoundError') setCameraError('没有找到可用的相机，可以从相册选择。')
        else setCameraError('相机暂时打不开，可以从相册选择。')
      }
    }

    void startCamera()
    return () => {
      cancelled = true
      stopCamera()
    }
  }, [phase, initialMode])

  useEffect(() => () => {
    stopCamera()
    stagedRef.current.forEach((item) => URL.revokeObjectURL(item.url))
  }, [])

  async function autoLocate(token: number) {
    setGeoStatus('locating')
    setGeoError('')
    try {
      const point = await getCurrentPosition()
      if (token !== locationRequestRef.current) return
      setCoords({ lat: point.lat, lng: point.lng })
      setLocationSource('device')
      setGeoStatus('ready')
    } catch (error) {
      if (token !== locationRequestRef.current) return
      setGeoStatus('error')
      setGeoError(geoErrorMessage(error))
    }
  }

  function finishCapture(item: StagedMedia, token: number) {
    setStaged([item])
    setPhase('edit')
    setElapsedMs(0)
    void autoLocate(token)
  }

  async function takePhoto() {
    const video = videoRef.current
    if (!video || !cameraReady || !video.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
    if (!blob) {
      toast('这张照片没有拍好，请再试一次', 'error')
      return
    }
    const token = ++locationRequestRef.current
    stopCamera()
    finishCapture({
      id: uid(),
      kind: 'photo',
      blob,
      mime: 'image/jpeg',
      url: URL.createObjectURL(blob),
      caption: '',
      capturedAt: new Date().toISOString()
    }, token)
  }

  function stopRecording() {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    setRecording(false)
  }

  function startRecording() {
    const stream = streamRef.current
    if (!stream || recording) return
    if (typeof MediaRecorder === 'undefined') {
      setCameraError('当前浏览器无法直接录制视频，可以从相册选择。')
      return
    }
    try {
      const mimeType = chooseRecorderMime()
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 2_600_000,
        audioBitsPerSecond: 128_000
      })
      const token = ++locationRequestRef.current
      chunksRef.current = []
      recorderRef.current = recorder
      recordStartRef.current = Date.now()
      setElapsedMs(0)
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data)
      }
      recorder.onerror = () => {
        stopRecording()
        setCameraError('视频没有录好，请再试一次。')
      }
      recorder.onstop = () => {
        const durationMs = Math.min(MAX_VIDEO_MS, Date.now() - recordStartRef.current)
        const mime = recorder.mimeType || mimeType || 'video/webm'
        const blob = new Blob(chunksRef.current, { type: mime })
        chunksRef.current = []
        recorderRef.current = null
        stopCamera()
        if (!blob.size) {
          setCameraError('视频没有录好，请再试一次。')
          return
        }
        finishCapture({
          id: uid(),
          kind: 'video',
          blob,
          mime,
          url: URL.createObjectURL(blob),
          caption: '',
          durationMs,
          capturedAt: new Date().toISOString()
        }, token)
      }
      recorder.start(250)
      setRecording(true)
      timerRef.current = window.setInterval(() => {
        const elapsed = Date.now() - recordStartRef.current
        setElapsedMs(Math.min(MAX_VIDEO_MS, elapsed))
        if (elapsed >= MAX_VIDEO_MS) stopRecording()
      }, 100)
    } catch {
      setCameraError('当前浏览器无法开始录制，可以从相册选择。')
    }
  }

  async function handleFiles(fileList: FileList | null) {
    const files = Array.from(fileList ?? [])
    if (!files.length) return
    const accepted = files.filter((file) => file.type.startsWith('image/') || file.type.startsWith('video/') || /\.(jpe?g|png|webp|gif|heic|heif|mp4|mov|m4v|webm|3gp)$/i.test(file.name))
    if (!accepted.length) {
      toast('请选择照片或小视频', 'error')
      return
    }
    setCameraError('')
    const items: StagedMedia[] = []
    for (const file of accepted) {
      const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|3gp)$/i.test(file.name)
      const mime = file.type || (isVideo ? 'video/mp4' : 'image/jpeg')
      const durationMs = isVideo ? await videoDurationMs(file) : undefined
      const timestamp = file.lastModified ? new Date(file.lastModified).toISOString() : new Date().toISOString()
      items.push({
        id: uid(),
        kind: isVideo ? 'video' : 'photo',
        blob: file,
        mime,
        url: URL.createObjectURL(file),
        caption: '',
        durationMs,
        capturedAt: timestamp,
        fileName: file.name
      })
    }
    setStaged(items)
    setPhase('edit')
  }

  function retake() {
    staged.forEach((item) => URL.revokeObjectURL(item.url))
    setStaged([])
    setLocationName('')
    setCoords(null)
    setLocationSource(null)
    setGeoStatus('idle')
    setGeoError('')
    setCameraError('')
    setElapsedMs(0)
    locationRequestRef.current += 1
    setPhase(initialMode === 'album' ? 'pick' : 'camera')
  }

  function changeLocationName(value: string) {
    setLocationName(value)
    if (locationSource === 'history') {
      setCoords(null)
      setLocationSource(value.trim() ? 'manual' : null)
    } else if (locationSource === null) {
      setLocationSource(value.trim() ? 'manual' : null)
    } else if (locationSource === 'manual' && !value.trim()) {
      setLocationSource(null)
    }
    if (geoStatus === 'error') setGeoError('')
  }

  function pickHistoryPlace(place: PlaceOption) {
    locationRequestRef.current += 1
    setLocationName(place.name)
    if (place.lat != null && place.lng != null) {
      setCoords({ lat: place.lat, lng: place.lng })
      setLocationSource('history')
    } else {
      setCoords(null)
      setLocationSource('manual')
    }
    setGeoStatus('idle')
    setGeoError('')
  }

  async function useCurrentLocation() {
    const token = ++locationRequestRef.current
    setGeoStatus('locating')
    setGeoError('')
    try {
      const point = await getCurrentPosition()
      if (token !== locationRequestRef.current) return
      setCoords({ lat: point.lat, lng: point.lng })
      setLocationSource('device')
      setGeoStatus('ready')
      toast('已记录当前位置')
    } catch (error) {
      if (token !== locationRequestRef.current) return
      setGeoStatus('error')
      setGeoError(geoErrorMessage(error))
    }
  }

  function updateCaption(id: string, caption: string) {
    setStaged((items) => items.map((item) => item.id === id ? { ...item, caption } : item))
  }

  async function saveAll() {
    if (!staged.length || saving) return
    setSaving(true)
    const trimmedName = locationName.trim()
    const records = staged.map((item) => ({
      kind: item.kind,
      blob: item.blob,
      mime: item.mime,
      caption: item.caption.trim(),
      locationName: trimmedName,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      locationSource: coords ? locationSource : trimmedName ? 'manual' as const : null,
      capturedAt: item.capturedAt,
      durationMs: item.durationMs
    }))
    try {
      await onSave(records)
      onClose()
    } catch {
      toast('保存失败，请检查手机存储空间后再试', 'error')
      setSaving(false)
    }
  }

  const modeTitle = initialMode === 'photo' ? '拍张照片' : initialMode === 'video' ? '拍段小视频' : '从相册添加'

  return (
    <div className="full-overlay add-flow" role="dialog" aria-modal="true" aria-label={modeTitle}>
      <header className="flow-header">
        <button className="icon-button" onClick={onClose} aria-label="关闭"><X size={22} /></button>
        <strong>{phase === 'edit' ? '写下这一刻' : modeTitle}</strong>
        <span className="flow-header-space" />
      </header>

      {phase === 'camera' && (
        <div className="camera-stage">
          <video ref={videoRef} className="camera-preview" autoPlay muted playsInline />
          {!cameraReady && !cameraError && (
            <div className="camera-message"><LoaderCircle className="spin" size={26} /><span>正在打开相机…</span></div>
          )}
          {cameraError && (
            <div className="camera-message camera-error">
              <Camera size={30} />
              <strong>{cameraError}</strong>
              <button className="secondary-button light" onClick={() => setPhase('pick')}><Images size={18} />从相册选择</button>
            </div>
          )}
          {!cameraError && (
            <>
              <div className="camera-mode-chip">
                {initialMode === 'video' ? <><Video size={16} />小视频 · 最长 30 秒</> : <><Camera size={16} />照片</>}
              </div>
              <div className="camera-controls">
                {initialMode === 'photo' ? (
                  <button className="shutter" onClick={takePhoto} disabled={!cameraReady} aria-label="拍照"><span /></button>
                ) : recording ? (
                  <div className="recording-controls">
                    <span className="recording-time"><i />{formatDuration(elapsedMs)} / 0:30</span>
                    <button className="shutter stop" onClick={stopRecording} aria-label="停止录制"><Square size={22} fill="currentColor" /></button>
                  </div>
                ) : (
                  <button className="shutter video" onClick={startRecording} disabled={!cameraReady} aria-label="开始录制视频"><span /></button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {phase === 'pick' && (
        <div className="album-pick-stage">
          <input ref={fileInputRef} className="visually-hidden" type="file" accept="image/*,video/*" multiple onChange={(event) => { void handleFiles(event.target.files); event.target.value = '' }} />
          {cameraError && <div className="inline-alert">{cameraError}</div>}
          <button className="album-pick-visual" onClick={() => fileInputRef.current?.click()}>
            <span className="album-icon"><Images size={34} /></span>
            <strong>选择照片或小视频</strong>
            <span>可以一次选多个</span>
          </button>
        </div>
      )}

      {phase === 'edit' && (
        <div className="edit-stage">
          <div className="edit-scroll">
            <div className={`staged-list ${staged.length === 1 ? 'single' : 'multiple'}`}>
              {staged.map((item) => (
                <div className="staged-card" key={item.id}>
                  <div className="staged-media">
                    {item.kind === 'photo'
                      ? <img src={item.url} alt="待保存的照片" />
                      : <video src={item.url} controls playsInline preload="metadata" />}
                    {item.kind === 'video' && item.durationMs ? <span className="media-duration-chip">{formatDuration(item.durationMs)}</span> : null}
                  </div>
                  <textarea
                    className="caption-input"
                    value={item.caption}
                    onChange={(event) => updateCaption(item.id, event.target.value)}
                    placeholder="此刻想说点什么…"
                    rows={staged.length === 1 ? 3 : 2}
                    maxLength={500}
                    aria-label="记录文字"
                  />
                </div>
              ))}
            </div>

            <section className="location-editor">
              <div className="section-kicker"><MapPin size={16} />地点</div>
              <div className="input-with-icon">
                <MapPin size={18} />
                <input
                  value={locationName}
                  onChange={(event) => changeLocationName(event.target.value)}
                  placeholder="给这里起个名字（可不填）"
                  aria-label="地点名称"
                  maxLength={40}
                />
              </div>

              {initialMode === 'album' ? (
                <div className="place-tools">
                  <button className="inline-action" onClick={() => { void useCurrentLocation() }} disabled={geoStatus === 'locating'}>
                    {geoStatus === 'locating' ? <LoaderCircle className="spin" size={17} /> : <Navigation size={17} />}
                    用我现在的位置
                  </button>
                  {places.length > 0 && (
                    <div className="history-places">
                      <span>以前的地点</span>
                      <div className="place-chips">
                        {places.map((place) => (
                          <button key={place.name} className={`place-chip ${locationName === place.name ? 'selected' : ''}`} onClick={() => pickHistoryPlace(place)}>
                            {place.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className={`geo-status ${geoStatus}`}>
                  {geoStatus === 'locating' && <><LoaderCircle className="spin" size={16} />正在记下拍摄位置…</>}
                  {geoStatus === 'ready' && <><Check size={16} />已自动记下拍摄位置</>}
                  {geoStatus === 'error' && <><MapPin size={16} />{geoError}，仍可只写地点名</>}
                  {geoStatus === 'idle' && <><MapPin size={16} />这里可以只填名字，也可以不填</>}
                </div>
              )}
              {initialMode === 'album' && geoStatus === 'ready' && <div className="geo-status ready"><Check size={16} />已记录当前位置</div>}
              {initialMode === 'album' && geoStatus === 'error' && <div className="geo-status error"><MapPin size={16} />{geoError}</div>}
            </section>
          </div>

          <footer className="edit-footer">
            <button className="secondary-button" onClick={retake} disabled={saving}><RotateCcw size={18} />重选</button>
            <button className="primary-button grow" onClick={() => { void saveAll() }} disabled={saving || !staged.length || (initialMode !== 'album' && geoStatus === 'locating')}>
              {saving ? <LoaderCircle className="spin" size={19} /> : <Check size={19} />}
              {staged.length > 1 ? `保存 ${staged.length} 条记录` : '保存这条记录'}
            </button>
          </footer>
        </div>
      )}
    </div>
  )
}
