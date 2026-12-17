export function chooseRecorderMime() {
  if (typeof MediaRecorder === 'undefined') return ''
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm'
  ]
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? ''
}

export function videoDurationMs(blob: Blob) {
  return new Promise<number>((resolve) => {
    const url = URL.createObjectURL(blob)
    const video = document.createElement('video')
    const finish = (ms: number) => {
      URL.revokeObjectURL(url)
      resolve(Number.isFinite(ms) ? Math.round(ms) : 0)
    }
    video.preload = 'metadata'
    video.onloadedmetadata = () => finish(video.duration * 1000)
    video.onerror = () => finish(0)
    video.src = url
  })
}

export function formatDuration(ms?: number) {
  if (!ms || ms < 1000) return '0:00'
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function extensionForMime(mime: string, kind: 'photo' | 'video') {
  if (mime.includes('mp4')) return 'mp4'
  if (mime.includes('webm')) return 'webm'
  if (mime.includes('png')) return 'png'
  if (mime.includes('webp')) return 'webp'
  return kind === 'photo' ? 'jpg' : 'mp4'
}
