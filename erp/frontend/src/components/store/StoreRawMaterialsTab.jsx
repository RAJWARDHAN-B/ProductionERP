import React, { useState } from 'react';
import { supabase } from '../../supabaseClient';
import { AlertTriangle, CheckCircle, XCircle } from 'lucide-react';

export default function StoreRawMaterialsTab({ items, searchTerm = '', fetchAll }) {
    const [editingMinStock, setEditingMinStock] = useState({}); // { [itemId]: value }

    const filteredItems = items.filter(i =>
        i.item_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        i.supplier_name?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const saveMinStock = async (itemId) => {
        const val = editingMinStock[itemId];
        if (val === undefined || val === '') return;
        await supabase.from('items').update({ min_stock: Number(val) }).eq('id', itemId);
        setEditingMinStock(prev => {
            const n = { ...prev };
            delete n[itemId];
            return n;
        });
        if (fetchAll) fetchAll();
    };

    return (
        <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50 sticky top-0 z-10">
                <tr>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Item</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">HSN/SAC</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Supplier</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Rate</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Current Stock</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Min Stock</th>
                </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
                {filteredItems.map(item => {
                    const isLow = Number(item.min_stock) > 0 && Number(item.current_stock || 0) < Number(item.min_stock);
                    const isEditing = editingMinStock[item.id] !== undefined;
                    return (
                        <tr key={item.id} className={`transition-colors ${isLow ? 'bg-red-50 hover:bg-red-100/60' : 'hover:bg-amber-50/30'}`}>
                            <td className="px-6 py-4">
                                <div className="flex items-center gap-2">
                                    {isLow && <AlertTriangle size={14} className="text-red-500 flex-shrink-0" />}
                                    <div>
                                        <div className="font-bold text-slate-800">{item.item_name}</div>
                                        <div className="text-xs text-slate-500">{item.item_description || ''}</div>
                                    </div>
                                </div>
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-600">{item.hsn_sac || '-'}</td>
                            <td className="px-6 py-4">
                                <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-700">{item.supplier_name || 'Unspecified'}</span>
                            </td>
                            <td className="px-6 py-4 text-sm font-semibold text-slate-700">₹{item.rate?.toFixed(2) || '0.00'} / {item.unit || 'NOS'}</td>
                            <td className="px-6 py-4 text-center">
                                <div className={`inline-flex items-baseline gap-1 px-3 py-1 rounded border ${isLow ? 'border-red-300 bg-red-100' : 'border-amber-100 bg-amber-50'}`}>
                                    <span className={`text-lg font-black ${isLow ? 'text-red-700' : 'text-amber-700'}`}>{item.current_stock || 0}</span>
                                    <span className={`text-xs font-bold uppercase ${isLow ? 'text-red-400' : 'text-amber-400'}`}>{item.unit || 'NOS'}</span>
                                </div>
                            </td>
                            <td className="px-6 py-4 text-center">
                                {isEditing ? (
                                    <div className="flex items-center gap-1 justify-center">
                                        <input
                                            type="number"
                                            min="0"
                                            value={editingMinStock[item.id]}
                                            onChange={e => setEditingMinStock(prev => ({ ...prev, [item.id]: e.target.value }))}
                                            className="w-20 px-2 py-1 border border-amber-400 rounded text-center text-sm font-bold focus:ring-2 focus:ring-amber-500 outline-none"
                                            onKeyDown={e => e.key === 'Enter' && saveMinStock(item.id)}
                                            autoFocus
                                        />
                                        <button onClick={() => saveMinStock(item.id)} className="text-emerald-600 hover:text-emerald-800" title="Save">
                                            <CheckCircle size={18} />
                                        </button>
                                        <button onClick={() => setEditingMinStock(prev => { const n = { ...prev }; delete n[item.id]; return n; })} className="text-red-400 hover:text-red-600" title="Cancel">
                                            <XCircle size={18} />
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => setEditingMinStock(prev => ({ ...prev, [item.id]: item.min_stock ?? 0 }))}
                                        className="inline-flex items-baseline gap-1 px-3 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 transition-colors cursor-pointer group"
                                    >
                                        <span className="text-base font-bold text-slate-600 group-hover:text-amber-700">{item.min_stock || 0}</span>
                                        <span className="text-xs text-slate-400 group-hover:text-amber-500">{item.unit || 'NOS'}</span>
                                    </button>
                                )}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}
