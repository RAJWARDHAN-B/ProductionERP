import { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import { companyBranding } from '../companyBranding';
import CompanyLogo from './CompanyLogo';
import { LogOut, ClipboardList, Activity, Package, ChevronRight, Wrench } from 'lucide-react';

import ProductionReportTab from './production/ProductionReportTab';
import ProductionOEETab from './production/ProductionOEETab';
import ProductionMaterialTab from './production/ProductionMaterialTab';
import ProductionSecOpsTab from './production/ProductionSecOpsTab';

export default function ProductionLayout({ session }) {
  const [activeTab, setActiveTab] = useState(() => {
    const saved = localStorage.getItem('mainActiveTab');
    return (saved && saved !== 'visual_inspection') ? saved : 'production';
  });

  useEffect(() => {
    localStorage.setItem('mainActiveTab', activeTab);
  }, [activeTab]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      
      {/* PROFESSIONAL NAVBAR */}
      <header className="bg-slate-900 shadow-lg border-b-4 border-indigo-600 z-20 no-print">
        <div className="max-w-full px-4 sm:px-6 py-3 flex justify-between items-center">
            
          <div className="flex items-center gap-4">
              <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700 shadow-inner">
                <CompanyLogo className="h-10 object-contain" fallbackClassName="text-white font-bold" />
              </div>
             <div>
               <h1 className="text-lg font-bold text-white tracking-wide leading-tight">Manufacturing Execution</h1>
               <p className="text-xs text-indigo-400 uppercase tracking-widest font-bold">{companyBranding.name}</p>
             </div>
          </div>

          <div className="flex space-x-6 items-center">
             <div className="hidden md:flex flex-col text-right">
               <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Production</span>
               <span className="text-sm text-slate-200 font-bold">{session?.user?.email}</span>
             </div>
             <button onClick={handleSignOut} className="bg-slate-800 hover:bg-red-600 transition-colors text-slate-200 px-4 py-2 rounded border border-slate-700 hover:border-red-600 flex items-center gap-2 text-sm font-bold shadow-sm">
                <LogOut size={16} /> <span className="hidden sm:inline">Sign Out</span>
             </button>
          </div>

        </div>
      </header>
      
      <div className="flex flex-1 overflow-hidden no-print">
        {/* SIDEBAR NAV */}
        <aside className="w-56 bg-slate-900 text-white flex-shrink-0 flex flex-col">
          <nav className="flex-1 py-4">
            <button
              onClick={() => setActiveTab('production')}
              className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${activeTab === 'production' ? 'bg-indigo-600 text-white border-r-4 border-indigo-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
            >
              <ClipboardList size={17} className="flex-shrink-0" />
              <span>Production Report</span>
              {activeTab === 'production' && <ChevronRight size={14} className="ml-auto flex-shrink-0" />}
            </button>
            <button
              onClick={() => setActiveTab('inspection')}
              className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${activeTab === 'inspection' ? 'bg-indigo-600 text-white border-r-4 border-indigo-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
            >
              <Wrench size={17} className="flex-shrink-0" />
              <span>Secondary Operations</span>
              {activeTab === 'inspection' && <ChevronRight size={14} className="ml-auto flex-shrink-0" />}
            </button>
            <button
              onClick={() => setActiveTab('oee')}
              className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${activeTab === 'oee' ? 'bg-indigo-600 text-white border-r-4 border-indigo-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
            >
              <Activity size={17} className="flex-shrink-0" />
              <span>OEE Report</span>
              {activeTab === 'oee' && <ChevronRight size={14} className="ml-auto flex-shrink-0" />}
            </button>
            <button
              onClick={() => setActiveTab('material')}
              className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${activeTab === 'material' ? 'bg-indigo-600 text-white border-r-4 border-indigo-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
            >
              <Package size={17} className="flex-shrink-0" />
              <span>Material Requests</span>
              {activeTab === 'material' && <ChevronRight size={14} className="ml-auto flex-shrink-0" />}
            </button>
          </nav>
          <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">
            v2.0 · Manufacturing
          </div>
        </aside>

        <main className="flex-1 overflow-hidden bg-slate-50 w-full h-full">
          {activeTab === 'production' && <ProductionReportTab session={session} />}
          {activeTab === 'oee' && <ProductionOEETab session={session} />}
          {activeTab === 'material' && <ProductionMaterialTab session={session} />}
          {activeTab === 'inspection' && (
            <div className="p-4 md:p-8 w-full max-w-4xl mx-auto h-full overflow-y-auto">
               <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="bg-indigo-700 px-6 py-4 border-b border-indigo-800 flex items-center gap-3">
                     <Wrench size={20} className="text-indigo-200" />
                     <h2 className="text-base font-extrabold text-white uppercase tracking-widest">Secondary Operations</h2>
                  </div>
                  <div className="p-6 md:p-8">
                     <ProductionSecOpsTab session={session} />
                  </div>
               </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
