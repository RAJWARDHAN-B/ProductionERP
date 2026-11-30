import React, { useState } from 'react';
import { Plus, Edit, Trash2 } from 'lucide-react';
import { supabase } from '../../supabaseClient';

export default function AccountsBillingAccountsTab({ billingAccounts, fetchBillingAccounts }) {
    const [showAddBillingAccount, setShowAddBillingAccount] = useState(false);
    const [billingAccountForm, setBillingAccountForm] = useState({ id: null, company_name: '', bank_name: '', account_no: '', ifsc_code: '', address: '' });

    const handleSaveBillingAccount = async (e) => {
        e.preventDefault();
        try {
            if (billingAccountForm.id) {
                const { error } = await supabase.from('billing_accounts').update({
                    company_name: billingAccountForm.company_name,
                    bank_name: billingAccountForm.bank_name,
                    account_no: billingAccountForm.account_no,
                    ifsc_code: billingAccountForm.ifsc_code,
                    address: billingAccountForm.address
                }).eq('id', billingAccountForm.id);
                if (error) throw error;
                alert('Billing Account updated successfully!');
            } else {
                const { error } = await supabase.from('billing_accounts').insert([{
                    company_name: billingAccountForm.company_name,
                    bank_name: billingAccountForm.bank_name,
                    account_no: billingAccountForm.account_no,
                    ifsc_code: billingAccountForm.ifsc_code,
                    address: billingAccountForm.address
                }]);
                if (error) throw error;
                alert('Billing Account added successfully!');
            }
            setShowAddBillingAccount(false);
            setBillingAccountForm({ id: null, company_name: '', bank_name: '', account_no: '', ifsc_code: '', address: '' });
            fetchBillingAccounts();
        } catch (error) {
            alert('Error saving billing account: ' + error.message);
        }
    };

    const handleEditBillingAccount = (account) => {
        setBillingAccountForm(account);
        setShowAddBillingAccount(true);
    };

    const handleDeleteBillingAccount = async (id) => {
        if (window.confirm('Are you sure you want to delete this billing account?')) {
            try {
                const { error } = await supabase.from('billing_accounts').delete().eq('id', id);
                if (error) throw error;
                alert('Billing Account deleted successfully!');
                fetchBillingAccounts();
            } catch (error) {
                alert('Error deleting billing account: ' + error.message);
            }
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <div>
                    <h2 className="text-xl font-bold text-slate-800">Billing Accounts</h2>
                    <p className="text-sm text-slate-500">Manage bank accounts used for billing and payments.</p>
                </div>
                <button
                    onClick={() => { setShowAddBillingAccount(true); setBillingAccountForm({ id: null, company_name: '', bank_name: '', account_no: '', ifsc_code: '', address: '' }); }}
                    className="bg-teal-600 text-white px-4 py-2 rounded font-bold hover:bg-teal-700 shadow-sm flex items-center gap-2"
                >
                    <Plus size={16} /> Add Account
                </button>
            </div>

            {showAddBillingAccount && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <form onSubmit={handleSaveBillingAccount} className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
                        <div className="bg-teal-900 px-6 py-4 flex justify-between items-center">
                            <h3 className="font-bold text-white uppercase tracking-wider text-sm">{billingAccountForm.id ? 'Edit Billing Account' : 'Add Billing Account'}</h3>
                            <button type="button" onClick={() => setShowAddBillingAccount(false)} className="text-teal-300 hover:text-white">✕</button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Company Name *</label>
                                <input required type="text" value={billingAccountForm.company_name} onChange={e => setBillingAccountForm({...billingAccountForm, company_name: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" placeholder="e.g. Gabril Industries Pvt Ltd" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Bank Name *</label>
                                <input required type="text" value={billingAccountForm.bank_name} onChange={e => setBillingAccountForm({...billingAccountForm, bank_name: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" placeholder="e.g. HDFC Bank" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Account Number *</label>
                                <input required type="text" value={billingAccountForm.account_no} onChange={e => setBillingAccountForm({...billingAccountForm, account_no: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">IFSC Code *</label>
                                <input required type="text" value={billingAccountForm.ifsc_code} onChange={e => setBillingAccountForm({...billingAccountForm, ifsc_code: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Branch Address *</label>
                                <textarea required value={billingAccountForm.address} onChange={e => setBillingAccountForm({...billingAccountForm, address: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" rows="3"></textarea>
                            </div>
                        </div>
                        <div className="bg-slate-100 px-6 py-4 border-t flex justify-end gap-3">
                            <button type="button" onClick={() => setShowAddBillingAccount(false)} className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-200 rounded">Cancel</button>
                            <button type="submit" className="bg-teal-600 text-white px-6 py-2 rounded font-bold hover:bg-teal-700 shadow">Save Account</button>
                        </div>
                    </form>
                </div>
            )}

            <div className="bg-white shadow-sm border border-slate-200 rounded-xl overflow-hidden">
                {billingAccounts.length === 0 ? (
                    <div className="p-12 text-center text-slate-500">No billing accounts found.</div>
                ) : (
                    <table className="min-w-full divide-y divide-slate-200">
                        <thead className="bg-slate-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Company</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Bank Details</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Branch Address</th>
                                <th className="px-6 py-3 text-right text-xs font-bold text-slate-500 uppercase tracking-wider">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-slate-200">
                            {billingAccounts.map(account => (
                                <tr key={account.id} className="hover:bg-slate-50">
                                    <td className="px-6 py-4 whitespace-nowrap font-bold text-slate-800">{account.company_name}</td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="font-bold text-teal-700">{account.bank_name}</div>
                                        <div className="text-sm text-slate-600">A/C: {account.account_no}</div>
                                        <div className="text-xs text-slate-500">IFSC: {account.ifsc_code}</div>
                                    </td>
                                    <td className="px-6 py-4 text-sm text-slate-600">{account.address}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right">
                                        <button onClick={() => handleEditBillingAccount(account)} className="text-blue-600 hover:text-blue-800 mx-2" title="Edit">
                                            <Edit size={18} />
                                        </button>
                                        <button onClick={() => handleDeleteBillingAccount(account.id)} className="text-red-600 hover:text-red-800" title="Delete">
                                            <Trash2 size={18} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
