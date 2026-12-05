'use client';

import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Printer } from 'lucide-react';
import type { Restaurant } from '@/types/database';

interface QrGeneratorProps {
  restaurant: Restaurant;
  appUrl: string;
}

export function QrGenerator({ restaurant, appUrl }: QrGeneratorProps) {
  const [startTable, setStartTable] = useState(1);
  const [endTable, setEndTable] = useState(8);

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
      ctx.fillText(`${restaurant.name} — Table ${tableNum}`, size / 2, size + 25);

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
      <div className="print:hidden rounded-2xl border border-stone-200 bg-white p-5 shadow-xs flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              From Table #
            </label>
            <input
              type="number"
              min={1}
              max={200}
              value={startTable}
              onChange={(e) => setStartTable(Number(e.target.value) || 1)}
              className="w-28 rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              To Table # (max 30/batch)
            </label>
            <input
              type="number"
              min={1}
              max={200}
              value={endTable}
              onChange={(e) => setEndTable(Number(e.target.value) || 1)}
              className="w-36 rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-stone-800"
        >
          <Printer className="h-4 w-4" />
          Print Table Tent Cards
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tables.map((tableNum) => {
          const tableUrl = `${appUrl}/r/${restaurant.slug}?table=${tableNum}`;
          return (
            <div
              key={tableNum}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs flex flex-col items-center text-center space-y-3 break-inside-avoid"
            >
              <div
                className="rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: restaurant.brand_primary_color || '#D97706' }}
              >
                Table {tableNum}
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
              <code className="text-[10px] text-stone-400 break-all">{tableUrl}</code>

              <button
                type="button"
                onClick={() => downloadTableQrPng(tableNum)}
                className="print:hidden inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100"
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
