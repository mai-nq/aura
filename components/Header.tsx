
import React from 'react';
import { Sparkles } from 'lucide-react';

interface HeaderProps {
  showOnMobile?: boolean;
}

const Header: React.FC<HeaderProps> = ({ showOnMobile = true }) => {
  return (
    <header className={`${showOnMobile ? 'flex' : 'hidden md:flex'} fixed top-0 left-0 right-0 h-12 items-center justify-between px-4 z-50 bg-white/95 backdrop-blur-md border-b border-slate-100`}>
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-violet-500 rounded-xl flex items-center justify-center shadow-sm">
          <Sparkles className="w-4 h-4 text-white" />
        </div>
        <span className="text-sm font-black text-slate-900 tracking-tight">Fino</span>
      </div>

      {/* Placeholder for sync status - will be added with PWA */}
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-emerald-400" title="Online" />
      </div>
    </header>
  );
};

export default Header;
