'use client';

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Heart, Send, Check, Smile } from 'lucide-react';
import { useAuthStore } from '../store/auth.store';
import api from '../lib/api';
import { getStoredStories, pickStoryRole, storyLimitFor, canPostStory, countTodayStories, type StoredStory } from '../lib/story-store';
import { publicDisplayName } from '../lib/public-name';
import { addStoryReply } from '../lib/story-inbox';
import { useSocialInteractions } from './features/FeatureFlags';
import Avatar from './ui/Avatar';
import { StoryBubble } from './stories/StoryBubble';
import { uploadFile } from '../lib/supabase';
import { fetchStoriesOrNull, postStory, sendDM, fetchSeen, markSeen, type SStory } from '../lib/social';
import { useVisualViewport } from '../lib/useVisualViewport';
import { readEmbeddedFeed, fetchStoryFeed, readEmbeddedSocial, type FeedGroup } from '../lib/story-feed-client';
import { StoryCaption } from './stories/StoryCaption';

interface StoryItem {
  id: string;
  caption?: string;
  createdAt: string;
  mediaUrl?: string;
  mediaType?: string;
}

interface StoryGroup {
  userId: string;
  userName: string;
  userAvatar: string;
  logoUrl?: string;
  userRole: string;
  roleColor: string;
  roleLabel: string;
  allSeen: boolean;
  stories: StoryItem[];
  ownerKey?: string;   // برای هدف‌گذاری ریپلای/دایرکت (استوری سمت‌سرور)
  /* عکس *زنده*ی صاحب استوری.  عکس لحظه‌ی انتشار است و با
     عوض‌شدن عکس پروفایل به‌روز نمی‌شود؛ این یکی می‌شود. */
  avatarSrc?: string;
}

/* استوری‌های نمونه حذف شدند — نوزده کاربر ساختگی (مربی، داور،
   فروشگاه) که روی صفحه‌ی اصلی کنار استوری‌های واقعی نشان داده
   می‌شدند و هیچ‌کدام وجود خارجی نداشتند. */

const emojis = ['❤️','🔥','👏','😮','😂','🎱','💪','🏆'];
/* استیکرهای سریع پاسخ استوری — ست مدرن و به‌روز */
const STICKERS = ['❤️','😍','😂','😮','🔥','👏','💯','🎯'];
const bgGradients: Record<string,string> = {
  club:    'linear-gradient(160deg,#011a0f 0%,#022c22 50%,#065f46 100%)',
  player:  'linear-gradient(160deg,#060e1a 0%,#0c1f35 50%,#075985 100%)',
  coach:   'linear-gradient(160deg,#0e0520 0%,#1e0a3c 50%,#4c1d95 100%)',
  shop:    'linear-gradient(160deg,#100900 0%,#1c1000 50%,#78350f 100%)',
  admin:   'linear-gradient(160deg,#0f0303 0%,#1a0505 50%,#7f1d1d 100%)',
  referee: 'linear-gradient(160deg,#060e12 0%,#0a1a24 50%,#0e4d6e 100%)',
  club_owner:   'linear-gradient(160deg,#011a0f 0%,#022c22 50%,#065f46 100%)',
  seller:       'linear-gradient(160deg,#100900 0%,#1c1000 50%,#78350f 100%)',
  manufacturer: 'linear-gradient(160deg,#04140d 0%,#06281c 50%,#047857 100%)',
  technician:   'linear-gradient(160deg,#0a0a1a 0%,#141433 50%,#3730a3 100%)',
};
const STORY_DURATION = 15000;

function relativeTime(expiresAt: string): string {
  const uploadedAt = new Date(new Date(expiresAt).getTime() - 24 * 60 * 60 * 1000);
  const diffMs = Date.now() - uploadedAt.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffH = Math.floor(diffMin / 60);
  if (diffH >= 1) return `${diffH} ساعت پیش`;
  return `${Math.max(1, diffMin)} دقیقه پیش`;
}

function relativeTimeFrom(createdAt: number): string {
  const diffMin = Math.floor((Date.now() - createdAt) / 60000);
  const diffH = Math.floor(diffMin / 60);
  if (diffH >= 1) return `${diffH} ساعت پیش`;
  return `${Math.max(1, diffMin)} دقیقه پیش`;
}

/* Group user-posted (localStorage) stories by owner → StoryGroup[]. */
function buildLocalGroups(stories: StoredStory[]): StoryGroup[] {
  const byOwner = new Map<string, StoredStory[]>();
  for (const s of stories) {
    const arr = byOwner.get(s.ownerKey) ?? [];
    arr.push(s);
    byOwner.set(s.ownerKey, arr);
  }
  return Array.from(byOwner.values()).map((arr): StoryGroup => {
    const sorted = [...arr].sort((a, b) => a.createdAt - b.createdAt);
    const first = sorted[0]!;
    return {
      userId: `local-${first.ownerKey}`,
      userName: first.userName,
      userAvatar: first.avatar,
      logoUrl: first.logoUrl,
      userRole: first.roleKey,
      roleColor: first.roleColor,
      roleLabel: first.roleLabel,
      allSeen: false,
      stories: sorted.map(s => ({
        id: s.id,
        caption: s.caption || undefined,
        createdAt: relativeTimeFrom(s.createdAt),
        mediaUrl: s.mediaUrl,
        mediaType: s.mediaType === 'video' ? 'video' : 'image',
      })),
    };
  });
}

/* استوری سمت‌سرور (Supabase) — بین همه‌ی دستگاه‌ها و کاربران دیده می‌شود. */
function buildServerGroups(stories: SStory[]): StoryGroup[] {
  const byOwner = new Map<string, SStory[]>();
  for (const s of stories) {
    const arr = byOwner.get(s.ownerKey) ?? [];
    arr.push(s); byOwner.set(s.ownerKey, arr);
  }
  return Array.from(byOwner.entries()).map(([ownerKey, arr]): StoryGroup => {
    const sorted = [...arr].sort((a, b) => a.createdAt - b.createdAt);
    const first = sorted[0]!;
    return {
      userId: `srv-${ownerKey}`, ownerKey,
      userName: first.userName, userAvatar: first.avatar, logoUrl: first.logoUrl,
      userRole: first.roleKey, roleColor: first.roleColor, roleLabel: first.roleLabel,
      allSeen: false,
      stories: sorted.map(s => ({ id: s.id, caption: s.caption || undefined, createdAt: relativeTimeFrom(s.createdAt), mediaUrl: s.mediaUrl, mediaType: (s.mediaType === 'video' ? 'video' : 'image') as 'image' | 'video' })),
    };
  });
}

/* فیدِ باشگاه/فروشگاه ⟵ گروه‌های نوار (نقش، رنگ، برچسب، گیرنده‌ی دایرکت) */
const feedToGroups = (feed: FeedGroup[]): StoryGroup[] => feed.map((g): StoryGroup => {
    const stories: StoryItem[] = g.stories.map(st => ({
      id: st.id,
      caption: st.text || undefined,
      createdAt: relativeTime(st.expiresAt),
      mediaUrl: st.mediaUrl,
      mediaType: st.mediaType || 'image',
    }))
    return g.kind === 'club'
      ? {
        userId: `api-club-${g.id}`,
        userName: g.name,
        userAvatar: g.name?.[0] ?? '؟',
        logoUrl: g.logo,
        userRole: 'club',
        roleColor: '#0A66C2',
        roleLabel: 'باشگاه',
        allSeen: false,
        stories,
      }
      : {
        userId: `api-seller-${g.id}`,
        /* پاسخ به استوری فروشگاه باید به دایرکت **مالک** برسد، نه نامک */
        ownerKey: g.ownerKey,
        userName: g.name,
        userAvatar: g.name[0] ?? 'ف',
        logoUrl: g.logo,
        userRole: 'shop',
        roleColor: '#f59e0b',
        roleLabel: 'فروشگاه',
        allSeen: false,
        stories,
      }
  })

