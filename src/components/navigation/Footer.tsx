import React from 'react';
import { useModal } from '../../context/ModalContext';

export const Footer: React.FC = () => {
  const { openAdminLogin } = useModal();

  return (
    <footer className="w-full border-t border-transparent bg-transparent text-[#A1A1AA] py-6 px-4 lg:px-8 text-center text-xs mt-auto transition-colors duration-300">
      <div className="max-w-7xl mx-auto flex flex-col items-center justify-center gap-2">
        <div className="flex items-center gap-2 font-bold text-sm text-white">
          <span>يمن ريتنج</span>
          <span className="text-[#71717A]">—</span>
          <span>Yemen Rating</span>
        </div>

        <p className="flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={openAdminLogin}
            className="transition-colors font-bold cursor-pointer inline-flex items-center px-1 text-sm select-none hover:text-[#F5C400] text-[#A1A1AA]"
            title="دخول الإدارة"
            aria-label="دخول الإدارة"
          >
            ©
          </button>
          <span>2026 يمن ريتنج — جميع الحقوق محفوظة</span>
        </p>
      </div>
    </footer>
  );
};
