import { useMemo, useState } from 'react'
import { Check, ClipboardPaste, Copy, MapPinned, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import type { WishItem } from '../types'

interface WishlistPageProps {
  items: WishItem[]
  onAdd: (text: string) => Promise<void>
  onUpdate: (item: WishItem, patch: Partial<WishItem>) => Promise<void>
  onDelete: (item: WishItem) => Promise<void>
  toast: (message: string, tone?: 'info' | 'error') => void
}

export function WishlistPage({ items, onAdd, onUpdate, onDelete, toast }: WishlistPageProps) {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const imageBase = import.meta.env.BASE_URL

  const sorted = useMemo(() => [...items].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  }), [items])
  const pendingCount = items.filter((item) => !item.done).length

  async function pasteFromClipboard() {
    if (!navigator.clipboard?.readText) {
      toast('当前浏览器不能直接读取剪贴板，长按输入框粘贴即可', 'error')
      return
    }
    try {
      const text = await navigator.clipboard.readText()
      if (!text.trim()) {
        toast('剪贴板里还没有文字')
        return
      }
      setDraft(text.trim())
      toast('已从剪贴板粘贴')
    } catch {
      toast('没有获得剪贴板权限，长按输入框也能粘贴', 'error')
    }
  }

  async function addItem() {
    const text = draft.trim()
    if (!text || busy) return
    setBusy(true)
    try {
      await onAdd(text)
      setDraft('')
      toast('已加入想去清单')
    } catch {
      toast('没有保存成功，请再试一次', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function saveEdit(item: WishItem) {
    const text = editText.trim()
    if (!text) return
    try {
      await onUpdate(item, { text })
      setEditingId(null)
      toast('清单已更新')
    } catch {
      toast('修改没有保存成功', 'error')
    }
  }

  async function copyItem(item: WishItem) {
    try {
      await navigator.clipboard.writeText(item.text)
      toast('这段文字已复制')
    } catch {
      toast('复制失败，可以长按文字手动复制', 'error')
    }
  }

  return (
    <div className="page wishlist-page">
      <header className="page-heading wish-heading">
        <div>
          <span className="heading-kicker"><MapPinned size={16} />心愿地图</span>
          <h1>想去清单</h1>
          <p>{pendingCount ? `还有 ${pendingCount} 个地方，等着出发。` : '心里有想去的地方，路就有了方向。'}</p>
        </div>
        <div className="heading-count"><strong>{items.length}</strong><span>个心愿</span></div>
      </header>

      <section className="wish-composer">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="把想去的地方贴在这里…"
          rows={5}
          aria-label="想去的地方"
        />
        <div className="composer-actions">
          <button className="secondary-button paste-button" onClick={() => { void pasteFromClipboard() }}><ClipboardPaste size={18} />粘贴</button>
          <button className="primary-button grow" onClick={() => { void addItem() }} disabled={!draft.trim() || busy}><Plus size={19} />加入清单</button>
        </div>
      </section>

      <main className="wish-content">
        {sorted.length === 0 ? (
          <section className="wish-empty">
            <div className="wish-empty-visual">
              <img src={`${imageBase}images/memory-empty.webp`} alt="海岸与远山" />
              <span><ClipboardPaste size={20} /></span>
            </div>
            <h2>清单还在等第一个心愿</h2>
            <p>在小红书或大众点评复制一段话，回来贴进来。</p>
          </section>
        ) : (
          <div className="wish-list">
            {sorted.map((item) => (
              <article className={`wish-card ${item.done ? 'done' : ''}`} key={item.id}>
                <button
                  className="wish-check"
                  onClick={() => { void onUpdate(item, { done: !item.done }) }}
                  aria-label={item.done ? '标记为还没去' : '标记为已去过'}
                  aria-pressed={item.done}
                >
                  {item.done && <Check size={17} strokeWidth={3} />}
                </button>
                <div className="wish-card-main">
                  {editingId === item.id ? (
                    <>
                      <textarea className="wish-edit-input" value={editText} onChange={(event) => setEditText(event.target.value)} rows={4} autoFocus />
                      <div className="wish-edit-actions">
                        <button className="small-button primary" onClick={() => { void saveEdit(item) }}><Save size={15} />保存</button>
                        <button className="small-button" onClick={() => setEditingId(null)}><X size={15} />取消</button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p>{item.text}</p>
                      <span className="wish-meta">{item.done ? '已经去过' : '等一个出发的日子'}</span>
                    </>
                  )}
                </div>
                {editingId !== item.id && (
                  <div className="wish-card-actions">
                    <button className="icon-button subtle" onClick={() => { void copyItem(item) }} aria-label="复制"><Copy size={17} /></button>
                    <button className="icon-button subtle" onClick={() => { setEditingId(item.id); setEditText(item.text) }} aria-label="编辑"><Pencil size={17} /></button>
                    <button className="icon-button subtle danger-text" onClick={() => { void onDelete(item) }} aria-label="删除"><Trash2 size={17} /></button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
