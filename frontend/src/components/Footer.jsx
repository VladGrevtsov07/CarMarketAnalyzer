import React from 'react';

export default function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-500 mt-auto">
      <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="font-bold text-slate-700">
          Авто<span className="text-amber-500">Радар</span> — Система мониторинга и оценки рынка подержанных автомобилей
        </div>
        <div>
          Курсовой проект © 2026. Все права защищены.
        </div>
      </div>
    </footer>
  );
}