/* همان فهرست؟ (شناسه، عکس، نام، استوری‌ها) — پاسخِ بی‌تغییرِ تازه‌سازی رندر و
   بارگذاریِ دوباره‌ی عکس‌ها را راه نیندازد */
const groupsKey = (gs: StoryGroup[]) => gs.map(g =>
  `${g.userId}|${g.logoUrl ?? ''}|${g.userName}|${g.roleColor}|${g.stories.map(x => `${x.id}:${x.mediaUrl}`).join(',')}`).join(' ¦ ');
const sameGroups = (a: StoryGroup[], b: StoryGroup[]) => a.length === b.length && groupsKey(a) === groupsKey(b);

/* ── استوری فروشگاه از لوکال‌استوریج حذف شد ──
   تابع قبلی `listSellerProfiles()` را می‌خواند، یعنی حافظه‌ی همان
   مرورگر. نتیجه‌اش این بود که استوری فروشگاه فقط روی دستگاه خود
   فروشنده دیده می‌شد و برای بقیه‌ی دنیا اصلا وجود نداشت — و با
   پاک‌شدن حافظه، برای خودش هم.

   حالا هر دو شکل استوری فروشگاه از سرور می‌آیند و در همان شاخه‌ی
   `apiGroups` پایین فایل ساخته می‌شوند. */

/* Downscale + re-encode a story image before storing (localStorage quota). */
function compressStory(file: File): Promise<string> {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onerror = () => resolve('');
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const im = document.createElement('img');
      im.onerror = () => resolve(dataUrl);
      im.onload = () => {
        const maxDim = 1080;
        let w = im.naturalWidth || im.width;
        let h = im.naturalHeight || im.height;
        if (w >= h && w > maxDim)     { h = Math.round((h * maxDim) / w); w = maxDim; }
        else if (h > w && h > maxDim) { w = Math.round((w * maxDim) / h); h = maxDim; }
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(dataUrl); return; }
        ctx.drawImage(im, 0, 0, w, h);
        try { resolve(canvas.toDataURL('image/jpeg', 0.72)); } catch { resolve(dataUrl); }
      };
      im.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/* ── Story viewer ── */
