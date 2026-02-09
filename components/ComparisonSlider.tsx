
import React, { useState } from 'react';

interface ComparisonSliderProps {
  before: string;
  after: string;
}

const ComparisonSlider: React.FC<ComparisonSliderProps> = ({ before, after }) => {
  const [sliderPos, setSliderPos] = useState(50);
  const [isHovering, setIsHovering] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    setSliderPos(Math.min(Math.max(x, 0), 100));
  };

  return (
    <div 
      className="relative w-full aspect-square md:aspect-[4/3] rounded-xl overflow-hidden shadow-sm bg-[#111111] cursor-col-resize group animate-reveal"
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      {/* After Image */}
      <img 
        src={after} 
        alt="Modified" 
        className="absolute inset-0 w-full h-full object-contain"
      />

      {/* Before Image (Clipped) */}
      <div 
        className="absolute inset-0 w-full h-full overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
      >
        <img 
          src={before} 
          alt="Original" 
          className="absolute inset-0 w-full h-full object-contain bg-[#1a1a1a]"
        />
      </div>

      {/* Divider */}
      <div 
        className="absolute inset-y-0 w-[2px] bg-white shadow-xl pointer-events-none z-10"
        style={{ left: `${sliderPos}%` }}
      >
        <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 bg-white rounded-full shadow-2xl flex items-center justify-center transition-transform duration-300 border border-[#333333] ${isHovering ? 'scale-110' : 'scale-100'}`}>
          <div className="flex gap-1">
             <div className="w-1 h-1 bg-studio-accent rounded-full"></div>
             <div className="w-1 h-1 bg-studio-accent rounded-full"></div>
             <div className="w-1 h-1 bg-studio-accent rounded-full"></div>
          </div>
        </div>
      </div>

      {/* Tags */}
      <div className="absolute bottom-6 left-6 flex gap-2 pointer-events-none z-20">
        <div className="bg-[#111111]/90 backdrop-blur px-3 py-1.5 rounded-md text-[10px] font-bold text-white uppercase tracking-widest shadow-lg border border-[#333333]">
          Original Studio
        </div>
      </div>
      <div className="absolute bottom-6 right-6 flex gap-2 pointer-events-none z-20">
        <div className="bg-gradient-to-r from-studio-blue to-studio-purple backdrop-blur px-3 py-1.5 rounded-md text-[10px] font-bold text-white uppercase tracking-widest shadow-lg">
          Modified Variant
        </div>
      </div>
    </div>
  );
};

export default ComparisonSlider;
