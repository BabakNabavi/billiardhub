/* ── امکاناتِ باشگاه روی کارت ──
   یک منبع برای کارتِ صفحه‌ی باشگاه‌ها و کارتِ باشگاهِ صفحه‌ی اصلی (آذرِ ۱۴۰۵).
   امکانِ موجود طلایی، نبود خاکستریِ کم‌رنگ. `title` و `aria-label` نامِ امکان را
   می‌گویند تا آیکونِ تنها برای صفحه‌خوان گنگ نماند. */
import { Coffee, Car, Wifi, Trophy, Gamepad2 } from 'lucide-react'

export const CLUB_AMENITIES = [
  { key: 'hasCafe',              label: 'کافه',       Icon: Coffee },
  { key: 'hasParking',           label: 'پارکینگ',    Icon: Car },
  { key: 'hasWifi',              label: 'WiFi',       Icon: Wifi },
  { key: 'hasProfessionalCoach', label: 'مربی',       Icon: Trophy },
  { key: 'playstations',         label: 'پلی استیشن', Icon: Gamepad2 },
] as const

export type ClubAmenityKey = typeof CLUB_AMENITIES[number]['key']

/** ستون‌ها بولی یا عدد (playstations) اند؛ هر مقدارِ مثبت یعنی «دارد» */
export function hasAmenity(values: object, key: ClubAmenityKey): boolean {
  return Number((values as Record<string, unknown>)[key]) > 0
}

/* موبایل ۲۴px (پنج خانه + فاصله ۱۳۶px — در کارتِ دوستونه‌ی ۳۷۵ جا می‌شود)، از ۶۴۰ به بالا ۲۸px */
export function ClubAmenities({ values }: { values: object }) {
  const box = 'h-6 w-6 rounded-md sm:h-7 sm:w-7 sm:rounded-lg'
  const icon = 12
  return (
    <ul className="m-0 flex list-none justify-center gap-1 p-0" aria-label="امکانات باشگاه">
      {CLUB_AMENITIES.map(({ key, label, Icon }) => {
        const on = hasAmenity(values, key)
        return (
          <li key={key} title={label}
            className={`flex items-center justify-center border ${box} ${on
              ? 'border-gold/30 bg-gold/10 text-gold-text'
              : 'border-black/5 bg-black/[.03] text-black/20'}`}>
            <Icon size={icon} aria-hidden />
            {/* متنِ پنهان به‌جای aria-label روی li — صفحه‌خوان‌ها آن را یکدست نمی‌خوانند */}
            <span className="sr-only">{on ? label : `${label}: ندارد`}</span>
          </li>
        )
      })}
    </ul>
  )
}
