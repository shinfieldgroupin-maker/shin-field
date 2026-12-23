import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Language, WardItem, ZoneItem } from '../types';
import { getTranslator } from '../i18n';

interface ZonesViewProps {
  lang: Language;
  isAdmin: boolean;
  zones: ZoneItem[];
  wards: WardItem[];
  onAddZone: (zone: { zoneId: string; name: string; nameHi?: string; code: string }) => Promise<void>;
  onDeleteZone: (zoneId: string) => Promise<void>;
  onAddWard: (ward: { wardId: string; wardNumber: number; name: string; zoneName: string }) => Promise<void>;
  onDeleteWard: (wardId: string) => Promise<void>;
}

export const ZonesView: React.FC<ZonesViewProps> = ({
  lang,
  isAdmin,
  zones,
  wards,
  onAddZone,
  onDeleteZone,
  onAddWard,
  onDeleteWard,
}) => {
  const t = getTranslator(lang);
  const [zoneName, setZoneName] = useState('');
  const [zoneNameHi, setZoneNameHi] = useState('');
  const [zoneCode, setZoneCode] = useState('');

  const [wardNumber, setWardNumber] = useState('');
  const [wardName, setWardName] = useState('');
  const [wardZone, setWardZone] = useState(zones[0]?.name || 'Morar');

  const inputCls =
    'min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#CEDDCF] text-sm text-[#142317] focus:outline-none focus:border-[#2E7D32]';

  const handleZoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneName.trim() || !zoneCode.trim()) return;
    const zoneId = `zone-${zoneName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    await onAddZone({ zoneId, name: zoneName.trim(), nameHi: zoneNameHi.trim(), code: zoneCode.trim().toUpperCase() });
    setZoneName('');
    setZoneNameHi('');
    setZoneCode('');
  };

  const handleWardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(wardNumber);
    if (!Number.isFinite(num) || num < 1 || !wardName.trim() || !wardZone) return;
    await onAddWard({ wardId: `ward-${num}`, wardNumber: num, name: wardName.trim(), zoneName: wardZone });
    setWardNumber('');
    setWardName('');
  };

  return (
    <div className="space-y-6 animate-enter">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#142317]">{t('zonesTitle')}</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Zones */}
        <div className="bg-white border border-[#DCE7DC] rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#142317]">
            {lang === 'en' ? 'Zones' : 'ज़ोन'} ({zones.length})
          </h2>
          {isAdmin && (
            <form onSubmit={handleZoneSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                placeholder={t('zoneName')}
                required
                className={inputCls}
              />
              <input
                value={zoneNameHi}
                onChange={(e) => setZoneNameHi(e.target.value)}
                placeholder={t('zoneNameHi')}
                className={inputCls}
              />
              <div className="flex gap-2">
                <input
                  value={zoneCode}
                  onChange={(e) => setZoneCode(e.target.value.toUpperCase())}
                  placeholder={t('zoneCode')}
                  required
                  className={`${inputCls} w-24 font-mono uppercase`}
                />
                <button
                  type="submit"
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold flex items-center justify-center gap-1 hover:bg-[#236326] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
          <div className="divide-y divide-[#EBF2EB]">
            {zones.map((z) => (
              <div key={z.zoneId} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium text-[#142317]">{z.name}</span>
                  {z.nameHi && <span className="ml-2 text-xs text-[#506354]">({z.nameHi})</span>}
                  <span className="ml-2 text-xs font-mono text-[#2E7D32]">{z.code}</span>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void onDeleteZone(z.zoneId)}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label={t('delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Wards */}
        <div className="bg-white border border-[#DCE7DC] rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#142317]">
            {lang === 'en' ? 'Wards' : 'वार्ड'} ({wards.length})
          </h2>
          {isAdmin && (
            <form onSubmit={handleWardSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={wardNumber}
                onChange={(e) => setWardNumber(e.target.value)}
                placeholder={t('wardNumber')}
                type="number"
                min={1}
                max={500}
                required
                className={`${inputCls} font-mono`}
              />
              <input
                value={wardName}
                onChange={(e) => setWardName(e.target.value)}
                placeholder={t('wardName')}
                required
                className={inputCls}
              />
              <div className="flex gap-2">
                <select value={wardZone} onChange={(e) => setWardZone(e.target.value)} className={`${inputCls} flex-1`}>
                  {zones.map((z) => (
                    <option key={z.zoneId} value={z.name}>
                      {z.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="min-h-[42px] px-3 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold flex items-center justify-center hover:bg-[#236326] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
          <div className="divide-y divide-[#EBF2EB] max-h-80 overflow-y-auto">
            {wards.map((w) => (
              <div key={w.wardId} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <span className="font-mono font-semibold text-[#2E7D32]">Ward {w.wardNumber}</span>
                  <span className="mx-1.5 text-[#9AB19E]">·</span>
                  <span className="text-[#142317]">{w.name}</span>
                  <span className="ml-2 text-xs text-[#506354]">{w.zoneName}</span>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void onDeleteWard(w.wardId)}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label={t('delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
