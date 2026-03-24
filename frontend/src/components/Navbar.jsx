import React, { useState } from 'react';
import { Settings, Moon, Sun, Factory } from 'lucide-react';

export default function Navbar() {
  const [isDark, setIsDark] = useState(false);

  return (
    <nav className="sticky top-0 z-50 bg-primary text-secondary px-6 py-4 shadow-md flex justify-between items-center">
      <div className="flex items-center space-x-3">
        <Factory className="h-6 w-6 text-accent" />
        <span className="text-xl font-bold tracking-wide">AI Spec Analyzer</span>
      </div>
      <div className="flex items-center space-x-4">
        <button onClick={() => setIsDark(!isDark)} className="p-2 hover:bg-gray-700 rounded-full transition-colors">
          {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
        <button className="p-2 hover:bg-gray-700 rounded-full transition-colors">
          <Settings className="h-5 w-5" />
        </button>
      </div>
    </nav>
  );
}