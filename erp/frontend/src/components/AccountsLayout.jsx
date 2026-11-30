import React, { useState, useEffect } from 'react';
import { LogOut, FileText, FileCheck, Clock, List, ShoppingCart, ChevronRight, CreditCard, CheckCircle, Book, FileEdit } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { companyBranding } from '../companyBranding';
import CompanyLogo from './CompanyLogo';

// Extracted tab components
import AccountsLedgersTab from './accounts/AccountsLedgersTab';
import AccountsVouchersTab from './accounts/AccountsVouchersTab';
import AccountsDebtorsTab from './accounts/AccountsDebtorsTab';
import AccountsCreditorsTab from './accounts/AccountsCreditorsTab';
import AccountsBankReconciliationTab from './accounts/AccountsBankReconciliationTab';
import AccountsPendingInvoicesTab from './accounts/AccountsPendingInvoicesTab';
import AccountsPurchaseBillingTab from './accounts/AccountsPurchaseBillingTab';
import AccountsCustomerPOsTab from './accounts/AccountsCustomerPOsTab';
import AccountsSaleBillingTab from './accounts/AccountsSaleBillingTab';
import AccountsBillingAccountsTab from './accounts/AccountsBillingAccountsTab';
import AccountsPaymentsTab from './accounts/AccountsPaymentsTab';
import AccountsPOAdvancesTab from './accounts/AccountsPOAdvancesTab';

