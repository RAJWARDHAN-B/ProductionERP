import React, { useState, useEffect } from 'react';
import { LogOut, Plus, FileText, ClipboardList, Building, PackageSearch, ChevronRight } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { companyBranding } from '../companyBranding';
import CompanyLogo from './CompanyLogo';
import PurchaseOrdersTab from './purchase/PurchaseOrdersTab';
import PurchaseCreatePOTab from './purchase/PurchaseCreatePOTab';
import PurchaseGRNTab from './purchase/PurchaseGRNTab';
import PurchaseSuppliersTab from './purchase/PurchaseSuppliersTab';
import PurchaseItemsTab from './purchase/PurchaseItemsTab';

export default function PurchaseLayout({ session }) {
  const [activeTab, setActiveTab] = useState(() => localStorage.getItem('purchaseActiveTab') || 'orders');

  useEffect(() => {
    localStorage.setItem('purchaseActiveTab', activeTab);
  }, [activeTab]);
  
  // Master Data State
  const [suppliers, setSuppliers] = useState([]);
  const [supplierLoading, setSupplierLoading] = useState(false);

  // Items Master State
  const [items, setItems] = useState([]);
  const [itemLoading, setItemLoading] = useState(false);

  // POs State
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [poLoading, setPoLoading] = useState(true);

  // GRN State
  const [grnEntries, setGrnEntries] = useState([]);

  useEffect(() => {
    fetchSuppliers();
    fetchItems();
    fetchPurchaseOrders();
    fetchGrns();
  }, [activeTab]);

  const fetchSuppliers = async () => {
    setSupplierLoading(true);
    const { data, error } = await supabase.from('suppliers').select('*').order('name');
    if (!error && data) setSuppliers(data);
    setSupplierLoading(false);
  };

  const fetchItems = async () => {
    setItemLoading(true);
    const { data, error } = await supabase.from('items').select('*').order('item_name');
    if (!error && data) setItems(data);
    setItemLoading(false);
  };

  const fetchPurchaseOrders = async () => {
    setPoLoading(true);
    const { data, error } = await supabase
      .from('purchase_orders')
      .select('*, po_items(*)')
      .order('created_at', { ascending: false });
    if (!error && data) setPurchaseOrders(data);
    setPoLoading(false);
  };

  const fetchGrns = async () => {
    const { data, error } = await supabase
      .from('grn_entries')
      .select('*, purchase_orders(po_number)')
      .order('created_at', { ascending: false });
    if (!error && data) setGrnEntries(data);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <header className="bg-slate-900 shadow-lg border-b-4 border-cyan-600 z-20 no-print">
          <div className="max-w-full px-4 sm:px-6 py-3 flex justify-between items-center">
              <div className="flex items-center gap-4">
                  <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700">
                      <CompanyLogo className="h-10 object-contain" fallbackClassName="text-white font-bold" />
                  </div>
                  <div>
                      <h1 className="text-lg font-bold text-white tracking-wide leading-tight">Purchase Portal</h1>
                      <p className="text-xs text-cyan-400 uppercase tracking-widest font-bold">{companyBranding.name}</p>
                  </div>
              </div>
              <div className="flex items-center gap-4">
                  <div className="hidden md:flex flex-col text-right">
                      <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Purchase Team</span>
                      <span className="text-sm text-slate-200 font-bold">{session?.user?.email}</span>
                  </div>
                  <button onClick={handleSignOut} className="bg-slate-800 hover:bg-red-600 transition-colors text-slate-200 px-4 py-2 rounded border border-slate-700 hover:border-red-600 flex items-center gap-2 text-sm font-bold">
                      <LogOut size={16} /> Sign Out
                  </button>
              </div>
          </div>
      </header>

      <div className="flex flex-1 overflow-hidden no-print">
          <aside className="w-56 bg-slate-900 text-white flex-shrink-0 flex flex-col">
              <nav className="flex-1 py-4">
                  {[
                      { key: 'orders', label: 'Purchase Orders', icon: FileText },
                      { key: 'new_po', label: 'Create PO', icon: Plus },
                      { key: 'grn', label: 'GRN Entry', icon: ClipboardList },
                      { key: 'suppliers', label: 'Suppliers', icon: Building },
                      { key: 'items', label: 'Base Items Master', icon: PackageSearch },
                  ].map(t => {
                      const Icon = t.icon;
                      const active = activeTab === t.key;
                      return (
                          <button
                              key={t.key}
                              onClick={() => setActiveTab(t.key)}
                              className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${active ? 'bg-cyan-600 text-white border-r-4 border-cyan-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                          >
                              <Icon size={17} />
                              <span>{t.label}</span>
                              {active && <ChevronRight size={14} className="ml-auto" />}
                          </button>
                      );
                  })}
              </nav>
              <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">
                  v2.0 · Purchase Portal
              </div>
          </aside>

          <main className="flex-1 overflow-y-auto p-6 bg-slate-50">
            {activeTab === 'orders' && (
              <PurchaseOrdersTab 
                purchaseOrders={purchaseOrders} 
                poLoading={poLoading} 
                fetchPurchaseOrders={fetchPurchaseOrders} 
                session={session} 
                suppliers={suppliers} 
                items={items} 
              />
            )}
            {activeTab === 'new_po' && (
              <PurchaseCreatePOTab 
                suppliers={suppliers} 
                items={items} 
                purchaseOrders={purchaseOrders} 
                session={session} 
                setActiveTab={setActiveTab} 
              />
            )}
            {activeTab === 'grn' && (
              <PurchaseGRNTab 
                purchaseOrders={purchaseOrders} 
                grnEntries={grnEntries} 
                fetchGrns={fetchGrns} 
                fetchPurchaseOrders={fetchPurchaseOrders} 
                session={session} 
                setActiveTab={setActiveTab} 
              />
            )}
            {activeTab === 'suppliers' && (
              <PurchaseSuppliersTab 
                suppliers={suppliers} 
                fetchSuppliers={fetchSuppliers} 
                supplierLoading={supplierLoading} 
              />
            )}
            {activeTab === 'items' && (
              <PurchaseItemsTab 
                items={items} 
                fetchItems={fetchItems} 
                suppliers={suppliers} 
                itemLoading={itemLoading} 
              />
            )}
          </main>
      </div>
    </div>
  );
}