function StoryViewer({ groups, activeGroup, activeStory, liked, showEmojis, comment, sentReaction, paused, replySent, canReply, interactionsOn, onClose, onNext, onPrev, onLike, onReaction, onToggleEmojis, onComment, onSendComment, onReplyFocus, onReplyBlur, onLinkHold, durationMs = STORY_DURATION, onVideoDuration }: any) {
  const currentGroup = groups[activeGroup];
  const currentStory = currentGroup?.stories[activeStory];

  /* استوری تمام‌صفحه و کاملا ثابت می‌ماند (هیچ تغییری نمی‌کند)؛ فقط کیبورد + فیلد
     پاسخ رویش می‌آید. لایه‌ی پاسخ دقیقا روی ناحیه‌ی دیدنی می‌نشیند و استوری با
     translateY(offsetTop) در جایش پین می‌شود تا روی iOS جابجا/نصفه نشود. */
  const vp = useVisualViewport();
  useEffect(() => {
    const html = document.documentElement, body = document.body;
    const prevH = html.style.overflow, prevB = body.style.overflow;
    const sy = window.scrollY;
    html.style.overflow = 'hidden'; body.style.overflow = 'hidden';
    /* iOS هنگام فوکوس اینپوت، سند را برنامه‌ای اسکرول می‌کند و overflow:hidden جلویش
       را نمی‌گیرد ⇒ استوری بالا می‌رفت و سایت زیر پیدا می‌شد. body را فیکس می‌کنیم تا
       سند اصلا اسکرول‌پذیر نباشد؛ خود استوری inset:0 کامل و دست‌نخورده می‌ماند. */
    body.style.position = 'fixed'; body.style.top = `-${sy}px`;
    body.style.left = '0'; body.style.right = '0'; body.style.width = '100%';
    const block = (e: TouchEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && t.closest && t.closest('.story-msg-input')) return;
      e.preventDefault();
    };
    document.addEventListener('touchmove', block, { passive: false });
    /* هر تلاش اسکرول باقی‌مانده را همان لحظه خنثی کن */
    const keepTop = () => { if (window.scrollY !== 0) window.scrollTo(0, 0); };
    window.addEventListener('scroll', keepTop);
    return () => {
      html.style.overflow = prevH; body.style.overflow = prevB;
      body.style.position = ''; body.style.top = ''; body.style.left = ''; body.style.right = ''; body.style.width = '';
      document.removeEventListener('touchmove', block);
      window.removeEventListener('scroll', keepTop);
      window.scrollTo(0, sy);
    };
  }, []);

  if (!currentGroup || !currentStory) return null;

  const hasMedia = !!currentStory.mediaUrl;

  return createPortal(
    <>
      <style>{`
        @keyframes storyModalIn { from{opacity:0;transform:scale(0.92);}to{opacity:1;transform:none;} }
        @keyframes overlayFadeIn { from{opacity:0;}to{opacity:1;} }
        @keyframes storyProgress { from{width:0%;}to{width:100%;} }
        @keyframes stkIn { from{opacity:0;transform:translateY(12px);}to{opacity:1;transform:none;} }
        @keyframes reactionFloat {
          0%{opacity:1;transform:translateX(-50%) translateY(0) scale(0.5);}
          40%{opacity:1;transform:translateX(-50%) translateY(-60px) scale(1.6);}
          100%{opacity:0;transform:translateX(-50%) translateY(-130px) scale(1);}
        }
        .story-reaction-pop { position:absolute;bottom:28px;left:50%;font-size:52px;pointer-events:none;z-index:60;animation:reactionFloat 2.2s ease forwards; }
        /* پیل پاسخ — خط‌دار و شفاف روی نوار مشکی (مثل دایرکت اینستاگرام) */
        .story-msg-input { flex:1;min-width:0;background:transparent;border:1.5px solid rgba(255,255,255,0.55);border-radius:100px;padding:13px 20px;color:#fff;font-size:14px;font-weight:500;outline:none;font-family:inherit; }
        .story-msg-input::placeholder { color:rgba(255,255,255,0.7); }
        .story-msg-input:focus { border-color:rgba(255,255,255,0.9); }
        /* آیکون‌های خطی سفید، بدون پس‌زمینه */
        .story-ic { width:40px;height:40px;border-radius:50%;border:none;background:none;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:transform .2s ease;color:#fff; }
        .story-ic:hover { transform:scale(1.14); }
        .story-ic.on { color:#ef4444; }
        /* ردیف استیکر سریع — بار شیشه‌ای افقی */
        .story-stk { display:flex;justify-content:space-around;gap:4px;background:rgba(30,28,34,0.7);border:1px solid rgba(255,255,255,0.14);border-radius:100px;padding:9px 12px;margin-bottom:12px;backdrop-filter:blur(24px);animation:stkIn .22s cubic-bezier(.22,1,.36,1) both; }
        .story-stk button { background:none;border:none;cursor:pointer;font-size:28px;line-height:1;padding:2px;transition:transform .18s cubic-bezier(.22,1,.36,1); }
        .story-stk button:hover { transform:scale(1.35) translateY(-2px); }
      `}</style>
      {/* رپر تمام‌صفحه و کاملا ثابت — بدون transform (transform روی iOS فیکس‌بودن را
          می‌شکند و استوری با اسکرول حرکت می‌کند و سایت زیر پیدا می‌شود) */}
      <div onClick={onClose} style={{ position:'fixed',inset:0,zIndex:99999,background:'rgba(0,0,0,0.96)',backdropFilter:'blur(8px)',animation:'overlayFadeIn .2s ease' }}>

        {/* ── کارت استوری: تمام‌ارتفاع و ثابت ── */}
        {/* ── چرا وسط‌چینی با margin و نه translateX ──
            پیش‌تر `left:50%` با `transform:translateX(-50%)` وسط‌چین
            می‌شد. ولی `storyModalIn` هم روی `transform` کار می‌کند و
            یک عنصر فقط **یک** `transform` دارد: انیمیشن مقدار
            اینلاین را کنار می‌زد.

            نتیجه‌اش همان چیزی بود که دیده می‌شد — استوری از سمت
            راست وارد می‌شد (چون `translateX(-50%)` در طول انیمیشن
            وجود نداشت و لبه‌ی راستش روی وسط صفحه می‌نشست)، و در
            فریم آخر که انیمیشن تمام می‌شد ناگهان به مرکز می‌پرید.
            همان «سکته».

            با `left:0; right:0; margin:0 auto` وسط‌چینی کار چیدمان
            است نه transform، و انیمیشن آزاد می‌ماند. */}
        <div onClick={e => e.stopPropagation()} style={{ position:'absolute',top:0,bottom:0,left:0,right:0,margin:'0 auto',width:'min(440px,100vw)',overflow:'hidden',animation:'storyModalIn .3s cubic-bezier(.22,1,.36,1) both',boxShadow:'0 0 80px rgba(0,0,0,0.6)' }}>

          {hasMedia ? (
            <div style={{ position:'absolute', inset:0, background:'#0B0B0C' }}>
              {/* ── پس‌زمینه‌ی محو ──
                  همان عکس، بزرگ‌شده و بلور‌شده، فقط برای پرکردن قاب.
                  بدون این، عکسی که نسبت ابعادش با قاب فرق دارد یا باید
                  بریده شود یا کنارش نوار سیاه بیفتد. */}
              <img aria-hidden="true" loading="eager" decoding="async" src={currentStory.mediaUrl} alt=""
                style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover',
                         filter:'blur(28px) brightness(0.55)', transform:'scale(1.15)' }} />

              {/* ── خود عکس ──
                  `contain` به‌جای `cover`: کل تصویر دیده می‌شود. پیش‌تر
                  `cover` بود و هر عکسی که عمودی/افقی‌تر از قاب بود، نیمی
                  از آن بریده می‌شد.

                  `loading="eager"` عمدی است: این عکس همان لحظه‌ی باز شدن
                  دیده می‌شود. با lazy مرورگر گاهی بارگذاری را عقب
                  می‌انداخت و کاربر چند لحظه صفحه‌ی سیاه می‌دید. */}
              {currentStory.mediaType === 'video'
                /* ویدیو یک‌بار و با صدا پخش می‌شود و مدتش زمانِ استوری است (آذرِ ۱۴۰۵).
                   مرورگری که پخشِ صدادار را نپذیرد، بی‌صدا پخش می‌کند. */
                ? <video key={currentStory.id} src={currentStory.mediaUrl} autoPlay playsInline preload="auto"
                    ref={(v) => { if (v) v.muted = false }}
                    onLoadedMetadata={(e) => onVideoDuration?.((e.currentTarget as HTMLVideoElement).duration)}
                    onPlay={(e) => { const v = e.currentTarget as HTMLVideoElement; if (paused) v.pause() }}
                    onError={() => onVideoDuration?.(NaN)}
                    onCanPlay={(e) => { const v = e.currentTarget as HTMLVideoElement; void v.play().catch(() => { v.muted = true; void v.play().catch(() => {}) }) }}
                    style={{ position:'relative', width:'100%', height:'100%', objectFit:'contain' }} />
                : <img loading="eager" decoding="async" fetchPriority="high"
                    src={currentStory.mediaUrl} alt="story"
                    style={{ position:'relative', width:'100%', height:'100%', objectFit:'contain' }} />}
              <div style={{ position:'absolute', inset:0, background:'linear-gradient(to bottom, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0) 26%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.55) 100%)' }} />
            </div>
          ) : (
            <div style={{ position:'absolute',inset:0,background:bgGradients[currentGroup.userRole]||bgGradients.player }}>
              <div style={{ position:'absolute',top:'-100px',left:'50%',transform:'translateX(-50%)',width:'350px',height:'350px',borderRadius:'50%',background:`radial-gradient(${currentGroup.roleColor}25,transparent 65%)`,pointerEvents:'none' }} />
              <div style={{ position:'absolute',inset:0,display:'flex',alignItems:'center',justifyContent:'center',fontSize:'154px',opacity:0.05,userSelect:'none',pointerEvents:'none' }}>🎱</div>
            </div>
          )}

          {/* Progress bars */}
          <div style={{ position:'absolute',top:'calc(env(safe-area-inset-top) + 12px)',left:'12px',right:'12px',display:'flex',gap:'5px',zIndex:50,direction:'ltr' }}>
            {currentGroup.stories.map((_: any,si: number) => (
              <div key={si} style={{ flex:1,height:'3px',background:'rgba(255,255,255,0.25)',borderRadius:'3px',overflow:'hidden' }}>
                {si < activeStory ? (
                  <div style={{ width:'100%',height:'100%',background:'rgba(255,255,255,0.95)',borderRadius:'3px' }} />
                ) : si === activeStory ? (
                  <div key={`p-${activeGroup}-${activeStory}`} style={{ height:'100%',background:'rgba(255,255,255,0.95)',borderRadius:'3px',boxShadow:'0 0 6px rgba(255,255,255,0.7)',animation:`storyProgress ${durationMs}ms linear forwards`,animationPlayState: paused ? 'paused' : 'running' }} />
                ) : null}
              </div>
            ))}
          </div>

          {/* Header */}
          <div style={{ position:'absolute',top:'calc(env(safe-area-inset-top) + 26px)',left:'12px',right:'12px',display:'flex',alignItems:'center',gap:'10px',zIndex:50 }}>
            <div style={{ width:'40px',height:'40px',borderRadius:'50%',flexShrink:0,background:`${currentGroup.roleColor}25`,border:`2px solid ${currentGroup.roleColor}90`,display:'flex',alignItems:'center',justifyContent:'center',overflow:'hidden' }}>
              <Avatar src={currentGroup.avatarSrc ?? currentGroup.logoUrl} alt={currentGroup.userName}
                size={36} background="transparent" iconColor="rgba(255,255,255,0.9)" />
            </div>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ color:'#fff',fontWeight:600,fontSize:'15px',textShadow:'0 1px 4px rgba(0,0,0,0.5)' }}>{currentGroup.userName}</div>
              <div style={{ color:'rgba(255,255,255,0.7)',fontSize:'12px',textShadow:'0 1px 4px rgba(0,0,0,0.5)' }}>{currentStory.createdAt}</div>
            </div>
            <span style={{ fontSize:'11px',color:'#fff',background:`${currentGroup.roleColor}`,borderRadius:'20px',padding:'3px 11px',fontWeight:600,flexShrink:0 }}>{currentGroup.roleLabel}</span>
            <button type="button" aria-label="بستن استوری" onClick={onClose} style={{ width:'32px',height:'32px',borderRadius:'50%',background:'none',border:'none',cursor:'pointer',color:'#fff',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0 }}><X size={22} /></button>
          </div>

          {/* نواحی لمس قبلی/بعدی */}
          <button aria-label="استوری بعدی" onClick={onNext} style={{ position:'absolute',right:0,top:'80px',bottom:'70px',width:'38%',background:'transparent',border:'none',cursor:'pointer',zIndex:10 }} />
          <button aria-label="استوری قبلی" onClick={onPrev} style={{ position:'absolute',left:0,top:'80px',bottom:'70px',width:'38%',background:'transparent',border:'none',cursor:'pointer',zIndex:10 }} />

          {currentStory.caption && (
            <div style={{ position:'absolute',bottom:'calc(env(safe-area-inset-bottom) + 92px)',left:'14px',right:'14px',zIndex:20 }}>
              <div style={{ background:'rgba(0,0,0,0.42)',borderRadius:'16px',padding:'12px 16px',backdropFilter:'blur(14px)' }}>
                {/* لینک‌های کپشن لمس‌شدنی‌اند (`StoryCaption`) */}
                <StoryCaption text={currentStory.caption} onInternal={onClose} onHold={onLinkHold} />
              </div>
            </div>
          )}

          {sentReaction && <div className="story-reaction-pop">{sentReaction}</div>}
        </div>

      </div>{/* پایان رپر استوری — استوری اینجا کامل و دست‌نخورده می‌ماند */}

      {/* ── لایه‌ی پاسخ: دقیقا روی ناحیه‌ی دیدنی (بالای کیبورد)؛ pointerEvents:none تا
          لمس‌ها به استوری پشت برسند، فقط خود نوار پاسخ کلیک‌پذیر است ──

          کل این لایه پشت پرچم «تعاملات اجتماعی» است. وقتی خاموش باشد
          هیچ‌چیز آن رندر نمی‌شود — نه اینپوت پاسخ، نه لایک، نه استیکر،
          نه دکمه‌ی ارسال، و نه حتی CTAی «برای پاسخ وارد شوید» که برای
          مهمان نمایش داده می‌شد. چون لایه‌ی جداست، خود استوری (تصویر،
          نوار پیشرفت، ناوبری قبلی/بعدی، بستن) اصلا دست نمی‌خورد. */}
      {interactionsOn && (
      <div style={{ position:'fixed',left:0,right:0,top:0,height:vp.height||'100dvh',transform: vp.offsetTop ? `translateY(${vp.offsetTop}px)` : undefined,zIndex:100000,pointerEvents:'none',display:'flex',flexDirection:'column',justifyContent:'flex-end',alignItems:'center' }}>
        <div onClick={e => e.stopPropagation()} style={{ pointerEvents:'auto',width:'min(440px,96vw)',padding: vp.kb>0 ? '0 0 8px' : '0 0 calc(env(safe-area-inset-bottom) + 10px)' }}>
          {replySent && (
            <div style={{ textAlign:'center',marginBottom:10 }}>
              <span style={{ display:'inline-flex',alignItems:'center',gap:6,fontSize:12.5,fontWeight:600,color:'#fff',background:'rgba(16,185,129,0.92)',borderRadius:100,padding:'6px 14px' }}>
                <Check size={13} /> پیام ارسال شد
              </span>
            </div>
          )}
          {canReply && showEmojis && (
            <div className="story-stk">
              {STICKERS.map((e: string) => (<button key={e} onClick={() => onReaction(e)}>{e}</button>))}
            </div>
          )}
          {canReply ? (
            <div style={{ display:'flex',gap:'6px',alignItems:'center' }}>
              <input className="story-msg-input" value={comment} onChange={e => onComment(e.target.value)} onFocus={onReplyFocus} onBlur={onReplyBlur} onKeyDown={e => e.key==='Enter' && onSendComment()} placeholder="پاسخ به استوری..." />
              <button className={`story-ic${liked ? ' on' : ''}`} onClick={onLike} aria-label="لایک">
                <Heart size={25} fill={liked?'#ef4444':'none'} />
              </button>
              <button className="story-ic" onClick={onToggleEmojis} aria-label="استیکر" style={{ color: showEmojis ? 'var(--brand)' : '#fff' }}>
                <Smile size={25} />
              </button>
              <button className="story-ic" onClick={onSendComment} aria-label="ارسال" style={{ opacity: comment.trim() ? 1 : 0.5 }}>
                <Send size={23} />
              </button>
            </div>
          ) : (
            /* مهمان فقط می‌بیند */
            <a href="/login" style={{ display:'flex',alignItems:'center',justifyContent:'center',gap:8,textDecoration:'none',padding:'13px',borderRadius:100,background:'transparent',border:'1.5px solid rgba(255,255,255,0.5)',color:'#fff',fontSize:13.5,fontWeight:600,fontFamily:'inherit' }}>
              برای پاسخ به استوری وارد شوید
            </a>
          )}
        </div>
      </div>
      )}
    </>,
    document.body
  );
}

