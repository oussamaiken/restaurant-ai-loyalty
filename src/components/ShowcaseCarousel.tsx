'use client';

import { useRef, useState } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import type { Swiper as SwiperInstance } from 'swiper';
import { Autoplay, EffectFade, Navigation } from 'swiper/modules';
import { ArrowLeft2, ArrowRight2, ArrowRight3 } from 'iconsax-reactjs';
import { BrushBadge } from '@/components/BrushBadge';
import { useLanguage } from '@/lib/i18n';
import 'swiper/css';
import 'swiper/css/effect-fade';
import 'swiper/css/navigation';

interface EditorialShowcaseSlide {
  id: string;
  tabLabel: string;
  indexLabel: string;
  industryTag: string;
  metricRibbon: string;
  headline: string;
  subcopy: string;
  stickerText: string;
  imageUrl: string;
  imageAlt: string;
}

const SHOWCASE_SLIDES: EditorialShowcaseSlide[] = [
  {
    id: 'bistro',
    tabLabel: 'Restaurants & Bistros',
    indexLabel: '#01 · BISTRO & DINING',
    industryTag: 'Full-Service Restaurants',
    metricRibbon: '2.4x Google 5★ Reviews',
    headline: 'Swap static QR flyers for live reservations, digital menus & spin perks',
    subcopy:
      'Guests book tables 24/7 with zero commission fees, browse allergen-safe dishes with your AI menu server, and spin for a complimentary fresh drink or free dessert.',
    stickerText: 'VIP LOOP',
    imageUrl: '/images/showcase/restaurant.jpg',
    imageAlt: 'Warm restaurant dining room and signature dishes',
  },
  {
    id: 'cafe',
    tabLabel: 'Cafés & Bakeries',
    indexLabel: '#02 · CAFÉ & BAKERY',
    industryTag: 'Specialty Coffee & Bakeries',
    metricRibbon: '+42% Repeat Morning Guests',
    headline: 'Turn morning espresso stop-ins into daily café loyalty regulars',
    subcopy:
      'Counter and patio QR cards let guests check oat milk swaps and pastry allergens via AI, unlock a free specialty coffee spin reward, and get birthday invitations.',
    stickerText: 'CAFÉ CLUB',
    imageUrl: '/images/hero-cover.jpg',
    imageAlt: 'Warm artisan café table with fresh espresso and pastry',
  },
  {
    id: 'trattoria',
    tabLabel: 'Trattorias & Pizzerias',
    indexLabel: '#03 · FLOOR PLAN & WAITLIST',
    industryTag: 'Neighborhood Trattorias',
    metricRibbon: '41% Spin-to-Redeem Rate',
    headline: 'Seat walk-ins cleanly with drag-and-drop floor plans & auto-assign',
    subcopy:
      'Hosts seat walk-ins or assign upcoming reservations across Main Dining Room and Outdoor Terrace tables while full slots collect Notify Me alerts automatically.',
    stickerText: 'HOST STAND',
    imageUrl: '/images/hero-seafood-pasta.jpg',
    imageAlt: 'Authentic pasta dish served at a lively neighborhood trattoria',
  },
  {
    id: 'patio',
    tabLabel: 'Brunch & Terrace Spots',
    indexLabel: '#04 · TERRACE & BRUNCH',
    industryTag: 'Weekend Brunch & Patios',
    metricRibbon: '68% Birthday Pass Claim',
    headline: 'Pack weekend brunch tables with smart pacing & 2-hour email reminders',
    subcopy:
      'Set max guests per 30-minute interval, automate branded pre-visit email reminders, and turn happy weekend brunchers into 5-star Google Maps reviewers.',
    stickerText: 'ZERO NO-SHOW',
    imageUrl: '/images/showcase/restaurant.jpg',
    imageAlt: 'Sunlit outdoor brunch dining table ready for guests',
  },
];

const OUTLINE_ROW_1_EN = 'VISITLOOP • TABLE RESERVATIONS • SPIN & WIN • VIP PASS • ';
const OUTLINE_ROW_2_EN = 'RESTAURANTS • CAFÉS • BISTROS • TERRACES • BAKERIES • ';
const OUTLINE_ROW_1_HU = 'VISITLOOP • ASZTALFOGLALÁS • PÖRGESS ÉS NYERJ • VIP KÁRTYA • ';
const OUTLINE_ROW_2_HU = 'ÉTTERMEK • KÁVÉZÓK • BISZTRÓK • TERASZOK • PÉKSÉGEK • ';

