import React, { useMemo, useState } from 'react';
import { Download, RotateCcw, Share2, Sparkles } from 'lucide-react';

interface CardModalProps {
  name: string;
  cardDataUrl: string | null;
  cardBlob: Blob | null;
  onReplay: () => void;
  onWatchSky: () => void;
}

export const CardModal: React.FC<CardModalProps> = ({
  name,
  cardDataUrl,
  cardBlob,
  onReplay,
  onWatchSky,
}) => {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const canShare = useMemo(() => {
    return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  }, []);

  const fileName = useMemo(() => {
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return `happy-new-year-2027-${slug || 'friend'}.png`;
  }, [name]);

  const handleDownload = () => {
    if (!cardDataUrl) return;
    const link = document.createElement('a');
    link.href = cardDataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setStatusMessage('Saved 1080×1920 PNG');
    window.setTimeout(() => setStatusMessage(null), 2200);
  };

  const handleShare = async () => {
    if (!canShare || !cardBlob) return;
    try {
      const file = new File([cardBlob], fileName, { type: 'image/png' });
      const shareData: ShareData = {
        title: `Happy New Year, ${name}!`,
        text: `Happy New Year, ${name}! Wishing you an amazing 2027 — from Philip.`,
      };

      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({ ...shareData, files: [file] });
      } else {
        await navigator.share(shareData);
      }
    } catch (err) {
      if ((err as DOMException)?.name !== 'AbortError') {
        handleDownload();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center px-4 py-4 sm:py-5 animate-card-up"
      style={{
        background:
          'linear-gradient(180deg, rgba(10,12,8,0.72) 0%, rgba(16,22,10,0.88) 100%)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        paddingTop: 'max(14px, env(safe-area-inset-top))',
        paddingBottom: 'max(14px, env(safe-area-inset-bottom))',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Your 2027 greeting card"
    >
      {/* Card preview renders the exact exported 1080x1920 PNG byte-for-byte */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center">
        {cardDataUrl ? (
          <img
            src={cardDataUrl}
            alt={`Happy New Year 2027 greeting card for ${name} from Philip`}
            className="max-h-full max-w-full w-auto h-auto rounded-2xl shadow-[0_24px_75px_rgba(0,0,0,0.78)] object-contain"
          />
        ) : (
          <div className="aspect-[9/16] max-h-full w-full max-w-[340px] rounded-2xl bg-[#1B1F18] ring-1 ring-[#F5D66B]/35 flex items-center justify-center text-[#E8F8A6] text-sm font-medium animate-gentle-pulse">
            Preparing your card...
          </div>
        )}
      </div>

      {/* Action buttons row */}
      <div className="w-full max-w-[430px] pt-3.5 shrink-0 flex flex-col items-center gap-2">
        <div
          className={`w-full grid gap-2 ${
            canShare ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            onClick={handleDownload}
            disabled={!cardDataUrl}
            className="min-h-[46px] px-3.5 rounded-xl bg-gradient-to-b from-[#BCE93B] to-[#9BC720] hover:brightness-105 active:scale-[0.97] text-[#0D1206] font-semibold text-sm flex items-center justify-center gap-1.5 transition-all shadow-[0_6px_22px_rgba(141,177,32,0.38)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Download</span>
          </button>

          {canShare && (
            <button
              type="button"
              onClick={handleShare}
              disabled={!cardBlob}
              className="min-h-[46px] px-3.5 rounded-xl bg-[#2A3615] hover:bg-[#36471B] active:scale-[0.97] text-[#F1F8DE] ring-1 ring-[#C9F24D]/45 font-semibold text-sm flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>Share</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReplay}
            className="min-h-[46px] px-3.5 rounded-xl bg-[#181D12] hover:bg-[#232B19] active:scale-[0.97] text-[#E6F1CD] ring-1 ring-white/15 font-semibold text-sm flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Replay</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onWatchSky}
          className="text-xs font-medium text-[#DCF48B]/85 hover:text-[#F4FFD0] flex items-center gap-1.5 py-1 transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Tap the sky for more fireworks</span>
        </button>

        {statusMessage && (
          <p className="text-xs font-medium text-[#CBEF5C] h-4" role="status">
            {statusMessage}
          </p>
        )}
      </div>
    </div>
  );
};
