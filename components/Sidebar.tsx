
import React from 'react';
import { FileText, Film, Music, Tag, Settings, Video, Captions, Zap } from 'lucide-react';
import { AppView } from '../types';

interface SidebarProps {
  currentView: AppView;
  onChangeView: (view: AppView) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ currentView, onChangeView }) => {
    const navItems = [
      { id: AppView.SRT_CONVERTER, icon: Captions, label: 'SRT Tool' },
      { id: AppView.SCRIPT, icon: FileText, label: 'Roteiro' },
      { id: AppView.SCENES, icon: Film, label: 'Cenas' },
      { id: AppView.MUSIC, icon: Music, label: 'Música' },
      { id: AppView.METADATA, icon: Tag, label: 'SEO' },
    ];
  
    return (
      <div className="w-20 bg-black h-screen flex flex-col items-center py-6 border-r border-white/10 z-10 flex-shrink-0">
        <div className="mb-8 text-white group cursor-pointer">
           <div className="relative w-10 h-10 border border-white/20 bg-[#0a0a0a] rounded-xl flex items-center justify-center transition-all duration-500 group-hover:scale-110 group-hover:-rotate-3 group-hover:border-white/50 group-hover:shadow-[0_0_15px_rgba(255,255,255,0.3)] overflow-hidden">
                {/* Efeito de brilho de fundo no hover na cor branca/cinza */}
                <div className="absolute inset-0 bg-gradient-to-tr from-white/20 to-gray-500/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                
                {/* SVG Animado da Letra A (Branco, desenhando do centro para fora) */}
                <svg viewBox="0 0 100 100" className="w-6 h-6 relative z-10 overflow-visible">
                  {/* Trilha fantasma */}
                  <path
                    d="M 50 15 L 25 85 M 50 15 L 75 85 M 50 60 L 35 60 M 50 60 L 65 60"
                    fill="none"
                    stroke="rgba(255,255,255,0.05)"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Linhas animadas principais partindo do centro (Branco) */}
                  <g 
                    fill="none" 
                    stroke="#ffffff" 
                    strokeWidth="8" 
                    strokeLinecap="round" 
                    strokeLinejoin="round" 
                    className="drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]"
                  >
                    {/* Perna Esquerda (Centro para baixo-esquerda) */}
                    <path d="M 50 15 L 25 85" pathLength="100" strokeDasharray="100" className="animate-draw" />
                    {/* Perna Direita (Centro para baixo-direita) */}
                    <path d="M 50 15 L 75 85" pathLength="100" strokeDasharray="100" className="animate-draw" />
                    {/* Barra Transversal Esquerda (Meio para fora-esquerda) */}
                    <path d="M 50 60 L 35 60" pathLength="100" strokeDasharray="100" className="animate-draw" />
                    {/* Barra Transversal Direita (Meio para fora-direita) */}
                    <path d="M 50 60 L 65 60" pathLength="100" strokeDasharray="100" className="animate-draw" />
                  </g>
                </svg>
           </div>
        </div>
  
        <nav className="flex flex-col w-full gap-3 overflow-y-auto scrollbar-hide">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onChangeView(item.id)}
              className={`flex flex-col items-center justify-center w-full py-4 transition-all relative group
                ${currentView === item.id ? 'text-white' : 'text-gray-600 hover:text-gray-300'}`}
            >
              <item.icon size={22} strokeWidth={currentView === item.id ? 2.5 : 2} className="transition-all duration-300 group-hover:scale-125 group-hover:animate-wiggle" />
              <span className="text-[9px] mt-1.5 font-bold uppercase tracking-widest text-center px-1 opacity-80">{item.label}</span>
              
              {currentView === item.id && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-8 bg-white rounded-r-full shadow-[0_0_10px_rgba(255,255,255,0.5)]" />
              )}
            </button>
          ))}
        </nav>
      </div>
    );
};

export default Sidebar;