export function ShowcaseCarousel() {
  const { lang, tr } = useLanguage();
  const swiperRef = useRef<SwiperInstance | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const outlineRow1 = lang === 'hu' ? OUTLINE_ROW_1_HU : OUTLINE_ROW_1_EN;
  const outlineRow2 = lang === 'hu' ? OUTLINE_ROW_2_HU : OUTLINE_ROW_2_EN;

  const slides: EditorialShowcaseSlide[] =
    lang === 'hu'
      ? [
          {
            id: 'bistro',
            tabLabel: 'Éttermek és Bisztrók',
            indexLabel: '#01 · BISZTRÓ ÉS ÉTTEREM',
            industryTag: 'Teljes körű éttermek',
            metricRibbon: '2.4× több 5★ Google értékelés',
            headline: 'Cseréld le a statikus QR szórólapot élő foglalásra, digitális étlapra és ajándékokra',
            subcopy:
              'A vendégek jutalék nélkül foglalnak asztalt 0–24 órában, az AI pincérrel ellenőrzik az allergéneket, és pörgethetnek egy ajándék italért vagy desszertért.',
            stickerText: 'VIP KÖR',
            imageUrl: '/images/showcase/restaurant.jpg',
            imageAlt: 'Hangulatos étterem és séfajánlatok',
          },
          {
            id: 'cafe',
            tabLabel: 'Kávézók és Pékségek',
            indexLabel: '#02 · KÁVÉZÓ ÉS PÉKSÉG',
            industryTag: 'Specialty kávézók és pékségek',
            metricRibbon: '+42% visszatérő reggeli vendég',
            headline: 'Változtasd a reggeli eszpresszó-betérőket mindennapos törzsvendégekké',
            subcopy:
              'A pultos és teraszos QR kártyákkal a vendégek azonnal megnézhetik a tejhelyettesítőket és allergéneket, ingyen specialty kávét pörgethetnek, és születésnapi meghívót kapnak.',
            stickerText: 'KÁVÉKLUB',
            imageUrl: '/images/hero-cover.jpg',
            imageAlt: 'Kézműves kávézó asztal friss eszpresszóval és süteménnyel',
          },
          {
            id: 'trattoria',
            tabLabel: 'Trattoriák és Pizzériák',
            indexLabel: '#03 · ASZTALTÉRKÉP ÉS VÁRÓLISTA',
            industryTag: 'Helyi trattoriák',
            metricRibbon: '41% beváltási arány',
            headline: 'Ültesd le a betérő vendégeket villámgyors húzható asztaltérképpel',
            subcopy:
              'A hosztok egy érintéssel ültethetik a betérőket vagy oszthatják be a foglalásokat a Fő éttermi tér és a Terasz között, míg a telt időpontok automatikusan várólistát gyűjtenek.',
            stickerText: 'HOSZT PULT',
            imageUrl: '/images/hero-seafood-pasta.jpg',
            imageAlt: 'Autentikus tésztaétel egy népszerű trattoriában',
          },
          {
            id: 'patio',
            tabLabel: 'Brunch és Teraszos Helyek',
            indexLabel: '#04 · TERASZ ÉS BRUNCH',
            industryTag: 'Hétvégi brunch és teraszok',
            metricRibbon: '68% szülinapi kupon beváltás',
            headline: 'Töltsd fel a hétvégi brunch asztalokat okos kapacitással és e-mail emlékeztetőkkel',
            subcopy:
              'Állíts be maximális létszámot 30 perces idősávonként, küldj automatikus emlékeztetőt érkezés előtt 2 órával, és fordítsd a boldog vendégeket 5 csillagos Google értékelésekre.',
            stickerText: 'NULLA MEGNEMJELENÉS',
            imageUrl: '/images/showcase/restaurant.jpg',
            imageAlt: 'Napfényes szabadtéri brunch asztal vendégekre várva',
          },
        ]
      : SHOWCASE_SLIDES;

  const handleSelectIndustry = (index: number) => {
    setActiveIndex(index);
    if (swiperRef.current) {
      swiperRef.current.slideToLoop(index);
    }
  };

  return (
    <div className="relative overflow-hidden bg-[#EA580C] py-16 sm:py-24 text-white">
      {/* Giant Moving White-Outlined Editorial Backdrop Text (z-0) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 z-0 flex flex-col justify-center gap-6 overflow-hidden"
      >
        <div className="animate-marquee-slow whitespace-nowrap">
          <span
            className="text-7xl md:text-9xl font-black uppercase tracking-wider text-transparent px-4"
            style={{ WebkitTextStroke: '1.5px rgba(255,255,255,0.32)' }}
          >
            {outlineRow1.repeat(4)}
          </span>
          <span
            className="text-7xl md:text-9xl font-black uppercase tracking-wider text-transparent px-4"
            style={{ WebkitTextStroke: '1.5px rgba(255,255,255,0.32)' }}
          >
            {outlineRow1.repeat(4)}
          </span>
        </div>

        <div className="animate-marquee-reverse-slow whitespace-nowrap">
          <span
            className="text-7xl md:text-9xl font-black uppercase tracking-wider text-transparent px-4"
            style={{ WebkitTextStroke: '1.5px rgba(255,255,255,0.32)' }}
          >
            {outlineRow2.repeat(4)}
          </span>
          <span
            className="text-7xl md:text-9xl font-black uppercase tracking-wider text-transparent px-4"
            style={{ WebkitTextStroke: '1.5px rgba(255,255,255,0.32)' }}
          >
            {outlineRow2.repeat(4)}
          </span>
        </div>
      </div>

      {/* Foreground Content Container (z-10) */}
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
        {/* Section Title */}
        <div className="text-center space-y-3">
          <BrushBadge
            variant="eyebrow"
            brushClassName="text-[#18181B]"
            className="px-8 py-2.5"
            contentClassName="text-[11px] font-black uppercase tracking-widest text-amber-300"
          >
            {tr('Restaurant & Café Playbooks', 'Éttermi és Kávézói Forgatókönyvek')}
          </BrushBadge>
          <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none text-white">
            {tr('Built Exclusively For', 'Kifejezetten Nekik Készült:')}{' '}
            <span className="text-stroke-white">
              {tr('Restaurants & Cafés', 'Éttermek és Kávézók')}
            </span>
          </h2>
          <p className="text-sm sm:text-base text-orange-50/90 max-w-2xl mx-auto">
            {tr(
              'See how independent restaurants, trattorias, cafés, and bakeries fill every table and bring diners back on autopilot.',
              'Nézd meg, hogyan töltik meg az éttermek, trattoriák, kávézók és pékségek az összes asztalt, és hozzák vissza a vendégeket automatikusan.'
            )}
          </p>
        </div>

        {/* Playbook Switcher Tabs + Prev/Next Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 max-w-4xl mx-auto">
          <div className="flex flex-wrap items-center gap-2">
            {slides.map((slide, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => handleSelectIndustry(idx)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-black uppercase tracking-wide transition ${
                    isActive
                      ? 'bg-[#18181B] text-white shadow-[3px_3px_0px_#FDE68A]'
                      : 'bg-white/15 text-white border border-white/25 hover:bg-white/25'
                  }`}
                >
                  {slide.tabLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => swiperRef.current?.slidePrev()}
              aria-label={tr('Previous dining playbook', 'Előző forgatókönyv')}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#18181B] text-white hover:bg-stone-800 transition shadow-sm"
            >
              <ArrowLeft2 size={18} variant="Bulk" color="currentColor" />
            </button>
            <button
              type="button"
              onClick={() => swiperRef.current?.slideNext()}
              aria-label={tr('Next dining playbook', 'Következő forgatókönyv')}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#18181B] text-white hover:bg-stone-800 transition shadow-sm"
            >
              <ArrowRight2 size={18} variant="Bulk" color="currentColor" />
            </button>
          </div>
        </div>

        {/* Swiper Editorial Photo Split-Card */}
        <Swiper
          modules={[Navigation, Autoplay, EffectFade]}
          effect="fade"
          fadeEffect={{ crossFade: true }}
          loop
          autoplay={{ delay: 5000, disableOnInteraction: true }}
          onSwiper={(swiper) => {
            swiperRef.current = swiper;
          }}
          onSlideChange={(swiper) => {
            setActiveIndex(swiper.realIndex);
          }}
          className="max-w-5xl mx-auto"
        >
          {slides.map((slide) => (
            <SwiperSlide key={slide.id}>
              <div className="grid grid-cols-1 lg:grid-cols-12 rounded-[32px] overflow-hidden bg-[#18181B] text-white shadow-2xl border-4 border-[#18181B]">
                {/* Left: Clean Real Dining Photography */}
                <div className="lg:col-span-6 relative h-72 sm:h-96 lg:h-auto min-h-[340px] bg-stone-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={slide.imageUrl}
                    alt={slide.imageAlt}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

                  <div className="absolute top-4 left-4">
                    <span className="rounded-lg bg-[#18181B]/90 backdrop-blur-xs px-3 py-1.5 text-[11px] font-black tracking-widest text-amber-300 border border-white/15">
                      {slide.indexLabel}
                    </span>
                  </div>

                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3">
                    <BrushBadge
                      variant="metric"
                      brushClassName="text-[#EA580C]"
                      className="px-5 py-2 shadow-lg"
                      contentClassName="text-xs font-black text-white uppercase tracking-wide"
                    >
                      {slide.metricRibbon}
                    </BrushBadge>
                    <span className="-rotate-3 rounded-lg bg-[#FAF8F5] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-[#18181B] shadow-md">
                      {slide.stickerText}
                    </span>
                  </div>
                </div>

                {/* Right: Bold Editorial Storytelling */}
                <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between space-y-6 bg-[#18181B]">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <BrushBadge
                        variant="tag"
                        brushClassName="text-[#EA580C]/20"
                        className="px-4 py-1"
                        contentClassName="text-[11px] font-black uppercase tracking-widest text-amber-300"
                      >
                        {slide.industryTag}
                      </BrushBadge>
                    </div>

                    <h3 className="text-2xl sm:text-3xl font-black uppercase tracking-tight leading-tight text-white">
                      {slide.headline}
                    </h3>

                    <p className="text-sm sm:text-base text-stone-300 leading-relaxed">
                      {slide.subcopy}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
                    <a
                      href="#pricing"
                      className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300 hover:text-white transition"
                    >
                      {tr('Launch For Your Venue', 'Indítsd el az éttermedben')}
                      <ArrowRight3 size={16} variant="Bulk" color="currentColor" />
                    </a>
                    <span className="text-[11px] font-bold text-stone-400">
                      {tr('Zero-commission bookings · Instant QR', 'Jutalékmentes foglalás · Azonnali QR')}
                    </span>
                  </div>
                </div>
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </div>
  );
}
