import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import { fetchProductionReports } from '../apiClient';
import CompanyLogo from './CompanyLogo';
import {
  LogOut, Package, ClipboardList, Plus, Save, FileSpreadsheet,
  Edit2, Trash2, BarChart2, Users, ShoppingCart, ChevronRight
} from 'lucide-react';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

// ============================================================================
// MAIN LAYOUT
// ============================================================================
export default function DispatchLayout({ session }) {
  const [activeTab, setActiveTab] = useState(() => localStorage.getItem('dispatchActiveTab') || 'dashboard');

  useEffect(() => {
    localStorage.setItem('dispatchActiveTab', activeTab);
  }, [activeTab]);

  const handleSignOut = async () => { await supabase.auth.signOut(); };

  const tabs = [
    { id: 'dashboard', label: 'Dashboard',   icon: <BarChart2 size={15} /> },
    { id: 'customers', label: 'Customers',   icon: <Users size={15} /> },
    { id: 'orders',    label: 'Orders',      icon: <ShoppingCart size={15} /> },
    { id: 'wip',       label: 'WIP Sheet',   icon: <ClipboardList size={15} /> },
    { id: 'dispatch',  label: 'Dispatch',    icon: <Package size={15} /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <header className="bg-slate-900 shadow-lg border-b-4 border-purple-600 z-20 no-print">
        <div className="max-w-full px-4 sm:px-6 py-3 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700">
              <CompanyLogo className="h-10 object-contain" fallbackClassName="text-white font-bold" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-wide leading-tight">Dispatch &amp; Delivery Portal</h1>
              <p className="text-xs text-purple-400 uppercase tracking-widest font-bold">Dispatch Operations</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex flex-col text-right hidden md:flex">
              <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Dispatch</span>
              <span className="text-sm text-slate-200 font-bold">{session?.user?.email}</span>
            </div>
            <button
              onClick={handleSignOut}
              className="bg-slate-800 hover:bg-red-600 transition-colors text-slate-200 px-4 py-2 rounded border border-slate-700 hover:border-red-600 flex items-center gap-2 text-sm font-bold"
            >
              <LogOut size={16} /> <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden no-print">
        <aside className="w-56 bg-slate-900 text-white flex-shrink-0 flex flex-col">
          <nav className="flex-1 py-4">
            {tabs.map(tab => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${active ? 'bg-purple-600 text-white border-r-4 border-purple-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                >
                  <span className="flex-shrink-0">{tab.icon}</span>
                  <span>{tab.label}</span>
                  {active && <ChevronRight size={14} className="ml-auto flex-shrink-0" />}
                </button>
              );
            })}
          </nav>
          <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">
            v2.0 · Dispatch Portal
          </div>
        </aside>

        <main className="flex-1 overflow-y-auto p-6 bg-slate-50">
        <div className="max-w-7xl mx-auto space-y-6">
          {activeTab === 'dashboard' && <FinalOkDashboardTab />}
          {activeTab === 'customers' && <CustomersTab />}
          {activeTab === 'orders'    && <OrdersTab />}
          {activeTab === 'dispatch'  && <DispatchRecordsTab userId={session.user.id} />}
          {activeTab === 'wip'       && <WipSheetTab userId={session.user.id} />}
        </div>
        </main>
      </div>
    </div>
  );
}