export default function AccountsLayout({ session }) {
    const [activeTab, setActiveTab] = useState(() => localStorage.getItem('accountsActiveTab') || 'grns');

    useEffect(() => {
        localStorage.setItem('accountsActiveTab', activeTab);
    }, [activeTab]);

    // GRN / Invoice state
    const [grns, setGrns] = useState([]);
    const [loading, setLoading] = useState(true);

    // Sales state
    const [customers, setCustomers] = useState([]);
    const [finishedGoods, setFinishedGoods] = useState([]);
    const [customerPOs, setCustomerPOs] = useState([]);
    const [saleBills, setSaleBills] = useState([]);

    // Billing accounts state
    const [billingAccounts, setBillingAccounts] = useState([]);

    // State for passing a pre-selected GRN from the pending list to the billing form
    const [processGrnId, setProcessGrnId] = useState('');

    useEffect(() => {
        fetchBaseData();
        fetchSalesData();
        fetchBillingAccounts();
    }, [activeTab]);

    const fetchBaseData = async () => {
        setLoading(true);
        const { data: grnsData } = await supabase
            .from('grn_entries')
            .select('*, grn_items(*), purchase_orders(*, po_items(*)), supplier_invoices(*)')
            .order('created_at', { ascending: false });
        if (grnsData) setGrns(grnsData);
        setLoading(false);
    };

    const fetchSalesData = async () => {
        const { data: custData } = await supabase.from('customers').select('*').order('name');
        if (custData) setCustomers(custData);

        const { data: fgData } = await supabase.from('finished_goods').select('*').order('name');
        if (fgData) setFinishedGoods(fgData);

        const { data: poData } = await supabase.from('customer_pos').select('*, customers(*), customer_po_items(*, finished_goods(*))').order('created_at', { ascending: false });
        if (poData) setCustomerPOs(poData);

        const { data: sbData } = await supabase
            .from('sale_bills')
            .select('*, customer_pos(*, customers(*)), sale_bill_items(*, finished_goods(*))')
            .order('created_at', { ascending: false });
        if (sbData) setSaleBills(sbData);
    };

    const fetchBillingAccounts = async () => {
        const { data } = await supabase.from('billing_accounts').select('*').order('created_at', { ascending: false });
        if (data) setBillingAccounts(data);
    };

    const handleSignOut = async () => {
        await supabase.auth.signOut();
    };

    // Called from PendingInvoicesTab: jump to billing form with this GRN pre-selected
    const handleProcessFromGrnList = (grn) => {
        setProcessGrnId(grn.id);
        setActiveTab('purchase_billing');
    };

    const pendingGrns = grns.filter(g => (!g.supplier_invoices || g.supplier_invoices.length === 0) && g.qc_status === 'approved');

    const navItems = [
        { key: 'grns', label: 'Pending Invoices', icon: List },
        { key: 'purchase_billing', label: 'Purchase Billing', icon: FileCheck },
        { key: 'creditors', label: 'Accounts Payable', icon: Clock },
        { key: 'po_advances', label: 'PO Advances', icon: FileText },
        { key: 'payments', label: 'Payments', icon: CheckCircle },
        { key: 'customer_pos', label: 'Customer POs', icon: FileText },
        { key: 'sale_billing', label: 'Sale Billing', icon: ShoppingCart },
        { key: 'debtors', label: 'Accounts Receivable', icon: FileText },
        { key: 'billing_accounts', label: 'Billing Accounts', icon: CreditCard },
        { key: 'bank_recon', label: 'Bank Reconciliation', icon: CreditCard },
        { key: 'ledgers', label: 'Ledger Master', icon: Book },
        { key: 'vouchers', label: 'Voucher Entry', icon: FileEdit },
    ];

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
            {/* HEADER */}
            <header className="bg-slate-900 shadow-lg border-b-4 border-teal-600 z-20 no-print">
                <div className="max-w-full px-4 sm:px-6 py-3 flex justify-between items-center">
                    <div className="flex items-center gap-4">
                        <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700">
                            <CompanyLogo className="h-10 object-contain" fallbackClassName="text-white font-bold" />
                        </div>
                        <div>
                            <h1 className="text-lg font-bold text-white tracking-wide leading-tight">Accounts Portal</h1>
                            <p className="text-xs text-teal-400 uppercase tracking-widest font-bold">{companyBranding.name}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="hidden md:flex flex-col text-right">
                            <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Accounts Team</span>
                            <span className="text-sm text-slate-200 font-bold">{session?.user?.email}</span>
                        </div>
                        <button onClick={handleSignOut} className="bg-slate-800 hover:bg-red-600 transition-colors text-slate-200 px-4 py-2 rounded border border-slate-700 hover:border-red-600 flex items-center gap-2 text-sm font-bold">
                            <LogOut size={16} /> Sign Out
                        </button>
                    </div>
                </div>
            </header>

            <div className="flex flex-1 overflow-hidden no-print">
                {/* SIDEBAR */}
                <aside className="w-56 bg-slate-900 text-white flex-shrink-0 flex flex-col">
                    <nav className="flex-1 py-4">
                        {navItems.map(t => {
                            const Icon = t.icon;
                            const active = activeTab === t.key;
                            return (
                                <button
                                    key={t.key}
                                    onClick={() => setActiveTab(t.key)}
                                    className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${active ? 'bg-teal-600 text-white border-r-4 border-teal-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                                >
                                    <Icon size={17} />
                                    <span>{t.label}</span>
                                    {active && <ChevronRight size={14} className="ml-auto" />}
                                </button>
                            );
                        })}
                    </nav>
                    <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">
                        v2.0 · Accounts Portal
                    </div>
                </aside>

                {/* MAIN CONTENT */}
                <main className="flex-1 overflow-y-auto p-6 bg-slate-50">
                    {loading ? (
                        <div className="py-20 text-center text-slate-500 flex flex-col items-center">
                            <div className="w-10 h-10 border-4 border-teal-200 border-t-teal-600 rounded-full animate-spin mb-4"></div>
                            Loading documents...
                        </div>
                    ) : activeTab === 'ledgers' ? (
                        <AccountsLedgersTab session={session} />
                    ) : activeTab === 'vouchers' ? (
                        <AccountsVouchersTab session={session} />
                    ) : activeTab === 'debtors' ? (
                        <AccountsDebtorsTab session={session} />
                    ) : activeTab === 'creditors' ? (
                        <AccountsCreditorsTab session={session} />
                    ) : activeTab === 'bank_recon' ? (
                        <AccountsBankReconciliationTab session={session} />
                    ) : activeTab === 'grns' ? (
                        <AccountsPendingInvoicesTab pendingGrns={pendingGrns} onProcessGrn={handleProcessFromGrnList} />
                    ) : activeTab === 'purchase_billing' ? (
                        <AccountsPurchaseBillingTab
                            pendingGrns={pendingGrns}
                            session={session}
                            fetchBaseData={fetchBaseData}
                            setActiveTab={setActiveTab}
                            initialGrnId={processGrnId}
                        />
                    ) : activeTab === 'customer_pos' ? (
                        <AccountsCustomerPOsTab
                            customers={customers}
                            finishedGoods={finishedGoods}
                            customerPOs={customerPOs}
                            fetchSalesData={fetchSalesData}
                        />
                    ) : activeTab === 'sale_billing' ? (
                        <AccountsSaleBillingTab
                            customerPOs={customerPOs}
                            saleBills={saleBills}
                            fetchSalesData={fetchSalesData}
                        />
                    ) : activeTab === 'billing_accounts' ? (
                        <AccountsBillingAccountsTab
                            billingAccounts={billingAccounts}
                            fetchBillingAccounts={fetchBillingAccounts}
                        />
                    ) : activeTab === 'payments' ? (
                        <AccountsPaymentsTab session={session} billingAccounts={billingAccounts} />
                    ) : activeTab === 'po_advances' ? (
                        <AccountsPOAdvancesTab session={session} billingAccounts={billingAccounts} />
                    ) : null}
                </main>
            </div>
        </div>
    );
}
