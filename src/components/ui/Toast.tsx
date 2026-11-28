import React from 'react';
import { Toaster as SonnerToaster, toast as sonnerToast } from 'sonner';
import { Check, X, AlertTriangle, Info, Bookmark } from 'lucide-react';

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2300-\u23FF]/gu;
export const cleanToastText = (msg: string): string =>
  String(msg || '').replace(EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();

export interface YrToastAction {
  label: string;
  onClick: () => void;
}

export const ToastProvider: React.FC = () => {
  return (
    <SonnerToaster
      position="top-center"
      dir="rtl"
      visibleToasts={1}
      gap={0}
      toastOptions={{
        unstyled: true,
        className: 'w-full flex justify-center pointer-events-none',
      }}
    />
  );
};

type Tone = 'success' | 'error' | 'warning' | 'info' | 'bookmark_removed';

function renderToast(
  tId: string | number,
  msg: string,
  tone: Tone,
  action?: YrToastAction
) {
  const text = cleanToastText(msg);
  return (
    <div
      dir="rtl"
      className="pointer-events-auto w-fit min-w-[210px] max-w-[300px] mx-auto bg-[#242D34] text-white rounded-[16px] py-2.5 px-3.5 shadow-[0_10px_30px_rgba(0,0,0,0.85)] border border-white/15 flex flex-col items-center gap-2 select-none"
    >
      <div className="flex items-center justify-center gap-2 w-full">
        {tone === 'success' && (
          <div className="w-[18px] h-[18px] rounded-full bg-white flex items-center justify-center shrink-0">
            <Check size={12} strokeWidth={3} className="text-[#242D34]" />
          </div>
        )}
        {tone === 'error' && (
          <div className="w-[18px] h-[18px] rounded-full bg-rose-500 flex items-center justify-center shrink-0">
            <X size={12} strokeWidth={3} className="text-white" />
          </div>
        )}
        {tone === 'warning' && (
          <div className="w-[18px] h-[18px] rounded-full bg-[#FFC500] flex items-center justify-center shrink-0">
            <AlertTriangle size={11} strokeWidth={2.5} className="text-black" />
          </div>
        )}
        {tone === 'info' && (
          <div className="w-[18px] h-[18px] rounded-full bg-white flex items-center justify-center shrink-0">
            <Info size={12} strokeWidth={2.5} className="text-[#242D34]" />
          </div>
        )}
        {tone === 'bookmark_removed' && (
          <Bookmark size={17} strokeWidth={2} className="text-white shrink-0" />
        )}
        <span className="text-[12.5px] font-bold text-white leading-snug text-center">
          {text}
        </span>
      </div>
      {action && (
        <button
          type="button"
          onClick={() => {
            sonnerToast.dismiss(tId);
            action.onClick();
          }}
          className="w-full h-[28px] bg-[#3A444C] hover:bg-[#485560] active:scale-[0.98] transition-all text-white font-bold text-[11.5px] rounded-[8px] cursor-pointer border border-white/10 outline-none text-center"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

function showCustom(msg: string, tone: Tone, action?: YrToastAction) {
  sonnerToast.dismiss();
  return sonnerToast.custom((id) => renderToast(id, msg, tone, action), {
    duration: action ? 4000 : 2800,
  });
}

export const yrToast = {
  success: (msg: string, _desc?: string, action?: YrToastAction) =>
    showCustom(msg, 'success', action),
  error: (msg: string, _desc?: string) =>
    showCustom(msg, 'error'),
  warning: (msg: string, _desc?: string) =>
    showCustom(msg, 'warning'),
  info: (msg: string, _desc?: string, action?: YrToastAction) =>
    showCustom(msg, 'info', action),
  bookmark: (added: boolean, action?: YrToastAction) =>
    showCustom(
      added
        ? 'تمت إضافة المنشور إلى علاماتك المرجعية'
        : 'تمت إزالة المنشور من علاماتك المرجعية',
      added ? 'success' : 'bookmark_removed',
      added ? action : undefined
    ),
};
