import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { isCompanyAdmin } from '../../companyAccess';
import { AlertCircle, Clock, Check, X, UserCheck, Trash2 } from 'lucide-react';
import { Badge, EmptyState } from './adminComponents';

export default function AdminApprovalsTab() {
  const [approvals, setApprovals] = useState([]);
  const [selectedRoles, setSelectedRoles] = useState({});

  useEffect(() => { fetchApprovals(); }, []);

  const fetchApprovals = async () => {
    const { data } = await supabase.from('user_approvals').select('*').order('created_at', { ascending: false });
    if (data) setApprovals(data);
  };

  const setStatus = async (id, approved, role = 'production') => {
    if (approved) {
      await supabase.from('user_approvals').update({ is_approved: true, role }).eq('id', id);
    } else {
      if (!window.confirm('Reject and remove this request?')) return;
      await supabase.from('user_approvals').delete().eq('id', id);
    }
    fetchApprovals();
  };

  const updateChatId = async (id, chatId) => {
    await supabase.from('user_approvals').update({ telegram_chat_id: chatId }).eq('id', id);
    fetchApprovals();
  };

  const pending = approvals.filter(a => !a.is_approved);
  const approved = approvals.filter(a => a.is_approved);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-800">User Approvals</h2>
        <p className="text-sm text-slate-500">Manage operator access requests and approved personnel.</p>
      </div>

      {/* Pending */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-amber-50 border-b border-amber-100 px-6 py-4 flex items-center gap-2">
          <AlertCircle size={18} className="text-amber-600" />
          <h3 className="font-extrabold text-amber-800 uppercase tracking-widest text-sm">Pending Requests</h3>
          <Badge variant="amber">{pending.length}</Badge>
        </div>
        {pending.length === 0 ? (
          <EmptyState message="No pending approval requests." />
        ) : (
          <div className="divide-y divide-slate-100">
            {pending.map(app => (
              <div key={app.id} className="flex items-center justify-between px-6 py-4 hover:bg-slate-50">
                <div>
                  <div className="text-sm font-bold text-slate-900">{app.email}</div>
                  <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                    <Clock size={11} /> Requested: {new Date(app.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                  </div>
                </div>
                <div className="flex gap-2 items-center">
                  <select 
                    title="Select Portal Access Role"
                    className="border border-slate-300 rounded px-2 py-1 text-xs font-bold text-slate-700 focus:outline-emerald-500 bg-slate-50"
                    value={selectedRoles[app.id] || 'production'}
                    onChange={(e) => setSelectedRoles(prev => ({...prev, [app.id]: e.target.value}))}
                  >
                     <option value="production">Production</option>
                     <option value="material">Material Requests</option>
                     <option value="purchase">Purchase</option>
                     <option value="accounts">Accounts</option>
                     <option value="store">Store</option>
                     <option value="quality">Quality</option>
                     <option value="hr">HR</option>
                     <option value="dispatch">Dispatch</option>
                     <option value="npd">NPD Dashboard</option>
                  </select>

                  <button onClick={() => setStatus(app.id, true, selectedRoles[app.id] || 'production')} className="flex items-center gap-1.5 px-3 py-1.5 text-emerald-700 bg-emerald-100 hover:bg-emerald-600 hover:text-white rounded-md text-xs font-bold transition-colors">
                    <Check size={13} /> Approve
                  </button>
                  <button onClick={() => setStatus(app.id, false)} className="flex items-center gap-1.5 px-3 py-1.5 text-red-600 bg-red-50 hover:bg-red-500 hover:text-white rounded-md text-xs font-bold transition-colors">
                    <X size={13} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Approved */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-emerald-50 border-b border-emerald-100 px-6 py-4 flex items-center gap-2">
          <UserCheck size={18} className="text-emerald-600" />
          <h3 className="font-extrabold text-emerald-800 uppercase tracking-widest text-sm">Approved Personnel</h3>
          <Badge variant="green">{approved.length}</Badge>
        </div>
        {approved.length === 0 ? (
          <EmptyState message="No approved users yet." />
        ) : (
          <div className="divide-y divide-slate-100">
            {approved.map(app => (
              <div key={app.id} className="flex items-center justify-between px-6 py-3 hover:bg-slate-50">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center">
                    <UserCheck size={14} className="text-emerald-600" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-800">{app.email}</div>
                    <div className="text-xs text-slate-400">
                      {new Date(app.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })} 
                      <span className="mx-2">•</span> 
                      <Badge variant="blue">{app.role || 'production'}</Badge>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Telegram ID:</span>
                      <input 
                        type="text" 
                        placeholder="Chat ID" 
                        className="border border-slate-200 rounded px-1.5 py-0.5 text-xs focus:ring-1 focus:ring-emerald-400 outline-none w-32"
                        defaultValue={app.telegram_chat_id || ''}
                        onBlur={(e) => {
                          if (e.target.value !== (app.telegram_chat_id || '')) {
                            updateChatId(app.id, e.target.value);
                          }
                        }}
                      />
                    </div>
                  </div>
                </div>
                {!isCompanyAdmin(app.email) && app.role !== 'admin' && (
                  <button onClick={() => setStatus(app.id, false)} className="text-slate-400 hover:text-red-500 p-1.5 rounded hover:bg-red-50 transition-colors" title="Revoke Access">
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
