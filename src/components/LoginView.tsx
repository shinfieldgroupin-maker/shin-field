import React, { useState } from 'react';
import { Download, Globe, ShieldCheck, Zap } from 'lucide-react';
import { HERO_BANNER_PATH, type Language } from '../types';
import { getTranslator } from '../i18n';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface LoginViewProps {
  lang: Language;
  onToggleLang: () => void;
  onSignIn: () => Promise<void>;
  error: string | null;
}

export const LoginView: React.FC<LoginViewProps> = ({ lang, onToggleLang, onSignIn, error }) => {
  const t = getTranslator(lang);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [loading, setLoading] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const handleLogin = async () => {
    setLoading(true);
    try {
      await onSignIn();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F9F5] flex flex-col lg:grid lg:grid-cols-2">
      {/* Left Brand & Form Column */}
      <div className="flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-white lg:border-r border-[#DCE7DC]">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2E7D32] flex items-center justify-center text-white shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-[#142317] whitespace-nowrap">
              {t('appName')}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#E8F5E9] text-[#2E7D32] text-sm font-medium hover:bg-[#D7EED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-4 h-4" />
            {t('language')}
          </button>
        </div>

        <div className="my-10 lg:my-auto max-w-md w-full mx-auto lg:mx-0 animate-enter">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#142317] leading-tight">
            {t('appFullName')}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#506354]">
            {t('tagline')}
          </p>

          <div className="mt-7 space-y-3 text-sm text-[#314635]">
            <div className="flex items-center gap-2.5 py-2 border-b border-[#EBF2EB]">
              <ShieldCheck className="w-4 h-4 text-[#2E7D32] shrink-0" />
              <span>{lang === 'en' ? 'Cloud database with offline auto-sync' : 'ऑफ़लाइन ऑटो-सिंक के साथ क्लाउड डेटाबेस'}</span>
            </div>
            <div className="flex items-center gap-2.5 py-2 border-b border-[#EBF2EB]">
              <ShieldCheck className="w-4 h-4 text-[#2E7D32] shrink-0" />
              <span>{lang === 'en' ? 'One-time GPS & camera meter proof' : 'एक बार GPS लोकेशन और मीटर फोटो'}</span>
            </div>
            <div className="flex items-center gap-2.5 py-2">
              <ShieldCheck className="w-4 h-4 text-[#2E7D32] shrink-0" />
              <span>{lang === 'en' ? 'Instant Excel, PDF & CSV reports' : 'तुरंत Excel, PDF और CSV रिपोर्ट'}</span>
            </div>
          </div>

          {error && (
            <div className="mt-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogin}
            disabled={loading}
            className="mt-7 w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#2E7D32] hover:bg-[#236326] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-3 transition-colors shadow-sm cursor-pointer active:scale-[0.99]"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
              />
            </svg>
            {loading ? t('signingIn') : t('signInAdmin')}
          </button>

          <p className="mt-3 text-xs text-[#506354] leading-relaxed">
            {t('signInHint')}
          </p>

          {!isInstalled && (isInstallable || isIOS) && (
            <button
              type="button"
              onClick={() => (isInstallable ? void install() : setShowIOSGuide(true))}
              className="mt-4 w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#E8F5E9] text-[#2E7D32] text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#D7EED8] transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {t('installApp')}
            </button>
          )}
        </div>

        <div className="pt-4 text-xs text-[#6B7E6F]">
          SHINFIELD Municipal Infrastructure · Light Edition
        </div>
      </div>

      {/* Right Visual Hero Column */}
      <div className="relative hidden lg:block bg-[#E8F5E9] overflow-hidden">
        <img
          src={HERO_BANNER_PATH}
          alt="Modern green tree-lined avenue with LED street lighting"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#102A13]/75 via-[#102A13]/20 to-transparent" />
        <div className="absolute bottom-10 left-10 right-10 text-white">
          <div className="text-sm font-medium text-[#C8E6C9]">
            {lang === 'en' ? 'Field Survey & Asset Registry' : 'फील्ड सर्वे एवं एसेट रजिस्ट्री'}
          </div>
          <p className="mt-2 text-2xl font-semibold max-w-lg leading-snug">
            {lang === 'en'
              ? 'Built for rapid outdoor entry across every ward and feeder zone.'
              : 'हर वार्ड और ज़ोन में तेज़ व सरल फील्ड एंट्री के लिए बनाया गया।'}
          </p>
        </div>
      </div>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 border border-[#DCE7DC] shadow-lg">
            <h3 className="text-base font-semibold text-[#142317]">Install SHINFIELD on iPhone / iPad</h3>
            <p className="mt-2 text-sm text-[#506354] leading-relaxed">
              1. Tap the <strong>Share</strong> button in Safari.<br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#2E7D32] text-white text-sm font-medium hover:bg-[#236326] transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
