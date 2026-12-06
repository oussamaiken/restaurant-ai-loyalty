'use client';

import { useState } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Navigation, Pagination } from 'swiper/modules';
import { ArrowLeft2, ArrowRight2, Gift, MagicStar, MedalStar, Star1 } from 'iconsax-reactjs';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';

interface ShowcaseSlide {
  id: string;
  brand: string;
  category: string;
  accentColor: string;
  coverUrl?: string;
  dishUrl?: string;
  dishTitle: string;
  wheelPrize: string;
  aiQuestion: string;
  aiAnswer: string;
  reviewStat: string;
  metricBadge: string;
}

const SLIDES: ShowcaseSlide[] = [
  {
    id: 'trattoria',
    brand: 'Trattoria Maestrale',
    category: 'Italian Kitchen',
    accentColor: '#EA580C',
    coverUrl: '/images/hero-cover.jpg',
    dishUrl: '/images/hero-seafood-pasta.jpg',
    dishTitle: 'Seafood Spaghetti (Frutti di Mare)',
    wheelPrize: 'Free Homemade Tiramisu',
    aiQuestion: 'What is your top nut-free seafood main?',
    aiAnswer: 'Our Seafood Spaghetti is completely nut-free with fresh mussels, prawns & calamari.',
    reviewStat: '+148 Google 5-Star Reviews in 60 days',
    metricBadge: '41% Spin-to-Redeem Rate',
  },
  {
    id: 'cafe',
    brand: 'Roast & Crumb Bakery',
    category: 'Specialty Café & Brunch',
    accentColor: '#D97706',
    dishTitle: 'Cardamom Brioche & Flat White',
    wheelPrize: 'Free Double Espresso Upgrade',
    aiQuestion: 'Do you have vegan or oat-milk pastry pairings?',
    aiAnswer: 'Try our warm Almond-Free Oat Croissant paired with single-origin Oat Cortado!',
    reviewStat: '+92 Morning Commuter VIP Signups/wk',
    metricBadge: '3.1x Repeat Morning Visits',
  },
  {
    id: 'burger',
    brand: 'SmashHaus Craft Burger',
    category: 'Craft Burgers & Taproom',
    accentColor: '#DC2626',
    dishTitle: 'Truffle Double Smash + Crispy Shallots',
    wheelPrize: 'Free Loaded Rosemary Fries',
    aiQuestion: 'Which burgers are halal-certified & gluten-free?',
    aiAnswer: 'All aged beef patties are 100% halal — swap in our toasted brioche gluten-free bun.',
    reviewStat: '4.9 ★ Google Rating across 420+ reviews',
    metricBadge: '68% Birthday Offer Claim Rate',
  },
  {
    id: 'finedining',
    brand: 'Osteria Verde',
    category: 'Fine Dining & Wine Bar',
    accentColor: '#059669',
    dishTitle: 'Dry-Aged Duck Breast & Barolo Glaze',
    wheelPrize: 'Complimentary Sommelier Pour',
    aiQuestion: 'Best wine pairing for a dairy-free tasting menu?',
    aiAnswer: 'Our Nebbiolo Reserve cuts cleanly through herb-roasted duck with zero dairy.',
    reviewStat: '94% Private Alert Resolution < 15 mins',
    metricBadge: '+$24 Avg Check on VIP Return',
  },
];

type PreviewTab = 'wheel' | 'ai' | 'review';

