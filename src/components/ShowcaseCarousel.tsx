'use client';

import { useRef, useState } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import type { Swiper as SwiperInstance } from 'swiper';
import { Autoplay, EffectFade, Navigation } from 'swiper/modules';
import { ArrowLeft2, ArrowRight2, ArrowRight3 } from 'iconsax-reactjs';
import { BrushBadge } from '@/components/BrushBadge';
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
    id: 'barber',
    tabLabel: 'Barbershops & Salons',
    indexLabel: '#01 · BARBERSHOP',
    industryTag: 'Barbershops & Grooming',
    metricRibbon: '+42% Repeat Bookings',
    headline: 'Turn every fade & cut into a 3-week VIP rebooking loop',
    subcopy:
      'Clients scan the mirror or chair QR, spin for a complimentary beard oil or hot-towel upgrade, and get automated SMS reminders right when a fresh trim is due.',
    stickerText: 'VIP LOOP',
    imageUrl: '/images/showcase/barber.jpg',
    imageAlt: 'Modern barbershop client chair and styling station',
  },
  {
    id: 'restaurant',
    tabLabel: 'Restaurants & Cafés',
    indexLabel: '#02 · CAFÉ & DINING',
    industryTag: 'Restaurants & Specialty Cafés',
    metricRibbon: '2.4x Google 5★ Reviews',
    headline: 'Swap dead paper QR menus for spin rewards & AI food pairings',
    subcopy:
      'Guests browse dishes with instant allergen-safe Gemini recommendations, spin the wheel for a free tiramisu or espresso upgrade, and funnel 5-star reviews to Google Maps.',
    stickerText: 'VIP LOOP',
    imageUrl: '/images/showcase/restaurant.jpg',
    imageAlt: 'Warm restaurant dining table and signature dishes',
  },
  {
    id: 'gym',
    tabLabel: 'Gyms & Studios',
    indexLabel: '#03 · GYM & FITNESS',
    industryTag: 'Boutique Gyms & Pilates',
    metricRibbon: '68% Birthday Pass Claim',
    headline: 'Keep members energized between workouts with instant spin perks',
    subcopy:
      'Place a sleek QR stand at the front desk or smoothie bar so members unlock guest passes, protein shakes, and PT tasters—all without installing another bloated app.',
    stickerText: 'VIP LOOP',
    imageUrl: '/images/showcase/gym.jpg',
    imageAlt: 'Modern boutique fitness studio interior',
  },
  {
    id: 'clinic',
    tabLabel: 'Clinics & Retail',
    indexLabel: '#04 · CLINIC & RETAIL',
    industryTag: 'Skincare Clinics & Boutiques',
    metricRibbon: '41% Spin-to-Redeem Rate',
    headline: 'Convert first-time walk-ins into high-trust regular clients',
    subcopy:
      'From skincare studios to concept shops, visitors scan counter QR stands to ask AI about treatments or stock, claim welcome perks, and leave glowing reviews.',
    stickerText: 'VIP LOOP',
    imageUrl: '/images/showcase/clinic.jpg',
    imageAlt: 'Bright luxury skincare clinic reception counter',
  },
];

const OUTLINE_ROW_1 = 'VISITLOOP • REPEAT VISITS • SPIN & WIN • VIP PASS • ';
const OUTLINE_ROW_2 = 'BARBERS • RESTAURANTS • CAFÉS • SALONS • GYMS • ';

