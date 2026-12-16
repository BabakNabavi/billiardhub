'use client'

/* عکس‌های صفحه‌ی بی‌صاحب در دیالوگِ ویرایشِ مدیر (دی ۱۴۰۵): یک عکسِ تکی (لوگو/عکس،
   کاور) و گالری. هر فایل پیش از بارگذاری در مرورگر کوچک و WebP می‌شود (شفافیتِ لوگو
   می‌ماند) و با همان uploadFileِ سایت به Storage می‌رود؛ سرور فقط همین نشانی‌ها را
   می‌پذیرد (app/api/admin/businesses/page). */

import { useRef, useState } from 'react'
import { ImagePlus, Trash2, X } from 'lucide-react'
import { uploadFile } from '@/lib/supabase'
import { GALLERY_MAX } from '@/lib/business/page-edit'
import type { BizKind } from './types'
import { fa } from './types'

const BTN = 'inline-flex min-h-11 items-center gap-2 rounded-field border border-line/15 bg-white px-3 text-sm font-semibold text-ink-2 transition-colors hover:bg-black/[.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep disabled:cursor-not-allowed disabled:opacity-50'

async function shrink(file: File, maxDim: number): Promise<File> {
  try {
    const bmp = await createImageBitmap(file)
    const s = Math.min(1, maxDim / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s)
    c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height)
    bmp.close()
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/webp', 0.82))
    return blob ? new File([blob], 'image', { type: blob.type }) : file
  } catch { return file }
}

async function upload(kind: BizKind, id: string, file: File, maxDim: number): Promise<string | null> {
  const f = await shrink(file, maxDim)
  const name = `admin-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
  return uploadFile('club-media', f, kind === 'club' ? `clubs/${id}/images/${name}` : `profiles/${kind}/${id}/${name}`)
}

interface Ctx { kind: BizKind; id: string; onBusy: (delta: number) => void; onError: (m: string) => void }

/** یک عکس: لوگو/عکسِ پروفایل (مربع) یا کاور (پهن) */
export function SingleImageField({ label, value, onChange, wide, ctx }: {
  label: string; value: string; onChange: (url: string) => void; wide?: boolean; ctx: Ctx
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const pick = async (file: File | undefined) => {
    if (!file) return
    setBusy(true); ctx.onBusy(1)
    try {
      const url = await upload(ctx.kind, ctx.id, file, wide ? 1600 : 800)
      if (url) onChange(url); else ctx.onError('بارگذاری عکس انجام نشد؛ دوباره تلاش کنید')
    } finally { setBusy(false); ctx.onBusy(-1); if (input.current) input.current.value = '' }
  }
  return (
    <div className="grid gap-2">
      <span className="text-[13px] font-semibold text-ink">{label}</span>
      <div className="flex flex-wrap items-center gap-3">
        <div className={`flex shrink-0 items-center justify-center overflow-hidden border border-line/15 bg-black/[.03] ${wide ? 'aspect-[16/6] w-full max-w-80 rounded-card' : 'size-20 rounded-card'}`}>
          {value
            // eslint-disable-next-line @next/next/no-img-element -- پیش‌نمایشِ پنلِ مدیر
            ? <img src={value} alt="" className="h-full w-full object-cover" />
            : <ImagePlus size={22} className="text-ink-3" aria-hidden />}
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1}
            onChange={e => void pick(e.target.files?.[0])} />
          <button type="button" className={BTN} disabled={busy} onClick={() => input.current?.click()}>
            <ImagePlus size={15} aria-hidden />{busy ? 'در حال بارگذاری…' : value ? 'عوض کردن' : 'انتخاب عکس'}
          </button>
          {value && !busy && (
            <button type="button" className={BTN} onClick={() => onChange('')}>
              <Trash2 size={15} aria-hidden />حذف
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** گالری: افزودنِ چندتایی تا سقف، حذفِ تکی */
export function GalleryField({ label, value, onChange, ctx }: {
  label: string; value: string[]; onChange: (next: (prev: string[]) => string[]) => void; ctx: Ctx
}) {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState(0)
  const room = GALLERY_MAX - value.length - pending
  const add = async (files: FileList | null) => {
    const list = [...(files ?? [])].slice(0, Math.max(0, room))
    if (input.current) input.current.value = ''
    if (!list.length) return
    setPending(p => p + list.length); ctx.onBusy(list.length)
    let failed = 0
    for (const f of list) {
      const url = await upload(ctx.kind, ctx.id, f, 1600)
      if (url) onChange(prev => [...prev, url].slice(0, GALLERY_MAX)); else failed++
      setPending(p => p - 1); ctx.onBusy(-1)
    }
    if (failed) ctx.onError(`${fa(failed)} عکس بارگذاری نشد؛ دوباره تلاش کنید`)
  }
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline gap-2">
        <span className="text-[13px] font-semibold text-ink">{label}</span>
        <span className="ms-auto text-xs text-ink-3">{fa(value.length)} از {fa(GALLERY_MAX)}</span>
      </div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {value.map((u, i) => (
          <li key={u} className="relative aspect-square overflow-hidden rounded-card border border-line/15 bg-black/[.03]">
            {/* eslint-disable-next-line @next/next/no-img-element -- پیش‌نمایشِ پنلِ مدیر */}
            <img src={u} alt={`عکس ${fa(i + 1)}`} className="h-full w-full object-cover" />
            <button type="button" aria-label={`حذف عکس ${fa(i + 1)}`} onClick={() => onChange(prev => prev.filter(x => x !== u))}
              className="absolute end-1 top-1 inline-flex size-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
              <X size={15} aria-hidden />
            </button>
          </li>
        ))}
        {Array.from({ length: pending }, (_, i) => (
          <li key={`p${i}`} aria-hidden className="aspect-square animate-pulse rounded-card bg-black/[.06]" />
        ))}
        {room > 0 && (
          <li>
            <input ref={input} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1}
              onChange={e => void add(e.target.files)} />
            <button type="button" onClick={() => input.current?.click()}
              className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-card border border-dashed border-line/30 text-xs font-semibold text-ink-2 transition-colors hover:bg-black/[.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
              <ImagePlus size={20} aria-hidden />افزودن عکس
            </button>
          </li>
        )}
      </ul>
    </div>
  )
}
