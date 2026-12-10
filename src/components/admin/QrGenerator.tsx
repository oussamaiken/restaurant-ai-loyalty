'use client';

import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Printer, ExternalLink, Wifi, AlertCircle } from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { getIndustryPreset } from '@/lib/industryPresets';
import { useLanguage } from '@/lib/i18n';
import type { Restaurant } from '@/types/database';

interface QrGeneratorProps {
  restaurant: Restaurant;
  appUrl: string;
  suggestedNetworkUrl?: string | null;
}

export function QrGenerator({ restaurant, appUrl, suggestedNetworkUrl }: QrGeneratorProps) {
  const { tr, lang } = useLanguage();
  const preset = getIndustryPreset(restaurant.business_category);
  const stationWord =
    lang === 'hu'
      ? preset.qrStationWord === 'Table'
        ? 'Asztal'
        : preset.qrStationWord
      : preset.qrStationWord;
  const locationLabel =
    lang === 'hu'
      ? preset.id === 'cafe'
        ? 'Asztal és Pult QR'
        : 'Asztali QR'
      : preset.qrLocationLabel;
  const [baseUrl, setBaseUrl] = useState(appUrl);
  const [startTable, setStartTable] = useState(1);
  const [endTable, setEndTable] = useState(8);

  const cleanBaseUrl = baseUrl.trim().replace(/\/+$/, '') || appUrl;
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanBaseUrl);

  const safeStart = Math.max(1, Math.min(startTable, 200));
  const safeEnd = Math.max(safeStart, Math.min(endTable, safeStart + 29));
  const tables = Array.from({ length: safeEnd - safeStart + 1 }, (_, i) => safeStart + i);

  function downloadTableQrPng(tableNum: number) {
    const svg = document.getElementById(`qr-svg-table-${tableNum}`);
    if (!svg) return;

    const serializer = new XMLSerializer();
    const svgData = serializer.serializeToString(svg);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const size = 640;
      canvas.width = size;
      canvas.height = size + 120;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 60, 40, size - 120, size - 120);

      ctx.fillStyle = '#111827';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${restaurant.name} — ${stationWord} ${tableNum}`, size / 2, size + 25);

      ctx.fillStyle = '#6B7280';
      ctx.font = '22px sans-serif';
      ctx.fillText(restaurant.welcome_offer_text.slice(0, 46), size / 2, size + 70);

      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `${restaurant.slug}-table-${tableNum}-qr.png`;
      link.click();
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  return (
    <div className="space-y-6">
      <div className="print:hidden rounded-2xl border border-[#18181B]/10 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">
                {lang === 'hu'
                  ? `${stationWord} számtól (${locationLabel})`
                  : `From ${stationWord} # (${locationLabel})`}
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={startTable}
                onChange={(e) => setStartTable(Number(e.target.value) || 1)}
                className="w-28 rounded-xl border border-stone-300 bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#EA580C] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">
                {tr('To # (max 30/batch)', 'Záró # (max. 30/csoport)')}
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={endTable}
                onChange={(e) => setEndTable(Number(e.target.value) || 1)}
                className="w-36 rounded-xl border border-stone-300 bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#EA580C] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="min-w-[260px] flex-1">
              <label className="block text-xs font-bold text-stone-600 mb-1">
                {tr('QR Target Base URL', 'QR cél alap URL')}
              </label>
              <input
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder={tr('https://your-domain.com', 'https://sajat-domain.hu')}
                className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3 py-2 font-mono text-sm focus:border-[#EA580C] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="group cursor-pointer transition-transform hover:-translate-y-0.5"
          >
            <BrushBadge
              variant="eyebrow"
              brushClassName="text-[#EA580C] group-hover:text-[#F97316] transition-colors"
              className="px-6 py-2.5"
              contentClassName="gap-2 text-xs font-black uppercase tracking-wider text-white whitespace-nowrap"
            >
              <Printer className="h-4 w-4" />
              {tr('Print QR Stand Cards', 'QR asztalkártyák nyomtatása')}
            </BrushBadge>
          </button>
        </div>

        {isLocalhost && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
              <span>
                <strong>{tr('Scanning with a phone?', 'Telefonnal olvasnád be?')}</strong>{' '}
                {tr('Phones cannot open', 'A telefonok nem tudják megnyitni a')}{' '}
                <code>localhost</code>
                {tr(
                  '. Switch the QR Base URL to your local Wi-Fi IP or deployed HTTPS domain.',
                  ' címet. Állítsd át a QR alap URL-t a helyi Wi-Fi IP-címre vagy az éles HTTPS domainre.'
                )}
              </span>
            </div>
            {suggestedNetworkUrl && (
              <button
                type="button"
                onClick={() => setBaseUrl(suggestedNetworkUrl)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white hover:bg-amber-700"
              >
                <Wifi className="h-3.5 w-3.5" />
                {tr(
                  `Use Wi-Fi URL (${suggestedNetworkUrl})`,
                  `Wi-Fi URL használata (${suggestedNetworkUrl})`
                )}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tables.map((tableNum) => {
          const tableUrl = `${cleanBaseUrl}/r/${restaurant.slug}?table=${tableNum}`;
          return (
            <div
              key={tableNum}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs flex flex-col items-center text-center space-y-3 break-inside-avoid"
            >
              <div
                className="rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: restaurant.brand_primary_color || '#EA580C' }}
              >
                {stationWord} {tableNum} · {locationLabel}
              </div>
              <h4 className="text-sm font-extrabold text-stone-900">{restaurant.name}</h4>

              <div className="rounded-xl border border-stone-100 bg-white p-3">
                <QRCodeSVG
                  id={`qr-svg-table-${tableNum}`}
                  value={tableUrl}
                  size={156}
                  level="M"
                />
              </div>

              <p className="text-xs font-semibold text-stone-700 line-clamp-2">
                {restaurant.welcome_offer_text}
              </p>

              <a
                href={tableUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-700 hover:underline break-all"
              >
                <span>{tableUrl}</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>

              <button
                type="button"
                onClick={() => downloadTableQrPng(tableNum)}
                className="print:hidden inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100"
              >
                <Download className="h-3.5 w-3.5" />
                {tr('Download PNG', 'PNG letöltése')}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