// ============================================================================
// FINAL OK DASHBOARD TAB
// ============================================================================
function FinalOkDashboardTab() {
  const [finalOkData, setFinalOkData] = useState([]);
  const [dispatchData, setDispatchData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    setLoading(true);
    const [fokRes, dispRes] = await Promise.all([
      supabase.from('final_ok_records').select('*').order('date', { ascending: false }),
      supabase.from('dispatch_records').select('part_no, dispatched_qty, date').order('date', { ascending: false }),
    ]);
    if (fokRes.data) setFinalOkData(fokRes.data);
    if (dispRes.data) setDispatchData(dispRes.data);
    setLoading(false);
  };

  // Aggregate by part
  const partSummary = useMemo(() => {
    const map = {};
    finalOkData.forEach(r => {
      if (!map[r.part_no]) map[r.part_no] = { part_no: r.part_no, totalFinalOk: 0, dispatched: 0 };
      map[r.part_no].totalFinalOk += Number(r.qty);
    });
    dispatchData.forEach(r => {
      if (!map[r.part_no]) map[r.part_no] = { part_no: r.part_no, totalFinalOk: 0, dispatched: 0 };
      map[r.part_no].dispatched += Number(r.dispatched_qty || 0);
    });
    return Object.values(map).map(r => ({ ...r, available: Math.max(0, r.totalFinalOk - r.dispatched) }))
      .sort((a, b) => b.available - a.available);
  }, [finalOkData, dispatchData]);

  const totalFinalOk  = finalOkData.reduce((s, r) => s + Number(r.qty), 0);
  const totalDispatched = dispatchData.reduce((s, r) => s + Number(r.dispatched_qty || 0), 0);
  const totalAvailable  = partSummary.reduce((s, r) => s + r.available, 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-slate-800">Final OK Dashboard</h2>
        <p className="text-sm text-slate-500">Part-wise finished goods ready for dispatch</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: 'Total Final OK (Ever)', value: totalFinalOk, color: 'border-violet-500', textColor: 'text-violet-700', sub: 'All parts, all time' },
          { label: 'Total Dispatched',      value: totalDispatched, color: 'border-amber-500',  textColor: 'text-amber-700',  sub: 'All time dispatches' },
          { label: 'Available for Dispatch',value: totalAvailable,  color: 'border-emerald-500',textColor: 'text-emerald-700',sub: 'Ready now' },
        ].map(({ label, value, color, textColor, sub }) => (
          <div key={label} className={`bg-white rounded-xl p-5 shadow-sm border-l-4 ${color}`}>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">{label}</p>
            <p className={`text-3xl font-black ${textColor}`}>{value.toLocaleString()}</p>
            <p className="text-xs text-slate-400 mt-1">{sub}</p>
          </div>
        ))}
      </div>

      {/* Part-wise table */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-700 uppercase tracking-widest text-sm">Final OK by Part Number</h3>
          <span className="text-xs text-slate-400">{partSummary.length} parts</span>
        </div>
        {loading ? (
          <div className="p-8 text-center text-slate-500">Loading...</div>
        ) : partSummary.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Package size={48} className="mx-auto mb-3 text-slate-300" />
            <p className="font-semibold">No Final OK entries yet</p>
            <p className="text-sm mt-1">Go to <strong>Store → Pipeline Summary</strong> and use the "Move to Final OK" button</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-800 text-white text-xs uppercase font-bold">
                <tr>
                  <th className="px-5 py-3 text-left">Part No</th>
                  <th className="px-5 py-3 text-right text-violet-300">Final OK (Total)</th>
                  <th className="px-5 py-3 text-right text-amber-300">Dispatched</th>
                  <th className="px-5 py-3 text-right text-emerald-300">Available</th>
                  <th className="px-5 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {partSummary.map(r => (
                  <tr key={r.part_no} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-4 font-bold text-slate-900 font-mono">{r.part_no}</td>
                    <td className="px-5 py-4 text-right font-bold text-violet-700">{r.totalFinalOk.toLocaleString()}</td>
                    <td className="px-5 py-4 text-right font-bold text-amber-700">{r.dispatched.toLocaleString()}</td>
                    <td className="px-5 py-4 text-right">
                      <span className="text-xl font-black text-emerald-700">{r.available.toLocaleString()}</span>
                    </td>
                    <td className="px-5 py-4 text-center">
                      {r.available === 0
                        ? <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-500">All Dispatched</span>
                        : <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">Ready</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Final OK log */}
      {finalOkData.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-bold text-slate-700 uppercase tracking-widest text-sm">Recent Final OK Entries</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 text-left">Date</th>
                  <th className="px-5 py-3 text-left">Part No</th>
                  <th className="px-5 py-3 text-right text-violet-600">Qty</th>
                  <th className="px-5 py-3 text-left">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {finalOkData.slice(0, 20).map(r => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 text-slate-500 font-mono">{r.date}</td>
                    <td className="px-5 py-3 font-bold text-slate-800">{r.part_no}</td>
                    <td className="px-5 py-3 text-right font-black text-violet-700">{Number(r.qty).toLocaleString()}</td>
                    <td className="px-5 py-3 text-slate-400 text-xs">{r.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// CUSTOMERS TAB
// ============================================================================
function CustomersTab() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const blank = { name: '', contact: '', email: '', address: '', gstin: '' };
  const [form, setForm] = useState(blank);

  useEffect(() => { fetchCustomers(); }, []);

  const fetchCustomers = async () => {
    setLoading(true);
    const { data } = await supabase.from('customers').select('*').order('name');
    if (data) setCustomers(data);
    setLoading(false);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const payload = {
      name: form.name.trim(),
      contact: form.contact.trim() || null,
      email:   form.email.trim()   || null,
      address: form.address.trim() || null,
      gstin:   form.gstin.trim()   || null,
    };
    const res = editing
      ? await supabase.from('customers').update(payload).eq('id', editing.id)
      : await supabase.from('customers').insert([payload]);
    if (res.error) { alert(res.error.message); return; }
    setForm(blank); setEditing(null); setShowForm(false);
    fetchCustomers();
  };

  const handleEdit = (c) => {
    setEditing(c);
    setForm({ name: c.name, contact: c.contact || '', email: c.email || '', address: c.address || '', gstin: c.gstin || '' });
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this customer? Their orders will remain.')) return;
    await supabase.from('customers').delete().eq('id', id);
    fetchCustomers();
  };

  const ic = "w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium focus:ring-2 focus:ring-amber-400 outline-none";
  const lc = "block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1.5";

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800">Customers</h2>
          <p className="text-sm text-slate-500">Manage customer master data</p>
        </div>
        <button
          onClick={() => { setEditing(null); setForm(blank); setShowForm(s => !s); }}
          className="bg-amber-500 hover:bg-amber-600 text-slate-900 px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 shadow-sm transition-colors"
        >
          <Plus size={16}/> {showForm && !editing ? 'Cancel' : 'Add Customer'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <h3 className="font-bold text-slate-700 mb-4 uppercase tracking-widest text-sm border-b border-slate-100 pb-3">
            {editing ? 'Edit Customer' : 'New Customer'}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={lc}>Customer Name *</label>
              <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} required className={ic} placeholder="e.g. ABC Corporation" />
            </div>
            <div>
              <label className={lc}>Contact Number</label>
              <input value={form.contact} onChange={e => setForm({...form, contact: e.target.value})} className={ic} placeholder="+91 9876543210" />
            </div>
            <div>
              <label className={lc}>Email Address</label>
              <input type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} className={ic} placeholder="contact@company.com" />
            </div>
            <div>
              <label className={lc}>GSTIN</label>
              <input value={form.gstin} onChange={e => setForm({...form, gstin: e.target.value})} className={ic} placeholder="GST Number" />
            </div>
            <div className="md:col-span-2">
              <label className={lc}>Address</label>
              <input value={form.address} onChange={e => setForm({...form, address: e.target.value})} className={ic} placeholder="Complete address" />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-5 pt-4 border-t border-slate-100">
            <button type="button" onClick={() => { setShowForm(false); setEditing(null); setForm(blank); }}
              className="px-4 py-2 text-slate-600 bg-slate-100 hover:bg-slate-200 font-bold text-sm rounded-lg transition-colors">Cancel</button>
            <button type="submit" className="px-6 py-2 text-slate-900 bg-amber-500 hover:bg-amber-600 font-bold text-sm rounded-lg flex items-center gap-2 transition-colors">
              <Save size={16}/> {editing ? 'Update Customer' : 'Save Customer'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500">Loading...</div>
        ) : customers.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Users size={48} className="mx-auto mb-3 text-slate-300" />
            <p className="font-semibold">No customers yet</p>
            <p className="text-sm mt-1">Add your first customer using the button above</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-800 text-white text-xs uppercase font-bold">
                <tr>
                  <th className="px-5 py-3 text-left">Customer Name</th>
                  <th className="px-5 py-3 text-left">Contact</th>
                  <th className="px-5 py-3 text-left">Email</th>
                  <th className="px-5 py-3 text-left">GSTIN</th>
                  <th className="px-5 py-3 text-left">Address</th>
                  <th className="px-5 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map(c => (
                  <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-4 font-bold text-slate-900">{c.name}</td>
                    <td className="px-5 py-4 text-slate-600">{c.contact || '—'}</td>
                    <td className="px-5 py-4 text-slate-600 text-xs">{c.email || '—'}</td>
                    <td className="px-5 py-4 font-mono text-slate-500 text-xs">{c.gstin || '—'}</td>
                    <td className="px-5 py-4 text-slate-500 text-xs max-w-[200px] truncate">{c.address || '—'}</td>
                    <td className="px-5 py-4 text-center">
                      <div className="flex gap-2 justify-center">
                        <button onClick={() => handleEdit(c)} className="text-blue-600 hover:text-white hover:bg-blue-600 bg-blue-50 p-1.5 rounded transition-colors" title="Edit"><Edit2 size={14}/></button>
                        <button onClick={() => handleDelete(c.id)} className="text-red-500 hover:text-white hover:bg-red-500 bg-red-50 p-1.5 rounded transition-colors" title="Delete"><Trash2 size={14}/></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-5 py-2 text-xs text-slate-400 text-right border-t border-slate-100">{customers.length} customer(s) registered</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// ORDERS TAB
// ============================================================================
function OrdersTab() {
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [parts, setParts] = useState([]);
  const [finalOkData, setFinalOkData] = useState([]);
  const [dispatchData, setDispatchData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [filterCustomer, setFilterCustomer] = useState('');
  const blankForm = { customer_id: '', part_no: '', order_qty: '', order_date: new Date().toISOString().split('T')[0], remarks: '' };
  const [form, setForm] = useState(blankForm);

  useEffect(() => { fetchAllData(); }, []);

  const fetchAllData = async () => {
    setLoading(true);
    const [ordRes, custRes, partsRes, fokRes, dispRes] = await Promise.all([
      supabase.from('customer_orders').select('*, customers(name)').order('created_at', { ascending: false }),
      supabase.from('customers').select('id, name').order('name'),
      supabase.from('parts').select('part_no').order('part_no'),
      supabase.from('final_ok_records').select('part_no, qty'),
      supabase.from('dispatch_records').select('part_no, dispatched_qty'),
    ]);
    if (ordRes.data)   setOrders(ordRes.data);
    if (custRes.data)  setCustomers(custRes.data);
    if (partsRes.data) setParts(partsRes.data.map(p => p.part_no));
    if (fokRes.data)   setFinalOkData(fokRes.data);
    if (dispRes.data)  setDispatchData(dispRes.data);
    setLoading(false);
  };

  const getFinalOkAvailable = (partNo) => {
    const fok  = finalOkData.filter(r => r.part_no === partNo).reduce((s, r) => s + Number(r.qty), 0);
    const disp = dispatchData.filter(r => r.part_no === partNo).reduce((s, r) => s + Number(r.dispatched_qty || 0), 0);
    return Math.max(0, fok - disp);
  };

  const getTotalDispatched = (partNo) =>
    dispatchData.filter(r => r.part_no === partNo).reduce((s, r) => s + Number(r.dispatched_qty || 0), 0);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.customer_id || !form.part_no || !form.order_qty) return alert('Fill in all required fields.');
    const { error } = await supabase.from('customer_orders').insert([{
      customer_id: form.customer_id,
      part_no:     form.part_no,
      order_qty:   parseInt(form.order_qty),
      order_date:  form.order_date || null,
      remarks:     form.remarks || null,
    }]);
    if (error) { alert(error.message); return; }
    setForm(blankForm); setShowForm(false);
    fetchAllData();
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this order?')) return;
    await supabase.from('customer_orders').delete().eq('id', id);
    fetchAllData();
  };

  // Part-wise summary
  const partSummary = useMemo(() => {
    const map = {};
    orders.forEach(o => {
      if (!map[o.part_no]) map[o.part_no] = { part_no: o.part_no, order_qty: 0, customerNames: new Set() };
      map[o.part_no].order_qty += Number(o.order_qty || 0);
      if (o.customers?.name) map[o.part_no].customerNames.add(o.customers.name);
    });
    return Object.values(map).map(r => {
      const finalOk   = getFinalOkAvailable(r.part_no);
      const dispatched = getTotalDispatched(r.part_no);
      const remaining  = Math.max(0, r.order_qty - dispatched);
      return { ...r, customerNames: [...r.customerNames], finalOk, dispatched, remaining };
    }).sort((a, b) => a.part_no.localeCompare(b.part_no));
  }, [orders, finalOkData, dispatchData]);

  const filteredOrders = filterCustomer ? orders.filter(o => o.customer_id === filterCustomer) : orders;

  const ic = "w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium focus:ring-2 focus:ring-amber-400 outline-none";
  const lc = "block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1.5";

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800">Customer Orders</h2>
          <p className="text-sm text-slate-500">Track orders and dispatch fulfillment by part</p>
        </div>
        <button onClick={() => setShowForm(s => !s)}
          className="bg-amber-500 hover:bg-amber-600 text-slate-900 px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 shadow-sm transition-colors">
          <Plus size={16}/> {showForm ? 'Cancel' : 'New Order'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <h3 className="font-bold text-slate-700 mb-4 uppercase tracking-widest text-sm border-b border-slate-100 pb-3">New Customer Order</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={lc}>Customer *</label>
              <select value={form.customer_id} onChange={e => setForm({...form, customer_id: e.target.value})} required className={ic}>
                <option value="">Select Customer</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className={lc}>Part Number *</label>
              <input list="order-parts-list" value={form.part_no} onChange={e => setForm({...form, part_no: e.target.value})} required className={ic} placeholder="Enter or select part no" />
              <datalist id="order-parts-list">{parts.map(p => <option key={p} value={p}/>)}</datalist>
            </div>
            <div>
              <label className={lc}>Order Quantity *</label>
              <input type="number" min="1" value={form.order_qty} onChange={e => setForm({...form, order_qty: e.target.value})} required className={ic} placeholder="e.g. 5000" />
            </div>
            <div>
              <label className={lc}>Order Date</label>
              <input type="date" value={form.order_date} onChange={e => setForm({...form, order_date: e.target.value})} className={ic} />
            </div>
            <div className="md:col-span-2">
              <label className={lc}>Remarks</label>
              <input value={form.remarks} onChange={e => setForm({...form, remarks: e.target.value})} className={ic} placeholder="Any additional notes..." />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-5 pt-4 border-t border-slate-100">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-slate-600 bg-slate-100 hover:bg-slate-200 font-bold text-sm rounded-lg">Cancel</button>
            <button type="submit" className="px-6 py-2 text-slate-900 bg-amber-500 hover:bg-amber-600 font-bold text-sm rounded-lg flex items-center gap-2">
              <Save size={16}/> Save Order
            </button>
          </div>
        </form>
      )}

      {/* Part-wise Fulfillment Summary */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-bold text-slate-700 uppercase tracking-widest text-sm">Order Fulfillment Summary (by Part)</h3>
          <p className="text-xs text-slate-400 mt-0.5">Final OK available vs Dispatched vs Ordered quantity</p>
        </div>
        {loading ? (
          <div className="p-8 text-center text-slate-500">Loading...</div>
        ) : partSummary.length === 0 ? (
          <div className="p-8 text-center text-slate-400 italic">No orders placed yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-800 text-white text-xs uppercase font-bold">
                <tr>
                  <th className="px-5 py-3 text-left">Part No</th>
                  <th className="px-5 py-3 text-left">Customers</th>
                  <th className="px-5 py-3 text-right text-violet-300">Final OK Available</th>
                  <th className="px-5 py-3 text-right text-amber-300">Dispatched</th>
                  <th className="px-5 py-3 text-right text-blue-300">Order Qty</th>
                  <th className="px-5 py-3 text-right text-red-300">Remaining to Dispatch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {partSummary.map(r => (
                  <tr key={r.part_no} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3.5 font-bold text-slate-900 font-mono">{r.part_no}</td>
                    <td className="px-5 py-3.5 text-slate-500 text-xs">{r.customerNames.join(', ') || '—'}</td>
                    <td className="px-5 py-3.5 text-right font-bold text-violet-700">{r.finalOk.toLocaleString()}</td>
                    <td className="px-5 py-3.5 text-right font-bold text-amber-700">{r.dispatched.toLocaleString()}</td>
                    <td className="px-5 py-3.5 text-right font-black text-blue-700 text-base">{r.order_qty.toLocaleString()}</td>
                    <td className="px-5 py-3.5 text-right">
                      <span className={`font-black text-base ${r.remaining <= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {r.remaining <= 0 ? '✓ Fulfilled' : r.remaining.toLocaleString()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Individual orders list */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-4 flex-wrap">
          <h3 className="font-bold text-slate-700 uppercase tracking-widest text-sm">All Orders</h3>
          <select value={filterCustomer} onChange={e => setFilterCustomer(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm text-slate-700 bg-slate-50 focus:ring-2 focus:ring-amber-400 outline-none">
            <option value="">All Customers</option>
            {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <span className="text-xs text-slate-400">{filteredOrders.length} order(s)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase font-bold border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 text-left">Customer</th>
                <th className="px-5 py-3 text-left">Part No</th>
                <th className="px-5 py-3 text-right">Order Qty</th>
                <th className="px-5 py-3 text-left">Order Date</th>
                <th className="px-5 py-3 text-left">Remarks</th>
                <th className="px-5 py-3 text-center">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-400 italic">No orders found.</td></tr>
              ) : filteredOrders.map(o => (
                <tr key={o.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-5 py-3.5 font-medium text-slate-800">{o.customers?.name || '—'}</td>
                  <td className="px-5 py-3.5 font-bold text-slate-900 font-mono">{o.part_no}</td>
                  <td className="px-5 py-3.5 text-right font-black text-slate-800">{Number(o.order_qty).toLocaleString()}</td>
                  <td className="px-5 py-3.5 text-slate-500">{o.order_date || '—'}</td>
                  <td className="px-5 py-3.5 text-slate-400 text-xs">{o.remarks || '—'}</td>
                  <td className="px-5 py-3.5 text-center">
                    <button onClick={() => handleDelete(o.id)} className="text-red-400 hover:text-red-600 p-1 rounded hover:bg-red-50 transition-colors">
                      <Trash2 size={15}/>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// DISPATCH RECORDS TAB (unchanged logic, kept as-is)
// ============================================================================
function DispatchRecordsTab({ userId }) {
  const [records, setRecords] = useState([]);
  const [parts, setParts] = useState([]);
  const [dateFilter, setDateFilter] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ part_no: '', challan_no: '', party_name: '', schedule_qty: '', dispatched_qty: '', remarks: '' });

  useEffect(() => { fetchParts(); fetchRecords(); }, [dateFilter]);

  const fetchParts = async () => {
    const { data } = await supabase.from('parts').select('part_no').order('part_no');
    if (data) setParts(data.map(p => p.part_no));
  };

  const fetchRecords = async () => {
    setLoading(true);
    const { data } = await supabase.from('dispatch_records').select('*').eq('date', dateFilter).order('created_at', { ascending: false });
    if (data) setRecords(data);
    setLoading(false);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.part_no) return alert('Select a part number');
    const payload = {
      date: dateFilter,
      part_no: form.part_no,
      challan_no: form.challan_no,
      party_name: form.party_name,
      schedule_qty: parseInt(form.schedule_qty) || 0,
      dispatched_qty: parseInt(form.dispatched_qty) || 0,
      remarks: form.remarks,
      user_id: userId
    };
    const { error } = await supabase.from('dispatch_records').insert([payload]);
    if (error) { alert(error.message); } else {
      setForm({ part_no: '', challan_no: '', party_name: '', schedule_qty: '', dispatched_qty: '', remarks: '' });
      setShowForm(false); fetchRecords();
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete dispatch record?')) return;
    await supabase.from('dispatch_records').delete().eq('id', id);
    fetchRecords();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4 items-start sm:items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800">Dispatch Details</h2>
          <p className="text-sm text-slate-500">Record challans and dispatched quantities</p>
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} className="border border-slate-300 rounded px-3 py-2 text-sm font-bold text-slate-700 bg-slate-50" />
          <button onClick={() => setShowForm(!showForm)} className="bg-amber-500 hover:bg-amber-600 text-slate-900 px-4 py-2 rounded font-bold text-sm flex items-center gap-2 shadow-sm transition-colors">
            <Plus size={16}/> New Dispatch
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1">Part No *</label>
            <input list="dispatch-parts" value={form.part_no} onChange={e => setForm({...form, part_no: e.target.value})} className="w-full border border-slate-300 rounded p-2 text-sm" required />
            <datalist id="dispatch-parts">{parts.map(p => <option key={p} value={p}/>)}</datalist>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1">Party Name</label>
            <input value={form.party_name} onChange={e => setForm({...form, party_name: e.target.value})} className="w-full border border-slate-300 rounded p-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1">Challan No</label>
            <input value={form.challan_no} onChange={e => setForm({...form, challan_no: e.target.value})} className="w-full border border-slate-300 rounded p-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1">Schedule Qty</label>
            <input type="number" value={form.schedule_qty} onChange={e => setForm({...form, schedule_qty: e.target.value})} className="w-full border border-slate-300 rounded p-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1">Dispatched Qty *</label>
            <input type="number" value={form.dispatched_qty} onChange={e => setForm({...form, dispatched_qty: e.target.value})} className="w-full border border-slate-300 rounded p-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1">Remarks</label>
            <input value={form.remarks} onChange={e => setForm({...form, remarks: e.target.value})} className="w-full border border-slate-300 rounded p-2 text-sm" />
          </div>
          <div className="md:col-span-3 flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-slate-600 bg-slate-100 font-bold text-sm rounded">Cancel</button>
            <button type="submit" className="px-6 py-2 text-slate-900 bg-amber-500 font-bold text-sm rounded flex items-center gap-2"><Save size={16}/> Save Entry</button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? <div className="p-8 text-center text-slate-500">Loading...</div> :
         records.length === 0 ? <div className="p-8 text-center text-slate-500 italic">No dispatch records for this date.</div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Part No</th>
                  <th className="px-4 py-3">Party Name</th>
                  <th className="px-4 py-3">Challan No</th>
                  <th className="px-4 py-3 text-right">Schedule</th>
                  <th className="px-4 py-3 text-right text-emerald-600">Dispatched</th>
                  <th className="px-4 py-3 text-right text-amber-600">Balance</th>
                  <th className="px-4 py-3">Remarks</th>
                  <th className="px-4 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map(r => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-slate-800">{r.part_no}</td>
                    <td className="px-4 py-3 text-slate-700">{r.party_name || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{r.challan_no || '—'}</td>
                    <td className="px-4 py-3 text-right font-medium">{r.schedule_qty || 0}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-600">{r.dispatched_qty || 0}</td>
                    <td className="px-4 py-3 text-right font-bold text-amber-600">{r.despatch_balance}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{r.remarks || '—'}</td>
                    <td className="px-4 py-3 text-center">
                      <button onClick={() => handleDelete(r.id)} className="text-red-400 hover:text-red-600"><Trash2 size={16}/></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// WIP SHEET TAB (existing, unchanged)
// ============================================================================
function WipSheetTab({ userId }) {
  const [dateFilter, setDateFilter] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(true);
  const [wipData, setWipData] = useState([]);
  const [partsMap, setPartsMap] = useState({});
  const [savingOpenBal, setSavingOpenBal] = useState(null);

  useEffect(() => { fetchWipData(); }, [dateFilter]);

  const fetchWipData = async () => {
    setLoading(true);
    const { data: partsData } = await supabase.from('parts').select('part_no, gross_weight, part_name, items(item_name)');
    const pMap = {};
    if (partsData) {
      partsData.forEach(p => {
        pMap[p.part_no] = { grossWeight: p.gross_weight || 0, materialName: p.items?.item_name || p.part_name || 'Unknown' };
      });
      setPartsMap(pMap);
    }
    let prodData;
    try {
      prodData = await fetchProductionReports({ date: dateFilter });
    } catch (error) {
      console.error('Failed to load production reports for WIP dashboard:', error);
      alert(`Failed to load production reports for WIP dashboard: ${error.message}`);
      setLoading(false);
      return;
    }
    const { data: secData }     = await supabase.from('inspection_secondary_reports').select('sec_part_no, sec_operation_type, sec_prod_qty').eq('date', dateFilter).not('sec_part_no', 'is', null);
    const { data: dispData }    = await supabase.from('dispatch_records').select('part_no, schedule_qty, dispatched_qty').eq('date', dateFilter);
    const { data: openBalData } = await supabase.from('wip_opening_balance').select('part_no, opening_balance').eq('date', dateFilter);

    const agg = {};
    const initPart = (pNo) => {
      if (!agg[pNo]) agg[pNo] = { part_no: pNo, opening_balance: 0, production: 0, rejection: 0, secOps: {}, schedule: 0, dispatched: 0 };
    };
    if (openBalData) openBalData.forEach(o => { initPart(o.part_no); agg[o.part_no].opening_balance = o.opening_balance; });
    if (prodData)    prodData.forEach(p => { initPart(p.part_no); agg[p.part_no].production += (p.actual_production || 0); agg[p.part_no].rejection += (p.rejection || 0); });
    if (dispData)    dispData.forEach(d => { initPart(d.part_no); agg[d.part_no].schedule += (d.schedule_qty || 0); agg[d.part_no].dispatched += (d.dispatched_qty || 0); });
    if (secData) {
      secData.forEach(s => {
        const pNo = s.sec_part_no;
        if (pNo) {
          initPart(pNo);
          const opType = (s.sec_operation_type || 'Other').toUpperCase();
          agg[pNo].secOps[opType] = (agg[pNo].secOps[opType] || 0) + (s.sec_prod_qty || 0);
        }
      });
    }

    const rows = Object.values(agg).map(row => {
      const totalOk = row.production;
      const despatchBal = row.schedule - row.dispatched;
      const pInfo = pMap[row.part_no] || { grossWeight: 0, materialName: 'Unknown' };
      const materialBalPcs = row.opening_balance + totalOk - row.dispatched;
      const materialBalKg  = (materialBalPcs * pInfo.grossWeight) / 1000;
      return { ...row, totalOk, despatchBal, materialBalKg, materialName: pInfo.materialName };
    }).sort((a, b) => a.part_no.localeCompare(b.part_no));

    setWipData(rows);
    setLoading(false);
  };

  const updateOpeningBalance = async (part_no, val) => {
    const num = parseInt(val) || 0;
    setSavingOpenBal(part_no);
    const { data: existing } = await supabase.from('wip_opening_balance').select('id').eq('date', dateFilter).eq('part_no', part_no).maybeSingle();
    if (existing) {
      await supabase.from('wip_opening_balance').update({ opening_balance: num }).eq('id', existing.id);
    } else {
      await supabase.from('wip_opening_balance').insert([{ date: dateFilter, part_no, opening_balance: num, user_id: userId }]);
    }
    setWipData(prev => prev.map(r => r.part_no === part_no ? {...r, opening_balance: num} : r));
    setSavingOpenBal(null);
  };

  const exportExcel = async () => {
    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('WIP ' + dateFilter);
      ws.mergeCells('A1:B1'); ws.getCell('A1').value = 'GABRIL INDUSTRIES PVT. LTD.'; ws.getCell('A1').font = {bold: true, size: 14};
      ws.mergeCells('A2:B2'); ws.getCell('A2').value = 'WORK IN PROGRESS REPORT'; ws.getCell('A2').font = {bold: true};
      ws.getCell('C2').value = `Date: ${dateFilter.split('-').reverse().join('.')}`;
      ws.addRow([]);
      const headerRow = ws.addRow(['SR NO', 'PART NO', 'MATERIAL GRADE', 'OPENING BAL', 'PRODUCTION', 'SEC OPS', 'TOTAL OK', 'SCHEDULE', 'DISPATCHED', 'DESPATCH BAL', 'MAT BAL (KG)']);
      headerRow.font = { bold: true };
      headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      wipData.forEach((row, idx) => {
        const secOpsStr = Object.entries(row.secOps).map(([k,v]) => `${k}:${v}`).join(', ');
        ws.addRow([idx + 1, row.part_no, row.materialName, row.opening_balance, row.production, secOpsStr, row.totalOk, row.schedule, row.dispatched, row.despatchBal, row.materialBalKg.toFixed(2)]);
      });
      ws.columns = [{ width: 8 }, { width: 18 }, { width: 25 }, { width: 12 }, { width: 12 }, { width: 20 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 15 }, { width: 15 }];
      const buffer = await wb.xlsx.writeBuffer();
      saveAs(new Blob([buffer]), `WIP_Report_${dateFilter}.xlsx`);
    } catch (err) { alert('Export failed: ' + err.message); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4 items-start sm:items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800">Work In Progress (WIP)</h2>
          <p className="text-sm text-slate-500">Auto-aggregated production &amp; dispatch balances</p>
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} className="border border-slate-300 rounded px-3 py-2 text-sm font-bold text-slate-700 bg-slate-50" />
          <button onClick={exportExcel} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded font-bold text-sm flex items-center gap-2 shadow-sm transition-colors">
            <FileSpreadsheet size={16}/> Export WIP
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? <div className="p-8 text-center text-slate-500">Aggregating WIP Data...</div> :
         wipData.length === 0 ? <div className="p-8 text-center text-slate-500 italic">No activity recorded for this date.</div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="bg-slate-800 text-white text-xs uppercase font-bold">
                <tr>
                  <th className="px-3 py-3 rounded-tl-lg">Sr</th>
                  <th className="px-3 py-3">Part No</th>
                  <th className="px-3 py-3">Material Grade</th>
                  <th className="px-3 py-3 bg-slate-700">Opening Bal</th>
                  <th className="px-3 py-3 text-emerald-400">Production</th>
                  <th className="px-3 py-3 text-blue-400">Sec Ops</th>
                  <th className="px-3 py-3 text-emerald-400">Total OK</th>
                  <th className="px-3 py-3 text-amber-400">Schedule</th>
                  <th className="px-3 py-3 text-amber-400">Dispatched</th>
                  <th className="px-3 py-3 text-amber-400">Despatch Bal</th>
                  <th className="px-3 py-3 text-indigo-400 rounded-tr-lg">Mat Bal (KG)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {wipData.map((r, idx) => (
                  <tr key={r.part_no} className="hover:bg-slate-50">
                    <td className="px-3 py-3 text-slate-400 font-bold">{idx + 1}</td>
                    <td className="px-3 py-3 font-bold text-slate-900">{r.part_no}</td>
                    <td className="px-3 py-3 text-slate-600 truncate max-w-[150px]">{r.materialName}</td>
                    <td className="px-3 py-2 bg-slate-50 border-r border-l border-slate-100">
                      <input
                        type="number"
                        defaultValue={r.opening_balance}
                        onBlur={(e) => updateOpeningBalance(r.part_no, e.target.value)}
                        className="w-20 px-2 py-1 text-right border border-slate-300 rounded font-bold text-slate-700 focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                      />
                      {savingOpenBal === r.part_no && <span className="text-[10px] text-amber-600 ml-2 animate-pulse">Saving...</span>}
                    </td>
                    <td className="px-3 py-3 text-right font-black text-emerald-700">{r.production}</td>
                    <td className="px-3 py-3 text-xs text-blue-700">
                      {Object.entries(r.secOps).map(([op, qty]) => (
                        <span key={op} className="bg-blue-50 border border-blue-100 rounded px-1.5 py-0.5 mr-1 inline-block">{op}: <b>{qty}</b></span>
                      ))}
                      {Object.keys(r.secOps).length === 0 && <span className="text-slate-400 italic">None</span>}
                    </td>
                    <td className="px-3 py-3 text-right font-black text-emerald-700">{r.totalOk}</td>
                    <td className="px-3 py-3 text-right font-bold text-amber-700">{r.schedule}</td>
                    <td className="px-3 py-3 text-right font-bold text-amber-700">{r.dispatched}</td>
                    <td className="px-3 py-3 text-right font-black text-slate-800">{r.despatchBal}</td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-indigo-700">{r.materialBalKg.toFixed(2)} kg</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
