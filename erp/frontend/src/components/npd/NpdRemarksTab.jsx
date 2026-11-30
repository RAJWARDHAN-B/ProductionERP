import React, { useState } from 'react';
import { supabase } from '../../supabaseClient';
import {
  MessageSquare,
  Plus,
  Edit2,
  Check,
  X,
  Calendar
} from 'lucide-react';

export default function NpdRemarksTab({ npdData, loading, fetchNpdData }) {
  // Modal states
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  // History Modal
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [currentNpdForHistory, setCurrentNpdForHistory] = useState(null);
  const [historyData, setHistoryData] = useState([]);
  const [newRemarkText, setNewRemarkText] = useState('');
  const [newRemarkDate, setNewRemarkDate] = useState(new Date().toISOString().split('T')[0]);

  // Form State
  const initialFormState = {
    s_no: '',
    customer_name: '',
    customer_type: 'Existing',
    rfq_receipt_date: '',
    int_rfq_ref_no: '',
    part_no: '',
    part_description: '',
    material_grade: '',
    quote_submitted_on: '',
    proto_po_date: '',
    oa_to_customer_date: '',
    customer_feedback: '',
    mass_production_go_ahead_date: ''
  };
  const [formData, setFormData] = useState(initialFormState);

  const openForm = (record = null) => {
    if (record) {
      setFormData(record);
      setEditingId(record.id);
    } else {
      const nextSNo = npdData.length > 0 ? Math.max(...npdData.map(d => d.s_no || 0)) + 1 : 1;
      setFormData({ ...initialFormState, s_no: nextSNo, int_rfq_ref_no: `GIPL/NPD-2026-${nextSNo}` });
      setEditingId(null);
    }
    setShowForm(true);
  };

  const saveRecord = async (e) => {
    e.preventDefault();

    // Calculate derived fields before saving
    let target_date_rfq = null;
    if (formData.rfq_receipt_date) {
      const d = new Date(formData.rfq_receipt_date);
      d.setDate(d.getDate() + 7);
      target_date_rfq = d.toISOString().split('T')[0];
    }

    let delay_days = null;
    if (target_date_rfq && formData.quote_submitted_on) {
      const t = new Date(target_date_rfq);
      const q = new Date(formData.quote_submitted_on);
      delay_days = Math.floor((q - t) / (1000 * 60 * 60 * 24));
    }

    let sample_submission_date = null;
    if (formData.oa_to_customer_date) {
      const d = new Date(formData.oa_to_customer_date);
      d.setDate(d.getDate() + 45);
      sample_submission_date = d.toISOString().split('T')[0];
    }

    let final_status_rfq = 'Open';
    if (formData.mass_production_go_ahead_date) {
      final_status_rfq = 'Closed';
    }

    const payload = {
      ...formData,
      s_no: formData.s_no ? parseInt(formData.s_no) : null,
      target_date_rfq,
      delay_days,
      sample_submission_date,
      final_status_rfq
    };

    // Clean up empty strings for dates
    Object.keys(payload).forEach(key => {
      if (payload[key] === '') payload[key] = null;
    });

    if (editingId) {
      await supabase.from('npd_remarks').update(payload).eq('id', editingId);
    } else {
      await supabase.from('npd_remarks').insert([payload]);
    }

    setShowForm(false);
    fetchNpdData();
  };

  const openHistory = async (record) => {
    setCurrentNpdForHistory(record);
    setShowHistoryModal(true);
    const { data } = await supabase
      .from('npd_review_history')
      .select('*')
      .eq('npd_id', record.id)
      .order('review_date', { ascending: true });
    setHistoryData(data || []);
  };

  const addRemark = async (e) => {
    e.preventDefault();
    if (!newRemarkText) return;

    const payload = {
      npd_id: currentNpdForHistory.id,
      review_date: newRemarkDate,
      remark_text: newRemarkText
    };

    await supabase.from('npd_review_history').insert([payload]);
    setNewRemarkText('');

    // Refresh history
    const { data } = await supabase
      .from('npd_review_history')
      .select('*')
      .eq('npd_id', currentNpdForHistory.id)
      .order('review_date', { ascending: true });
    setHistoryData(data || []);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800">NPD Meeting Remarks</h2>
          <p className="text-sm text-slate-500">Track New Part Development inquiries and statuses.</p>
        </div>
        <button
          onClick={() => openForm()}
          className="px-5 py-2.5 bg-orange-600 text-white font-bold rounded-md hover:bg-orange-700 transition-colors text-sm flex items-center gap-2 shadow-sm"
        >
          <Plus size={15} /> Add Record
        </button>
      </div>

      {loading ? (
        <div className="text-center py-10 text-slate-500">Loading...</div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600 whitespace-nowrap">
            <thead className="bg-slate-100 text-slate-700 text-xs uppercase font-bold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">S No</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">RFQ Date</th>
                <th className="px-4 py-3">Part No</th>
                <th className="px-4 py-3">Remarks</th>
                <th className="px-4 py-3">Delay (Days)</th>
                <th className="px-4 py-3">OA Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {npdData.map(row => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">{row.s_no}</td>
                  <td className="px-4 py-3 font-semibold text-slate-800">{row.customer_name}</td>
                  <td className="px-4 py-3">{row.customer_type}</td>
                  <td className="px-4 py-3">{row.rfq_receipt_date}</td>
                  <td className="px-4 py-3">{row.part_no}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => openHistory(row)}
                      className="text-orange-600 hover:text-orange-800 font-semibold underline flex items-center gap-1"
                    >
                      <MessageSquare size={13} /> View/Add
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    {row.delay_days !== null && (
                      <span className={`px-2 py-1 rounded text-xs font-bold ${row.delay_days > 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                        {row.delay_days}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{row.oa_to_customer_date || '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded text-xs font-bold ${row.final_status_rfq === 'Closed' ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-700'}`}>
                      {row.final_status_rfq}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => openForm(row)} className="text-slate-400 hover:text-orange-600">
                      <Edit2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
              {npdData.length === 0 && (
                <tr><td colSpan="10" className="px-4 py-8 text-center text-slate-500">No records found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Main Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl border border-slate-200 flex flex-col my-auto max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 rounded-t-xl shrink-0">
              <h3 className="font-extrabold text-slate-800 uppercase tracking-widest text-sm">
                {editingId ? 'Edit NPD Record' : 'New NPD Record'}
              </h3>
              <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
            </div>

            <form onSubmit={saveRecord} className="p-6 overflow-y-auto">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">S No</label>
                  <input type="number" className="w-full border border-slate-300 rounded p-2 text-sm" value={formData.s_no || ''} onChange={e => setFormData({ ...formData, s_no: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Customer Name</label>
                  <input required className="w-full border border-slate-300 rounded p-2 text-sm" value={formData.customer_name || ''} onChange={e => setFormData({ ...formData, customer_name: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Customer Type</label>
                  <select className="w-full border border-slate-300 rounded p-2 text-sm bg-white" value={formData.customer_type} onChange={e => setFormData({ ...formData, customer_type: e.target.value })}>
                    <option value="New">New</option>
                    <option value="Existing">Existing</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">RFQ Receipt Date</label>
                  <input type="date" className="w-full border border-slate-300 rounded p-2 text-sm" value={formData.rfq_receipt_date || ''} onChange={e => setFormData({ ...formData, rfq_receipt_date: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Int. RFQ Ref. No.</label>
                  <input className="w-full border border-slate-300 rounded p-2 text-sm" value={formData.int_rfq_ref_no || ''} onChange={e => setFormData({ ...formData, int_rfq_ref_no: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Part No</label>
                  <input className="w-full border border-slate-300 rounded p-2 text-sm" value={formData.part_no || ''} onChange={e => setFormData({ ...formData, part_no: e.target.value })} />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Part Description</label>
                  <input className="w-full border border-slate-300 rounded p-2 text-sm" value={formData.part_description || ''} onChange={e => setFormData({ ...formData, part_description: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Material Grade</label>
                  <input className="w-full border border-slate-300 rounded p-2 text-sm" value={formData.material_grade || ''} onChange={e => setFormData({ ...formData, material_grade: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Target Date RFQ (Auto)</label>
                  <input type="date" readOnly className="w-full border border-slate-300 rounded p-2 text-sm bg-slate-100 text-slate-500" value={formData.rfq_receipt_date ? new Date(new Date(formData.rfq_receipt_date).setDate(new Date(formData.rfq_receipt_date).getDate() + 7)).toISOString().split('T')[0] : ''} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Quote Submitted On</label>
                  <input type="date" className="w-full border border-slate-300 rounded p-2 text-sm" value={formData.quote_submitted_on || ''} onChange={e => setFormData({ ...formData, quote_submitted_on: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Proto PO from Customer</label>
                  <input type="date" className="w-full border border-slate-300 rounded p-2 text-sm" value={formData.proto_po_date || ''} onChange={e => setFormData({ ...formData, proto_po_date: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">OA to Customer</label>
                  <input type="date" className="w-full border border-slate-300 rounded p-2 text-sm" value={formData.oa_to_customer_date || ''} onChange={e => setFormData({ ...formData, oa_to_customer_date: e.target.value })} />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Customer Feedback</label>
                  <textarea className="w-full border border-slate-300 rounded p-2 text-sm" rows={2} value={formData.customer_feedback || ''} onChange={e => setFormData({ ...formData, customer_feedback: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Mass Production Go Ahead Date</label>
                  <input type="date" className="w-full border border-slate-300 rounded p-2 text-sm" value={formData.mass_production_go_ahead_date || ''} onChange={e => setFormData({ ...formData, mass_production_go_ahead_date: e.target.value })} />
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm font-bold text-slate-600 bg-slate-100 rounded hover:bg-slate-200 transition-colors">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm font-bold text-white bg-orange-600 rounded hover:bg-orange-700 transition-colors flex items-center gap-2">
                  <Check size={16} /> Save Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Modal */}
      {showHistoryModal && currentNpdForHistory && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl border border-slate-200 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 rounded-t-xl shrink-0">
              <h3 className="font-extrabold text-slate-800 uppercase tracking-widest text-sm">
                Remarks History: {currentNpdForHistory.part_no || currentNpdForHistory.customer_name}
              </h3>
              <button onClick={() => setShowHistoryModal(false)} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 bg-slate-50 space-y-4">
              {historyData.length === 0 ? (
                <p className="text-sm text-slate-500 text-center italic">No remarks yet.</p>
              ) : (
                <div className="space-y-3">
                  {historyData.map(h => (
                    <div key={h.id} className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm flex gap-3 items-start">
                      <div className="bg-orange-100 text-orange-800 text-xs font-bold px-2 py-1 rounded shrink-0 whitespace-nowrap flex items-center gap-1">
                        <Calendar size={12} /> {new Date(h.review_date).toLocaleDateString('en-GB')}
                      </div>
                      <div className="text-sm text-slate-700">
                        {h.remark_text}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={addRemark} className="p-4 border-t border-slate-200 bg-white shrink-0 rounded-b-xl flex gap-3 items-start">
              <input
                type="date"
                required
                className="border border-slate-300 rounded p-2 text-sm w-36 shrink-0"
                value={newRemarkDate}
                onChange={e => setNewRemarkDate(e.target.value)}
              />
              <input
                type="text"
                required
                placeholder="Enter new remark..."
                className="flex-1 border border-slate-300 rounded p-2 text-sm"
                value={newRemarkText}
                onChange={e => setNewRemarkText(e.target.value)}
              />
              <button type="submit" className="px-4 py-2 text-sm font-bold text-white bg-orange-600 rounded hover:bg-orange-700 transition-colors shrink-0">
                Add
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
