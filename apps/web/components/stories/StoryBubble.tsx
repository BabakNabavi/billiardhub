import Avatar from '../ui/Avatar'
import './story-strip.css'

/* ─────────────────────────────────────────────────────────────
   یک حبابِ نوارِ استوری — مشترکِ نوارِ تعاملی (components/Stories) و
   نسخه‌ی سروری‌اش (StoryStripShell). بی هوک، تا سرور هم رندرش کند؛ دو
   نسخه دقیقاً یک شکل دارند و جابه‌جاییِ بینشان دیده نمی‌شود.
   ───────────────────────────────────────────────────────────── */

const RING_OFFICIAL = 'linear-gradient(45deg, #0E7A38, #34D058, #0E7A38)'
const RING_DEFAULT = 'linear-gradient(45deg, #feda75, #fa7e1e, #d62976, #962fbf, #4f5bd5)'

export interface StoryBubbleProps {
  name: string
  avatar?: string
  roleColor: string
  /** حسابِ رسمی ⟵ حلقه‌ی سبز */
  official: boolean
  seen: boolean
  onClick?: () => void
  /** نسخه‌ی سروری: فقط نمایش، بی کنش و بی فوکوس (نوارِ تعاملی جایش می‌آید) */
  inert?: boolean
}

export function StoryBubble({ name, avatar, roleColor, official, seen, onClick, inert }: StoryBubbleProps) {
  /* نسخه‌ی سروری دکمه نیست: کاری نمی‌کند و نباید با .st-itemِ نوارِ تعاملی اشتباه شود */
  const Root = inert ? 'div' : 'button'
  return (
    <Root type={inert ? undefined : 'button'} className={inert ? 'st-item-shell' : 'st-item'} onClick={onClick}>
      {/* حساب رسمی حلقه‌ی سبز می‌گیرد، بقیه همان گرادیان رنگی */}
      <div className="st-ring" style={{
        background: seen ? 'rgba(255,255,255,0.08)' : official ? RING_OFFICIAL : RING_DEFAULT,
        boxShadow: seen ? 'none' : official ? '0 0 14px rgba(52,208,88,0.50)' : '0 0 14px rgba(214,41,118,0.45)',
      }}>
        {/* عکس پروفایل؛ اگر نبود آدمک استاندارد — نه حرف اول نام */}
        <div className="st-inner" style={{ background: `linear-gradient(135deg,${roleColor}28,${roleColor}0E)` }}>
          <Avatar
            src={avatar}
            alt=""
            size={63}
            background="transparent"
            iconColor={seen ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.88)'}
          />
        </div>
      </div>
      <span className="st-name" style={{ color: seen ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.65)' }}>
        {name}
      </span>
    </Root>
  )
}