export function ShowcaseCarousel() {
  const swiperRef = useRef<SwiperInstance | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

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
            {OUTLINE_ROW_1.repeat(4)}
          </span>
          <span
            className="text-7xl md:text-9xl font-black uppercase tracking-wider text-transparent px-4"
            style={{ WebkitTextStroke: '1.5px rgba(255,255,255,0.32)' }}
          >
            {OUTLINE_ROW_1.repeat(4)}
          </span>
        </div>

        <div className="animate-marquee-reverse-slow whitespace-nowrap">
          <span
            className="text-7xl md:text-9xl font-black uppercase tracking-wider text-transparent px-4"
            style={{ WebkitTextStroke: '1.5px rgba(255,255,255,0.32)' }}
          >
            {OUTLINE_ROW_2.repeat(4)}
          </span>
          <span
            className="text-7xl md:text-9xl font-black uppercase tracking-wider text-transparent px-4"
            style={{ WebkitTextStroke: '1.5px rgba(255,255,255,0.32)' }}
          >
            {OUTLINE_ROW_2.repeat(4)}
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
            Live Industry Playbooks
          </BrushBadge>
          <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none text-white">
            Built For Every{' '}
            <span className="text-stroke-white">Local Business</span>
          </h2>
          <p className="text-sm sm:text-base text-orange-50/90 max-w-2xl mx-auto">
            See how independent barbershops, cafés, gyms, and clinics turn single walk-ins into
            loyal regulars on autopilot.
          </p>
        </div>

        {/* Industry Switcher Tabs + Prev/Next Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 max-w-3xl mx-auto">
          <div className="flex flex-wrap items-center gap-2">
            {SHOWCASE_SLIDES.map((slide, idx) => {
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
              className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#18181B] bg-white text-[#18181B] shadow-[2px_2px_0px_#18181B] hover:bg-[#18181B] hover:text-white transition"
              aria-label="Previous business playbook"
            >
              <ArrowLeft2 size={18} variant="Linear" color="currentColor" />
            </button>
            <button
              type="button"
              onClick={() => swiperRef.current?.slideNext()}
              className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#18181B] bg-white text-[#18181B] shadow-[2px_2px_0px_#18181B] hover:bg-[#18181B] hover:text-white transition"
              aria-label="Next business playbook"
            >
              <ArrowRight2 size={18} variant="Linear" color="currentColor" />
            </button>
          </div>
        </div>

        {/* Single Centered Focal Editorial Card */}
        <div className="max-w-3xl mx-auto">
          <Swiper
            modules={[Autoplay, EffectFade, Navigation]}
            onSwiper={(swiper) => {
              swiperRef.current = swiper;
            }}
            onSlideChange={(swiper) => {
              setActiveIndex(swiper.realIndex);
            }}
            effect="fade"
            fadeEffect={{ crossFade: true }}
            loop
            autoplay={{ delay: 5600, disableOnInteraction: true }}
            spaceBetween={24}
            slidesPerView={1}
          >
            {SHOWCASE_SLIDES.map((slide) => (
              <SwiperSlide key={slide.id}>
                <article className="space-y-6">
                  {/* Top 16:9 Photo Container with Diagonal Top-Left Corner Clip */}
                  <div className="relative">
                    <div
                      className="relative aspect-video w-full overflow-hidden bg-[#18181B] shadow-2xl"
                      style={{
                        clipPath: 'polygon(14% 0, 100% 0, 100% 100%, 0 100%, 0 14%)',
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={slide.imageUrl}
                        alt={slide.imageAlt}
                        className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
                    </div>

                    {/* Top-Right Dark #11383D Editorial Badge Block */}
                    <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 rounded-lg bg-[#11383D] px-3.5 py-2 text-[11px] font-black uppercase tracking-widest text-amber-300 border border-white/15 shadow-lg">
                      {slide.indexLabel}
                    </div>

                    {/* Bottom-Right Overlapping Square Sticker Stamp */}
                    <div className="absolute -bottom-4 right-4 sm:right-6 z-20 flex h-16 w-16 sm:h-20 sm:w-20 rotate-6 flex-col items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#FDE68A] text-center text-[#18181B] shadow-[4px_4px_0px_#18181B]">
                      <span className="text-[9px] font-black uppercase tracking-widest text-[#EA580C]">
                        ★ VISIT ★
                      </span>
                      <span className="text-xs sm:text-sm font-black uppercase leading-none">
                        {slide.stickerText}
                      </span>
                    </div>
                  </div>

                  {/* Editorial Meta, Ribbons & CTA on the #EA580C Base */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pt-3">
                    <div className="space-y-3 max-w-2xl">
                      {/* Angled White & Dark Ribbon Tags */}
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-block -rotate-2 bg-white px-3.5 py-1 text-[11px] font-black uppercase tracking-wider text-[#18181B] shadow-[2px_2px_0px_#18181B]">
                          {slide.industryTag}
                        </span>
                        <span className="inline-block rotate-1 bg-[#18181B] px-3.5 py-1 text-[11px] font-black uppercase tracking-wider text-amber-300 shadow-[2px_2px_0px_rgba(255,255,255,0.3)]">
                          {slide.metricRibbon}
                        </span>
                      </div>

                      <h3 className="text-2xl sm:text-3xl font-black uppercase tracking-tight leading-tight text-white">
                        {slide.headline}
                      </h3>
                      <p className="text-sm text-orange-50/90 leading-relaxed max-w-xl">
                        {slide.subcopy}
                      </p>
                    </div>

                    {/* Bottom-Right Square Arrow Action Button */}
                    <a
                      href="#pricing"
                      aria-label={`Launch VisitLoop for ${slide.tabLabel}`}
                      className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-white text-[#18181B] shadow-[4px_4px_0px_#18181B] hover:-translate-y-0.5 hover:bg-[#18181B] hover:text-amber-300 transition"
                    >
                      <ArrowRight3 size={24} variant="Bulk" color="currentColor" />
                    </a>
                  </div>
                </article>
              </SwiperSlide>
            ))}
          </Swiper>
        </div>
      </div>
    </div>
  );
}
