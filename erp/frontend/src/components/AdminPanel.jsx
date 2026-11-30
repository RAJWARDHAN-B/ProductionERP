import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import CompanyLogo from './CompanyLogo';
import {
  LogOut,
  Users,
  UserCheck,
  ClipboardList,
  Factory,
  HelpCircle,
  Wrench,
  ChevronRight,
  BarChart2,
  TrendingUp,
  FileText,
  Building
} from 'lucide-react';

import AdminAnalyticsTab from './admin/AdminAnalyticsTab';
import AdminReportsTab from './admin/AdminReportsTab';
import AdminPoManagementTab from './admin/AdminPoManagementTab';
import AdminMachinesTab from './admin/AdminMachinesTab';
import AdminSimpleListTab from './admin/AdminSimpleListTab';
import AdminPartsTab from './admin/AdminPartsTab';
import AdminRemarksTab from './admin/AdminRemarksTab';
import AdminApprovalsTab from './admin/AdminApprovalsTab';
import AdminSuppliersTab from './admin/AdminSuppliersTab';

const TABS = [
  { id: 'analytics',  label: 'Analytics',        icon: TrendingUp },
  { id: 'reports',    label: 'Submissions',      icon: BarChart2 },
  { id: 'po',         label: 'Purchase Orders',  icon: FileText },
  { id: 'machines',   label: 'Machines',         icon: Factory },
  { id: 'parts',      label: 'Parts & Barcodes', icon: ClipboardList },
  { id: 'operators',  label: 'Operators',        icon: Users },
  { id: 'why',        label: 'Why Reasons',      icon: HelpCircle },
  { id: 'remarks',    label: 'Remarks',          icon: Wrench },
  { id: 'approvals',  label: 'User Access',      icon: UserCheck },
  { id: 'suppliers',  label: 'Suppliers',        icon: Building },
];

export default function AdminPanel({ session }) {
  const [activeTab, setActiveTab] = useState(() => localStorage.getItem('adminActiveTab') || 'analytics');

  useEffect(() => {
    localStorage.setItem('adminActiveTab', activeTab);
  }, [activeTab]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* TOP HEADER */}
      <header className="bg-slate-900 shadow-lg border-b-4 border-emerald-600 z-20">
        <div className="max-w-full px-4 sm:px-6 py-3 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700">
              <CompanyLogo className="h-10 object-contain" fallbackClassName="text-white font-bold" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-wide leading-tight">System Administration</h1>
              <p className="text-xs text-emerald-400 uppercase tracking-widest font-bold">Master Data Control Panel</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden md:flex flex-col text-right">
              <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Admin</span>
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
        {/* SIDEBAR NAV */}
        <aside className="w-56 bg-slate-900 text-white flex-shrink-0 flex flex-col">
          <nav className="flex-1 py-4">
            {TABS.map(tab => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left
                    ${active
                      ? 'bg-emerald-600 text-white border-r-4 border-emerald-300'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    }`}
                >
                  <Icon size={17} />
                  <span>{tab.label}</span>
                  {active && <ChevronRight size={14} className="ml-auto" />}
                </button>
              );
            })}
          </nav>
          <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">
            v2.0 · Admin Portal
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <main className="flex-1 overflow-y-auto p-6 bg-slate-50">
          {activeTab === 'analytics' && <AdminAnalyticsTab />}
          {activeTab === 'reports'   && <AdminReportsTab />}
          {activeTab === 'po'        && <AdminPoManagementTab />}
          {activeTab === 'machines'  && <AdminMachinesTab />}
          {activeTab === 'operators' && <AdminSimpleListTab table="operators" label="Operator" singLabel="Operator Name" />}
          {activeTab === 'parts'     && <AdminPartsTab />}
          {activeTab === 'why'       && <AdminSimpleListTab table="why_reasons" label="Why Reason" singLabel="Reason" valueField="value" />}
          {activeTab === 'remarks'   && <AdminRemarksTab />}
          {activeTab === 'approvals' && <AdminApprovalsTab />}
          {activeTab === 'suppliers' && <AdminSuppliersTab />}
        </main>
      </div>
    </div>
  );
}
