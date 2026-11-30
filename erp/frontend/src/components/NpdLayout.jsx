import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import { companyBranding } from '../companyBranding';
import CompanyLogo from './CompanyLogo';
import { 
  LogOut, 
  MessageSquare, 
  BarChart2, 
  ChevronRight
} from 'lucide-react';

import NpdRemarksTab from './npd/NpdRemarksTab';
import NpdGanttTab from './npd/NpdGanttTab';

export default function NpdLayout({ session }) {
  const [activeTab, setActiveTab] = useState(() => localStorage.getItem('npdActiveTab') || 'remarks');
  const [npdData, setNpdData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    localStorage.setItem('npdActiveTab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    fetchNpdData();
  }, []);

  const fetchNpdData = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('npd_remarks')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) {
      console.error('Error fetching NPD data:', error);
    } else {
      setNpdData(data || []);
    }
    setLoading(false);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <header className="bg-slate-900 shadow-lg border-b-4 border-orange-600 z-20">
        <div className="max-w-full px-4 sm:px-6 py-3 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700">
              <CompanyLogo className="h-10 object-contain" fallbackClassName="text-white font-bold" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-wide leading-tight">{companyBranding.name} MES</h1>
              <p className="text-xs text-orange-400 uppercase tracking-widest font-bold">New Part Development</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="hidden md:flex flex-col text-right">
              <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Role</span>
              <span className="text-sm text-slate-200 font-bold">{session?.user?.email}</span>
            </div>
            <button 
              onClick={handleSignOut}
              className="bg-slate-800 hover:bg-red-600 transition-colors text-slate-200 px-4 py-2 rounded border border-slate-700 hover:border-red-600 flex items-center gap-2 text-sm font-bold"
            >
              <LogOut size={16} /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-56 bg-slate-900 text-white flex-shrink-0 flex flex-col">
          <nav className="flex-1 py-4">
            <button 
              onClick={() => setActiveTab('remarks')}
              className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${activeTab === 'remarks' ? 'bg-orange-600 text-white border-r-4 border-orange-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
            >
              <MessageSquare size={17} />
              <span>Meeting Remarks</span>
              {activeTab === 'remarks' && <ChevronRight size={14} className="ml-auto" />}
            </button>
            <button 
              onClick={() => setActiveTab('gantt')}
              className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${activeTab === 'gantt' ? 'bg-orange-600 text-white border-r-4 border-orange-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
            >
              <BarChart2 size={17} />
              <span>Gantt Chart</span>
              {activeTab === 'gantt' && <ChevronRight size={14} className="ml-auto" />}
            </button>
          </nav>
          <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">
            v2.0 · NPD Portal
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-6 bg-slate-50">
          {activeTab === 'remarks' && (
            <NpdRemarksTab npdData={npdData} loading={loading} fetchNpdData={fetchNpdData} />
          )}

          {activeTab === 'gantt' && (
            <NpdGanttTab npdData={npdData} onUpdate={fetchNpdData} />
          )}
        </main>
      </div>
    </div>
  );
}