/* ── Stories strip ── */
export default function Stories() {
  const { user } = useAuthStore();
  /* پرچم تعاملات. دیدن استوری هرگز به این وابسته نیست — فقط
     لایک/ری‌اکشن/پاسخ. */
  const interactionsOn = useSocialInteractions();
  const [apiGroups, setApiGroups]     = useState<StoryGroup[]>([]);
  const [localGroups, setLocalGroups] = useState<StoryGroup[]>([]);
  const [serverGroups, setServerGroups] = useState<StoryGroup[]>([]);
  const [seenGroups, setSeenGroups] = useState<Set<string>>(new Set());
  const [seenIds, setSeenIds] = useState<Set<string>>(new Set());   // storyId‌های دیده‌شده (سروری، per-viewer)
  const [activeGroup, setActiveGroup] = useState<number | null>(null);
  const [activeStory, setActiveStory] = useState(0);
  const [liked, setLiked] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [comment, setComment] = useState('');
  const [sentReaction, setSentReaction] = useState('');
  const [mounted, setMounted] = useState(false);
  const [posting, setPosting] = useState(false);
  const [storyImg, setStoryImg] = useState('');
  const [storyCaption, setStoryCaption] = useState('');

  // استوری سمت‌سرور (بین دستگاه‌ها) اولویت دارد؛ اگر سرور خالی/آفلاین بود، لوکال فالبک
  const userStoryGroups = serverGroups.length > 0 ? serverGroups : localGroups;
  const rawGroups: StoryGroup[] = [...userStoryGroups, ...apiGroups];
  const roleInfo = pickStoryRole(user ? [user.primaryRole, ...(user.secondaryRoles ?? [])] : []);
  const myRoles = user ? [user.primaryRole, ...(user.secondaryRoles ?? [])] : [];
  const ownerKey = user ? (user.phone || user.id || (user.firstName ?? 'user')) : '';
  const localLimit = storyLimitFor(myRoles);   // ۰ = کاربر عادی، مجاز نیست

  /* عکس آواتار یک گروه.

     `logoUrl` عکسی است که *لحظه‌ی انتشار استوری* ذخیره شده. اگر کاربر
     بعدا عکس پروفایلش را عوض کند، آن اسنپ‌شات قدیمی می‌ماند — و اگر
     موقع انتشار عکسی نداشته، تا ابد خالی می‌ماند. برای استوری *خود
     کاربر* عکس زنده‌ی نشست را ترجیح می‌دهیم؛ برای بقیه همان اسنپ‌شات
     تنها چیزی است که در دست داریم (کلید مالک در پاسخ عمومی هش شده و
     قابل تطبیق نیست). */
  const isMine = (g: StoryGroup) =>
    !!user && (g.ownerKey === user.id || g.ownerKey === ownerKey || g.userId === `local-${ownerKey}`);
  const avatarOf = (g: StoryGroup): string | undefined =>
    (isMine(g) ? (user?.avatar || g.avatarSrc || g.logoUrl) : (g.avatarSrc || g.logoUrl)) || undefined;

  /* سهمیه‌ی واقعی از سرور.
     تا امروز این کادر عدد localStorage را نشان می‌داد؛ یعنی روی هر
     دستگاه تازه از صفر شروع می‌شد و با پاک‌کردن حافظه‌ی مرورگر ریست
     می‌شد — کاربر «۰ از ۲» می‌دید در حالی که سرور چیز دیگری می‌دانست.
     منبع حقیقت همان چیزی است که موقع انتشار سنجیده می‌شود. */
  const [quota, setQuota] = useState<{ used: number; limit: number; allowed: boolean; enabled: boolean; eligible?: boolean } | null>(null);
  const dailyLimit = quota ? quota.limit : localLimit;
  const usedToday = quota ? quota.used : countTodayStories(ownerKey);
  /* سقفِ تعداد فقط از سرور (کلیدِ stories_quota_enabled در پنلِ ادمین) — خواستِ
     مالک، ۱۱ آبانِ ۱۴۰۵: «محدودیت استوری گذاشتن برداشته بشه».
     ⚠️ ولی «حقِ» استوری سر جایش است: کاربرِ عادی دکمه‌ی افزودن را نمی‌بیند. همان
     روز با سقف، این شرط هم برداشته شده بود و کاربرِ عادی استوری می‌گذاشت.
     تا پاسخِ سرور برسد، از نقش‌های نشست حدس زده می‌شود؛ تصمیمِ نهایی با سرور. */
  const quotaOn = !!quota?.enabled;
  const canPost = quota ? quota.eligible !== false : canPostStory(myRoles);
  /* یک‌بار که نوار نشان داده شد، دیگر پنهان نمی‌شود — جزئیاتش کنار
     خود شرط پایین فایل. */
  const shownOnceRef = useRef(false);
  const [postErr, setPostErr] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [replyFocus, setReplyFocus] = useState(false);
  const [replySent, setReplySent] = useState(false);
  /* سهمیه را هر بار که کادر انتشار باز می‌شود تازه می‌گیریم — و بعد از
     هر انتشار موفق هم، تا شمارنده بلافاصله درست شود. */
  const refreshQuota = async () => {
    if (!user) return;
    try {
      const r = await fetch('/api/stories/quota', { cache: 'no-store', credentials: 'include' });
      if (!r.ok) return;
      const j = await r.json() as { quota?: { used: number; limit: number; allowed: boolean; enabled: boolean; eligible?: boolean } };
      if (j?.quota) setQuota(j.quota);
    } catch { /* آفلاین ⇒ همان عدد محلی نشان داده می‌شود */ }
  };
  useEffect(() => { if (posting) void refreshQuota(); }, [posting]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* با عوضِ حساب، پاسخِ حسابِ قبلی نماند. و فقط برای کاربرِ بی‌نقش یک‌بار از
     سرور بپرس — تنها حالتی که حدسِ محلی غلط است (بسته خریده). بقیه همان
     حدس را دارند و پرسشِ سنگینِ سهمیه در هر بازدیدِ صفحه‌ی اول لازم نیست. */
  useEffect(() => {
    setQuota(null);
    if (user && !canPostStory(myRoles)) void refreshQuota();
  }, [user?.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  const reloadLocal = () => {
    setLocalGroups(buildLocalGroups(getStoredStories()));
  };
  /* ⚠️ شکستِ شبکه (null) فهرستِ قبلی را نگه می‌دارد. پیش‌تر هر خطای لحظه‌ای
     فهرست را [] می‌کرد و استوری‌ها تا تازه‌سازیِ بعد غیب می‌شدند و دوباره
     می‌آمدند (گزارشِ مالک، آذرِ ۱۴۰۵). پاسخِ بی‌تغییر هم state را عوض نمی‌کند. */
  const reloadServer = async () => {
    const s = await fetchStoriesOrNull();
    if (s) { const next = buildServerGroups(s); setServerGroups(prev => sameGroups(prev, next) ? prev : next); }
  };
  const reloadFeed = async () => {
    const f = await fetchStoryFeed();
    if (f) { const next = feedToGroups(f); setApiGroups(prev => sameGroups(prev, next) ? prev : next); }
  };

  /* ── تازه‌ماندنِ نوار ──
     HTMLِ صفحه‌ی اصلی ISR است و مرورگر/اپِ نصب‌شده هم می‌تواند نسخه‌ی قبلی‌اش
     را نشان دهد؛ فیدِ جاسازی‌شده فقط برای نمایشِ اولِ بی‌درنگ است. پس:
       ۱) نمایشِ اول از HTML
       ۲) بلافاصله پس از آن، هر دو فهرست تازه از سرور
       ۳) هر ۲۰ ثانیه، فقط وقتی صفحه دیده می‌شود
       ۴) برگشت به تب/اپ (visibilitychange، focus، pageshow) ⟵ همان لحظه
     استوری‌های باشگاه و فروشگاه پیش‌تر هرگز تازه نمی‌شدند — فقط با بستن و
     بازکردنِ اپ می‌آمدند. */
  useEffect(() => {
    setMounted(true); reloadLocal();
    const social = readEmbeddedSocial<SStory>();
    if (social) setServerGroups(buildServerGroups(social));
    const feed = readEmbeddedFeed();
    if (feed) setApiGroups(feedToGroups(feed));

    /* با داده‌ی جاسازی، focusِ هنگامِ بارگذاری نباید پیش از تایمرِ زیر درخواست بزند */
    let last = social && feed ? Date.now() : 0;
    const refresh = (force = false) => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (!force && now - last < 3000) return;
      last = now;
      void reloadServer();
      void reloadFeed();
    };
    /* نبودِ داده‌ی جاسازی (ناوبریِ نرم، خطای سرور) ⟵ همین حالا؛ وگرنه کمی پس از
       hydration تا با بارگذاریِ صفحه روی شبکه‌ی کند رقابت نکند */
    const first = window.setTimeout(() => refresh(true), social && feed ? 1500 : 0);
    const iv = window.setInterval(() => refresh(), 20000);
    const onVisible = () => refresh();
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) refresh(true); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.clearTimeout(first); window.clearInterval(iv);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('pageshow', onShow);
    };
  }, []);

  /* نوارِ تعاملی نقاشی شد ⟵ نسخه‌ی سروری (components/stories/StoryStripShell) کنار برود.
     useEffect پس از همان رندری اجرا می‌شود که گروه‌های جاسازی‌شده را دارد، پس بینِ
     دو نسخه لحظه‌ی خالی نیست */
  useEffect(() => { if (mounted) document.documentElement.dataset.storiesLive = '1'; }, [mounted]);

  /* بارِ بعد نسخه‌ی سروری بداند دکمه‌ی «جدید» را جا بگذارد (اسکریپتِ layout ⟵
     html[data-story-poster]) — وگرنه هنگامِ جایگزینی همه‌ی حباب‌ها یک خانه می‌پرند */
  const posterNow = mounted && !!user && canPost;
  useEffect(() => {
    if (!mounted) return;
    try {
      if (posterNow) localStorage.setItem('bh-story-poster', '1');
      else localStorage.removeItem('bh-story-poster');
    } catch { /* حالتِ خصوصی/حافظه‌ی پر — فقط جاخالیِ نسخه‌ی سروری از دست می‌رود */ }
  }, [mounted, posterNow]);

  /* ── «دیده‌شدن» در سه لایه ──

     سرور منبع اصلی است (بین دستگاه‌ها مشترک)، ولی تنها لایه نیست.
     نسخه‌ی محلی هم نگه داشته می‌شود، چون فراخوان سرور می‌تواند شکست
     بخورد: نشست چند لحظه پیش از تازه‌شدن توکن منقضی شده باشد، شبکه
     قطع باشد، یا کاربر پیش از رسیدن پاسخ صفحه را ببندد. در همه‌ی
     این حالت‌ها بدون لایه‌ی محلی، رینگ استوری دیده‌شده دوباره
     رنگی برمی‌گشت — همان چیزی که دیده شد.

     دو لایه با هم *ادغام* می‌شوند، نه اینکه یکی دیگری را پاک کند. */
  const SEEN_KEY = 'bh_seen_stories';
  const readLocalSeen = (): string[] => {
    try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); return Array.isArray(v) ? v : [] }
    catch { return [] }
  };
  const writeLocalSeen = (ids: string[]) => {
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-3000))) } catch { /* سهمیه پر */ }
  };

  /* نسخه‌ی محلی بلافاصله خوانده می‌شود — پیش از هر رفت‌وبرگشت شبکه،
     پس رینگ حتی یک لحظه هم اشتباه نشان داده نمی‌شود. */
  useEffect(() => {
    const local = readLocalSeen();
    if (local.length) setSeenIds(prev => new Set([...prev, ...local]));
  }, []);

  useEffect(() => {
    if (!ownerKey) return;
    fetchSeen(ownerKey).then(ids => {
      if (!Array.isArray(ids) || !ids.length) return;
      setSeenIds(prev => {
        const n = new Set([...prev, ...ids]);
        writeLocalSeen([...n]);
        return n;
      });
    });
  }, [ownerKey]);

  /* یک گروه را دیده‌شده علامت بزن: حافظه، localStorage، سرور */
  const markGroupSeen = (g?: StoryGroup) => {
    if (!g) return;
    const ids = g.stories.map(s => s.id).filter(Boolean);
    if (!ids.length) return;
    setSeenIds(prev => {
      const n = new Set(prev); ids.forEach(i => n.add(i));
      writeLocalSeen([...n]);
      return n;
    });
    if (ownerKey) markSeen(ownerKey, ids);
  };

  /* عکس فشرده و dataURL می‌شود؛ ویدیو همان فایل می‌ماند (فشرده‌سازیِ ویدیو در مرورگر نداریم).
     سقفِ ویدیو همان MAX_VIDEOِ lib/upload/policy است (۲۵۰ مگابایت). */
  const [storyVideo, setStoryVideo] = useState<File | null>(null);
  const onStoryFile = async (file?: File) => {
    if (!file) return;
    setPostErr('');
    if (file.type.startsWith('video/')) {
      if (file.size > 250 * 1024 * 1024) { setPostErr('حجم ویدیو بیشتر از ۲۵۰ مگابایت است'); return; }
      if (storyImg.startsWith('blob:')) URL.revokeObjectURL(storyImg);
      setStoryVideo(file); setStoryImg(URL.createObjectURL(file));
      return;
    }
    setStoryVideo(null); setStoryImg(await compressStory(file));
  };
  const clearStoryMedia = () => {
    if (storyImg.startsWith('blob:')) URL.revokeObjectURL(storyImg);
    setStoryImg(''); setStoryVideo(null);
  };

  /* dataURL → File برای آپلود در Supabase */
  const dataUrlToFile = (dataUrl: string, name: string): File | null => {
    try {
      const [head, b64] = dataUrl.split(',');
      const mime = /data:(.*?);/.exec(head || '')?.[1] || 'image/jpeg';
      const bin = atob(b64 || ''); const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new File([arr], name, { type: mime });
    } catch { return null; }
  };

  /* ── نام نمایشی حساب رسمی ──
     نام واقعی مالک در پنل و مدارک لازم است، ولی چیزی که بازدیدکننده
     روی استوری می‌بیند باید نام برند باشد، نه نام شخص. این تنها جای
     تفاوت است؛ همه‌جای دیگر همان نام واقعی می‌ماند. */
  const meName = () => publicDisplayName(user);

  /* هویت استوری خود کاربر از نشست زنده می‌آید، نه از رکورد ذخیره‌شده.

     هر استوری نام و نقش را *لحظه‌ی انتشار* در خودش کپی می‌کند. تا وقتی
     چیزی عوض نشود این بی‌ضرر است، ولی به‌محض تغییر نام یا نقش، همه‌ی
     استوری‌های موجود روی مقدار قدیمی می‌مانند تا منقضی شوند.

     سرور همین کار را برای همه انجام می‌دهد؛ این‌جا فقط مسیر فالبک
     محلی پوشش داده می‌شود، که اصلا از سرور رد نمی‌شود. */
  const groups: StoryGroup[] = rawGroups.map(g => (isMine(g) ? {
    ...g,
    userName: meName(),
    userRole: roleInfo.key,
    roleLabel: roleInfo.label,
    roleColor: roleInfo.color,
  } : g));

  const publishStory = async () => {
    if (!user || !storyImg || publishing) return;
    if (!canPost) { setPostErr('حساب شما امکان انتشار استوری ندارد'); return; }
    setPublishing(true); setPostErr('');
    try {
      const id = `st-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;
      const isVideo = !!storyVideo;
      const ext = isVideo ? ((/\.(mp4|webm|mov)$/i.exec(storyVideo!.name)?.[1] ?? (storyVideo!.type.includes('webm') ? 'webm' : storyVideo!.type.includes('quicktime') ? 'mov' : 'mp4')).toLowerCase()) : 'jpg';
      const file = isVideo ? storyVideo : dataUrlToFile(storyImg, `${id}.jpg`);
      const mediaUrl = file ? (await uploadFile('club-media', file, isVideo ? `social/stories/vid/${id}.${ext}` : `social/stories/img/${id}.jpg`)) || '' : '';
      if (!mediaUrl) { setPostErr(isVideo ? 'بارگذاری ویدیو انجام نشد، اتصال را بررسی کنید و دوباره بزنید' : 'بارگذاری عکس انجام نشد، اتصال را بررسی کنید و دوباره بزنید'); return; }
      const res = await postStory({
        ownerKey, userName: meName(),
        roleKey: roleInfo.key, roleLabel: roleInfo.label, roleColor: roleInfo.color,
        avatar: (user.firstName ?? 'ک').charAt(0) || 'ک',
        logoUrl: user.avatar || undefined, mediaUrl, caption: storyCaption.trim(),
        mediaType: isVideo ? 'video' : 'image',
      });
      /* هر خطا ⟵ پیام و پنجره باز می‌ماند. پیش‌تر ۵xx و خطای شبکه استوری را فقط
         در localStorageِ همین گوشی می‌گذاشت: کاربر «منتشر شد» می‌دید و هیچ‌کسِ
         دیگر آن را نمی‌دید (گزارشِ مالک، آذرِ ۱۴۰۵) */
      if (!res.ok) { setPostErr(res.status > 0 && res.message ? res.message : 'انتشار استوری انجام نشد، اتصال را بررسی کنید و دوباره بزنید'); return; }
      await reloadServer();
      void refreshQuota();
      setPosting(false); clearStoryMedia(); setStoryCaption('');
    } catch {
      setPostErr('انتشار استوری انجام نشد، اتصال را بررسی کنید و دوباره بزنید');
    } finally { setPublishing(false); }
  };

  /* ── استوری‌های باشگاه‌ها و فروشگاه‌ها ──
     پیش‌تر این‌جا یک آبشارِ سه‌لایه بود: کلِ /api/clubs و /api/sellers، بعد
     یک درخواستِ جدا برای هر فروشگاه و هر باشگاهِ دارای استوری — همه بعد از
     hydration. روی اینترنتِ موبایل استوری‌ها چند ثانیه دیرتر از صفحه می‌رسیدند.

     حالا سرور همه را یک‌جا جمع می‌کند (lib/story-feed):
       ۱) صفحه‌ی اصلی فید را در HTML جاسازی کرده ⟵ بی هیچ درخواستی
       ۲) نبودِ آن (مثلاً ناوبریِ نرم) ⟵ یک درخواست به /api/stories/feed

     نگاشتِ گروه‌ها همان قبلی است (نقش، رنگ، برچسب، گیرنده‌ی دایرکت). */
  /* استوری‌های باشگاه‌ها و فروشگاه‌ها: نمایشِ اول و تازه‌سازی در همان اثرِ بالا */

  const closeStory = () => { setActiveGroup(null); setShowEmojis(false); setComment(''); };

  const nextStory = () => {
    if (activeGroup === null) return;
    const group = groups[activeGroup];
    if (!group) return;
    if (activeStory < group.stories.length - 1) {
      setActiveStory(p => p + 1);
    } else if (activeGroup < groups.length - 1) {
      const next = activeGroup + 1;
      setActiveGroup(next);
      setActiveStory(0);
      setLiked(false);
      setSentReaction('');
      setSeenGroups(prev => new Set([...prev, groups[next]?.userId ?? '']));
      markGroupSeen(groups[next]);
    } else {
      closeStory();
    }
  };

  const prevStory = () => {
    if (activeGroup === null) return;
    if (activeStory > 0) { setActiveStory(p => p - 1); }
    else if (activeGroup > 0) { setActiveGroup(p => p! - 1); setActiveStory(0); }
  };

  const openStory = (index: number) => {
    setActiveGroup(index); setActiveStory(0);
    setLiked(false); setSentReaction(''); setShowEmojis(false);
    setSeenGroups(prev => new Set([...prev, groups[index]?.userId ?? '']));
    markGroupSeen(groups[index]);
  };

  /* لینکِ بیرونیِ کپشن باز شد — استوری می‌ایستد تا بیننده به این زبانه برگردد؛
     وگرنه در بازگشت استوریِ بعدی (یا بسته‌شدنِ نوار) را می‌دید. */
  const [linkHold, setLinkHold] = useState(false);
  useEffect(() => { setLinkHold(false); }, [activeGroup, activeStory]);
  /* اگر صفحه واقعاً پنهان نشد (زبانه‌ی پس‌زمینه، پنجره‌ی جدا، پاپ‌آپِ مسدود)، بعد
     از ۱٫۵ ثانیه رها می‌شود — وگرنه نوارِ پیشرفت تا لمسِ بعدی یخ می‌زد. */
  useEffect(() => {
    if (!linkHold) return;
    let left = false;
    const t = setTimeout(() => { if (!left) setLinkHold(false); }, 1500);
    const onVis = () => {
      if (document.visibilityState === 'hidden') left = true;
      else if (left) setLinkHold(false);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', onVis); };
  }, [linkHold]);

  /* استوری هنگام نوشتن ریپلای، تمرکز روی فیلد یا بازبودن استیکرها متوقف می‌شود */
  const storyPaused = showEmojis || replyFocus || linkHold || comment.trim().length > 0;
  /* مدتِ استوریِ ویدیویی از خودِ ویدیو (۳ تا ۶۰ ثانیه)؛ تا رسیدنِ متادیتا همان ۱۵ ثانیه */
  const [videoMs, setVideoMs] = useState<number | null>(null);
  useEffect(() => { setVideoMs(null); }, [activeGroup, activeStory]);
  const onVideoDuration = (sec: number) =>
    setVideoMs(Number.isFinite(sec) && sec > 0 ? Math.min(60000, Math.max(3000, Math.round(sec * 1000))) : null);
  const storyMs = videoMs ?? STORY_DURATION;
  useEffect(() => {
    if (activeGroup === null || storyPaused) return;
    const timer = setTimeout(() => { nextStory(); }, storyMs);
    return () => clearTimeout(timer);
  }, [activeGroup, activeStory, storyPaused, storyMs]);

  /* ریپلای/استیکر → دایرکت صاحب استوری (سمت‌سرور؛ آفلاین ⇒ فالبک لوکال) */
  const sendReply = async (text: string, kind: 'text' | 'reaction') => {
    /* لایه‌ی دوم، نه فقط مخفی‌کردن دکمه. مهم است چون پایین‌تر یک فالبک
       محلی هست: اگر سرور «نه» بگوید، پاسخ در localStorage می‌نشیند و به
       کاربر «ارسال شد» نشان داده می‌شود. با پرچم خاموش، ۴۰۳ی سرور دقیقا
       همان مسیر را فعال می‌کرد. */
    if (!interactionsOn) return;
    if (activeGroup === null || !text.trim() || !user) return;   // مهمان نمی‌تواند پاسخ بدهد
    const g = groups[activeGroup];
    const st = g?.stories[activeStory];
    if (!g || !st) return;
    const owner = g.ownerKey || g.userId.replace(/^(local|srv|store|api-club|api-seller|sample)-/, '');
    const dmKind = kind === 'reaction' ? 'reaction' : 'reply';
    const res = await sendDM({
      from: { key: ownerKey, name: meName(), role: roleInfo.label },
      to:   { key: owner,    name: g.userName, role: g.roleLabel },
      text: text.trim(), kind: dmKind, storyRef: st.id,
    });
    if (!(res as { ok?: boolean }).ok) {
      /* آفلاین ⇒ اینباکس لوکال */
      addStoryReply({ ownerKey: owner, storyId: st.id, fromName: meName(), fromRole: roleInfo.label, kind: kind === 'reaction' ? 'reaction' : 'text', text: text.trim(), caption: st.caption || undefined });
    }
    setReplySent(true);
    setTimeout(() => setReplySent(false), 2000);
  };

  const handleReaction = (emoji: string) => {
    setSentReaction(emoji); setShowEmojis(false);
    sendReply(emoji, 'reaction');
    setTimeout(() => setSentReaction(''), 2500);
  };

  const handleSendComment = () => {
    if (!comment.trim()) return;
    sendReply(comment, 'text');
    setComment('');
  };

  /* نه استوری‌ای هست و نه کاربر اجازه‌ی ساختن دارد ⇒ نوار خالی نشان
     نده. پیش‌تر این حالت پیش نمی‌آمد چون همیشه استوری‌های نمونه بودند.

     ── چرا «یک‌بار که آمد، می‌ماند» ──
     هر سه ورودی این شرط جدا و ناهم‌زمان می‌رسند: `groups` از فتچ،
     `user` از استور (که `SessionBridge` بعدا با جواب سرور
     به‌روزش می‌کند)، و `canPost` از سهمیه‌ای که تا لحظه‌ی انتشار
     اصلا خوانده نمی‌شود. یعنی این شرط در ثانیه‌ی اول بارگذاری چند
     بار جواب عوض می‌کرد و نوار می‌آمد، می‌رفت، و برمی‌گشت — و چون
     نوار `fixed` است و بالای هیرو می‌نشیند، هر بار المان‌های وسط
     هیرو هم می‌پریدند.

     حالا فقط تا **اولین** رندر واقعی می‌تواند پنهان بماند؛ از آن به
     بعد سر جایش می‌ماند حتی اگر یکی از ورودی‌ها لحظه‌ای عوض شود. */
  const shouldShow = groups.length > 0 || !!(user && canPost);
  if (shouldShow) shownOnceRef.current = true;
  if (!shouldShow && !shownOnceRef.current) return null;

  return (
    <>
      {/* CSS نوار در components/stories/story-strip.css — مشترک با نسخه‌ی سروری */}

      <div className="st-strip">
        {/* Add story button — فقط نقش‌های واجد استوری (کاربر عادی نمی‌بیند) */}
        {user && canPost && (
          <button type="button" className="st-item" onClick={() => { setPostErr(''); setPosting(true); }} aria-label="استوری جدید">
            {/* همان شکلِ دکمه‌ی جاخالیِ StoryStripShell (کلاس‌ها در story-strip.css) */}
            <div className="st-ring st-new-ring">
              <div className="st-inner st-new-inner">
                <Plus size={18} color="var(--brand)" />
              </div>
            </div>
            <span className="st-name st-new-name">جدید</span>
          </button>
        )}

        {groups.map((g, i) => {
          const isSeen = seenGroups.has(g.userId) || g.allSeen || (g.stories.length > 0 && g.stories.every(s => seenIds.has(s.id)));
          const firstStory = g.stories[0];
          /* حساب رسمی حلقه‌ی سبز می‌گیرد، بقیه همان گرادیان رنگی.
             تفکیک باید در *خود حلقه* باشد؛ رنگ نقش تا امروز فقط به
             پس‌زمینه‌ی محو زیر عکس می‌رفت که عملا دیده نمی‌شد. */
          const official = g.userRole === 'admin';
          return (
            <StoryBubble key={g.userId} name={g.userName} avatar={avatarOf(g)} roleColor={g.roleColor}
              official={official} seen={isSeen} onClick={() => openStory(i)} />
          );
        })}
      </div>

      {mounted && activeGroup !== null && (
        <StoryViewer
          groups={groups.map(g => ({ ...g, avatarSrc: avatarOf(g) }))} activeGroup={activeGroup} activeStory={activeStory}
          liked={liked} showEmojis={showEmojis} comment={comment} sentReaction={sentReaction}
          paused={storyPaused} replySent={replySent} canReply={!!user} interactionsOn={interactionsOn}
          onClose={() => { closeStory(); setReplyFocus(false); }} onNext={nextStory} onPrev={prevStory}
          onLike={() => { setLiked(p => !p); if (!liked) handleReaction('❤️'); }}
          onReaction={handleReaction} onToggleEmojis={() => setShowEmojis(p => !p)}
          onComment={setComment} onSendComment={handleSendComment}
          onReplyFocus={() => setReplyFocus(true)} onReplyBlur={() => setReplyFocus(false)}
          onLinkHold={() => setLinkHold(true)}
          durationMs={storyMs} onVideoDuration={onVideoDuration}
        />
      )}

      {/* Story composer — any logged-in role can post; appears in the strip instantly.
         با portal به body رندر می‌شود: کانتینر نوار استوری opacity وابسته به اسکرول دارد
         و stacking-context می‌سازد؛ بدون portal، با بازشدن کیبورد مودال محو و پشت هرو می‌افتاد. */}
      {mounted && posting && createPortal(
        <div onClick={() => setPosting(false)} style={{ position:'fixed', inset:0, zIndex:99999, background:'rgba(0,0,0,0.6)', backdropFilter:'blur(10px)', display:'flex', alignItems:'center', justifyContent:'center', padding:16, direction:'rtl' }}>
          <div onClick={e => e.stopPropagation()} style={{ background:'#fff', borderRadius:20, width:'min(420px,94vw)', padding:22, boxShadow:'0 30px 80px rgba(0,0,0,0.4)', fontFamily:"'Vazirmatn',Tahoma,sans-serif" }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:14 }}>
              <h3 style={{ fontSize:16, fontWeight: 600, color:'#111110', margin:0 }}>افزودن استوری</h3>
              <button onClick={() => setPosting(false)} aria-label="بستن" style={{ background:'none', border:'none', cursor:'pointer', color:'#888', display:'flex' }}><X size={18} /></button>
            </div>
            <div style={{ fontSize:12.5, color:'#777', marginBottom:12 }}>به‌عنوان <span style={{ color:roleInfo.color, fontWeight: 600 }}>{roleInfo.label}</span> منتشر می‌شود و ۲۴ ساعت در نوار استوری صفحه‌ی اول نمایش داده می‌شود</div>
            {/* شمارنده‌ی سقف روزانه — فقط وقتی سهمیه در پنلِ ادمین روشن است */}
            {quotaOn && dailyLimit > 0 && <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:14, padding:'8px 12px', borderRadius:10, background:'var(--brand-tint)', border:'1px solid var(--border)' }}>
              <span style={{ fontSize:11.5, fontWeight:600, color:'var(--brand)' }}>سقف امروز:</span>
              <span style={{ fontSize:12, fontWeight: 600, color:'#1C1B17' }}>{usedToday.toLocaleString('fa-IR')} از {dailyLimit.toLocaleString('fa-IR')}</span>
              <span style={{ marginInlineStart:'auto', display:'flex', gap:4 }}>
                {Array.from({ length: dailyLimit }).map((_, i) => (
                  <span key={i} style={{ width:8, height:8, borderRadius:'50%', background: i < usedToday ? 'var(--brand)' : 'var(--brand-tint)' }} />
                ))}
              </span>
            </div>}
            {postErr && (
              <div style={{ fontSize:12, fontWeight:600, color:'#B23B2E', background:'rgba(178,59,46,0.07)', border:'1px solid rgba(178,59,46,0.25)', borderRadius:10, padding:'9px 12px', marginBottom:14 }}>{postErr}</div>
            )}
            {storyImg ? (
              <div style={{ position:'relative', borderRadius:14, overflow:'hidden', marginBottom:14, maxHeight:340, background:'#000', display:'flex', justifyContent:'center' }}>
                {storyVideo
                  ? <video src={storyImg} controls playsInline style={{ maxWidth:'100%', maxHeight:340, objectFit:'contain' }} />
                  : <img loading="lazy" decoding="async" src={storyImg} alt="" style={{ maxWidth:'100%', maxHeight:340, objectFit:'contain' }} />}
                <button onClick={clearStoryMedia} aria-label="حذف" style={{ position:'absolute', top:8, insetInlineStart:8, width:30, height:30, borderRadius:'50%', background:'rgba(0,0,0,0.6)', border:'none', color:'#fff', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><X size={15} /></button>
              </div>
            ) : (
              <label style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:8, border:'1.5px dashed var(--brand-line)', borderRadius:14, padding:'34px 16px', cursor:'pointer', color:'var(--brand)', fontWeight:600, marginBottom:14 }}>
                <Plus size={26} style={{ color:'var(--brand)' }} />
                انتخاب عکس یا ویدیوی استوری
                <input type="file" accept="image/*,video/mp4,video/quicktime,video/webm" hidden onChange={e => onStoryFile(e.target.files?.[0])} />
              </label>
            )}
            <input value={storyCaption} onChange={e => setStoryCaption(e.target.value)} placeholder="کپشن (اختیاری) — لینک هم بگذارید، مثلا instagram.com/…" aria-label="کپشن استوری" maxLength={300} style={{ width:'100%', padding:'10px 13px', border:'1px solid rgba(17,17,16,0.14)', borderRadius:10, fontSize:14, fontFamily:'inherit', outline:'none', marginBottom:16, direction:'rtl' }} />
            <button onClick={publishStory} disabled={!storyImg || publishing} style={{ width:'100%', padding:'12px', borderRadius:10, border:'1px solid var(--border)', background: (storyImg && !publishing) ? 'var(--brand-tint)' : 'rgba(17,17,16,0.05)', color: (storyImg && !publishing) ? 'var(--brand)' : '#aaa', fontWeight: 600, fontSize:14, cursor: (storyImg && !publishing) ? 'pointer' : 'not-allowed', fontFamily:'inherit' }}>{publishing ? 'در حال انتشار…' : 'انتشار استوری'}</button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