export function ShowcaseCarousel() {
  const [previewTab, setPreviewTab] = useState<PreviewTab>('wheel');

  return (
    <div className="space-y-6">
      {/* Interactive Feature Toggle Pills */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap gap-2 rounded-2xl bg-stone-200/80 p-1.5">
          {[
            { id: 'wheel' as const, label: 'Spin-the-Wheel Gift', icon: Gift },
            { id: 'ai' as const, label: 'AI Menu Concierge', icon: MagicStar },
            { id: 'review' as const, label: '5-Star Review Funnel', icon: MedalStar },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = previewTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreviewTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                  active
                    ? 'bg-[#18181B] text-white shadow-sm'
                    : 'text-stone-700 hover:bg-white/70'
                }`}
              >
                <Icon
                  size={15}
                  variant="Bulk"
                  color={active ? '#FBBF24' : '#EA580C'}
                />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="hidden sm:flex items-center gap-2">
          <button
            type="button"
            className="swiper-showcase-prev inline-flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-800 hover:bg-[#EA580C] hover:text-white hover:border-[#EA580C] transition"
            aria-label="Previous restaurant use case"
          >
            <ArrowLeft2 size={18} variant="Bold" color="currentColor" />
          </button>
          <button
            type="button"
            className="swiper-showcase-next inline-flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-800 hover:bg-[#EA580C] hover:text-white hover:border-[#EA580C] transition"
            aria-label="Next restaurant use case"
          >
            <ArrowRight2 size={18} variant="Bold" color="currentColor" />
          </button>
        </div>
      </div>

      <Swiper
        modules={[Navigation, Pagination, Autoplay]}
        spaceBetween={20}
        slidesPerView={1}
        breakpoints={{
          768: { slidesPerView: 2 },
          1100: { slidesPerView: 2.3 },
        }}
        navigation={{
          prevEl: '.swiper-showcase-prev',
          nextEl: '.swiper-showcase-next',
        }}
        pagination={{ clickable: true }}
        autoplay={{ delay: 4800, disableOnInteraction: true }}
        className="!pb-12"
      >
        {SLIDES.map((slide) => (
          <SwiperSlide key={slide.id} className="h-auto">
            <div className="h-full rounded-3xl border border-stone-200 bg-white overflow-hidden shadow-sm hover:shadow-xl transition flex flex-col justify-between">
              {/* Slide Header / Cover */}
              <div className="relative h-36 bg-stone-900 overflow-hidden">
                {slide.coverUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={slide.coverUrl}
                    alt={slide.brand}
                    className="h-full w-full object-cover opacity-85"
                  />
                ) : (
                  <div
                    className="h-full w-full"
                    style={{
                      background: `linear-gradient(135deg, #18181B 0%, ${slide.accentColor} 100%)`,
                    }}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
                <div className="absolute top-3 left-4 rounded-full bg-white/95 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-stone-900">
                  {slide.category}
                </div>
                <div className="absolute bottom-3 left-4 right-4 text-white">
                  <p className="text-lg font-black tracking-tight">{slide.brand}</p>
                  <p className="text-xs text-amber-300 font-bold">{slide.metricBadge}</p>
                </div>
              </div>

              {/* Interactive Card Body synced to previewTab */}
              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                {previewTab === 'wheel' && (
                  <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#EA580C]">
                      <Gift size={15} variant="Bulk" color="#EA580C" />
                      Table QR Reward Unlocked
                    </div>
                    <p className="text-base font-extrabold text-stone-900">{slide.wheelPrize}</p>
                    <p className="text-xs text-stone-600">
                      Guest enters birthday + email to claim, generating an instant 4-digit staff
                      verification pass.
                    </p>
                  </div>
                )}

                {previewTab === 'ai' && (
                  <div className="space-y-2.5">
                    <div className="rounded-xl bg-stone-900 px-3 py-2 text-xs text-white ml-4">
                      &ldquo;{slide.aiQuestion}&rdquo;
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-stone-800 space-y-2">
                      <p>{slide.aiAnswer}</p>
                      <div className="flex items-center gap-2.5 rounded-lg bg-white p-2 border border-amber-100">
                        {slide.dishUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={slide.dishUrl}
                            alt={slide.dishTitle}
                            className="h-10 w-10 rounded-md object-cover shrink-0"
                          />
                        ) : (
                          <div
                            className="h-10 w-10 rounded-md shrink-0 flex items-center justify-center text-white font-black text-xs"
                            style={{ backgroundColor: slide.accentColor }}
                          >
                            {slide.brand.charAt(0)}
                          </div>
                        )}
                        <span className="font-bold text-stone-900 truncate">{slide.dishTitle}</span>
                      </div>
                    </div>
                  </div>
                )}

                {previewTab === 'review' && (
                  <div className="rounded-2xl bg-[#18181B] p-4 text-white space-y-2.5">
                    <div className="flex items-center gap-1 text-amber-400">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star1 key={s} size={16} variant="Bold" color="#FBBF24" />
                      ))}
                      <span className="ml-2 text-[11px] font-bold text-stone-300">
                        Smart Review Guard
                      </span>
                    </div>
                    <p className="text-sm font-extrabold">{slide.reviewStat}</p>
                    <p className="text-xs text-stone-300">
                      4–5★ guests route directly to Google Maps; 1–3★ alerts notify the manager
                      privately first.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-stone-100 text-[11px] font-bold text-stone-500">
                  <span>Featured Dish: {slide.dishTitle}</span>
                  <span className="text-[#EA580C]">1-Location Plan</span>
                </div>
              </div>
            </div>
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  );
}
