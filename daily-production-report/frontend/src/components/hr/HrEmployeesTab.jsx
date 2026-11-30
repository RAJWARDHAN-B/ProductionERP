import React, { useState } from 'react';
import {
    Users, UserPlus, Fingerprint, Calendar, Building2,
    Mail, Phone, Edit2, Plus, Save, Trash2, Upload, X
} from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { Field, inp, sel, EMPTY_EMP, fmtDate } from './hrUtils';

// ─────────────────────────────────────────────────────────────────
export default function HrEmployeesTab({ employees, shifts, empLoading, onRefresh }) {

    const [empSearch, setEmpSearch] = useState('');
    const [empFilter, setEmpFilter] = useState('all');
    const [showEmpModal, setShowEmpModal] = useState(false);
    const [editEmp, setEditEmp] = useState(null);
    const [empForm, setEmpForm] = useState(EMPTY_EMP);
    const [empSubmitting, setEmpSubmitting] = useState(false);

    // ── Filtered employees ────────────────────────────────────────
    const filteredEmployees = employees.filter(emp => {
        const q = empSearch.toLowerCase();
        const searchMatch = !q || [
            emp.first_name, emp.last_name, emp.biometric_id,
            emp.department, emp.role, emp.designation, emp.phone,
        ].some(v => String(v || '').toLowerCase().includes(q));
        const filterMatch =
            empFilter === 'all' ? true :
                empFilter === 'active' ? emp.status === 'Active' :
                    empFilter === 'inactive' ? emp.status !== 'Active' :
                        empFilter === 'staff' ? emp.category === 'Staff' :
                            empFilter === 'contractual' ? emp.category === 'Contractual' : true;
        return searchMatch && filterMatch;
    });

    const openAddEmp = () => { setEmpForm(EMPTY_EMP); setEditEmp(null); setShowEmpModal(true); };
    const openEditEmp = (emp) => {
        setEmpForm({
            first_name: emp.first_name || '', last_name: emp.last_name || '',
            biometric_id: emp.biometric_id || '',
            role: emp.role || emp.designation || '', designation: emp.designation || emp.role || '',
            department: emp.department || '', category: emp.category || 'Staff',
            gender: emp.gender || '', phone: emp.phone || '', email: emp.email || '',
            status: emp.status || 'Active',
            doj: emp.doj || emp.joining_date || '',
            joining_date: emp.joining_date || emp.doj || '',
            dob: emp.dob || '', aadhaar: emp.aadhaar || '',
            pan: emp.pan || '', state: emp.state || '',
            exit_date: emp.exit_date || '', contractor_name: emp.contractor_name || '',
            shift_id: emp.shift_id || '', basic_salary: emp.basic_salary || '',
            bank_name: emp.bank_name || '', bank_account_no: emp.bank_account_no || '',
            uan_no: emp.uan_no || '', esic_no: emp.esic_no || ''
        });
        setEditEmp(emp);
        setShowEmpModal(true);
    };

    const handleSaveEmp = async (e) => {
        e.preventDefault();
        setEmpSubmitting(true);
        try {
            const payload = {
                ...empForm,
                designation: empForm.role || empForm.designation,
                basic_salary: empForm.basic_salary ? Number(empForm.basic_salary) : 0,
                shift_id: empForm.shift_id || null,
                doj: empForm.doj || null,
                joining_date: empForm.doj || empForm.joining_date || null,
                dob: empForm.dob || null,
                exit_date: empForm.exit_date || null,
                aadhaar: empForm.aadhaar || null,
                pan: empForm.pan || null,
                contractor_name: empForm.contractor_name || null,
                bank_name: empForm.bank_name || null,
                bank_account_no: empForm.bank_account_no || null,
                uan_no: empForm.uan_no || null,
                esic_no: empForm.esic_no || null,
            };
            const { error } = editEmp
                ? await supabase.from('employees').update(payload).eq('id', editEmp.id)
                : await supabase.from('employees').insert([payload]);
            if (error) throw error;
            setShowEmpModal(false);
            onRefresh();
        } catch (err) {
            alert('Error: ' + err.message);
        } finally {
            setEmpSubmitting(false);
        }
    };

    const handleDeleteEmp = async () => {
        if (!editEmp) return;
        if (!window.confirm(`Are you sure you want to delete ${editEmp.first_name} ${editEmp.last_name}?`)) return;
        setEmpSubmitting(true);
        try {
            const { error } = await supabase.from('employees').delete().eq('id', editEmp.id);
            if (error) throw error;
            setShowEmpModal(false);
            onRefresh();
        } catch (err) {
            alert('Error deleting employee: ' + err.message + '\n\nIf this employee has attendance or payroll records, they must be deleted first, or the database needs ON DELETE CASCADE configured.');
        } finally {
            setEmpSubmitting(false);
        }
    };

    // Convert DD-MM-YYYY (or DD/MM/YYYY) → YYYY-MM-DD; pass through if already ISO or blank
    const parseCsvDate = (val) => {
        if (!val) return null;
        const match = val.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
        if (match) {
            const [, dd, mm, yyyy] = match;
            return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
        return null;
    };

    const handleCSVUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            const text = event.target.result;
            const rows = text.split('\n').map(row => row.split(',').map(cell => cell.trim()));
            const headers = rows[0].map(h => h.toLowerCase());
            const payload = [];
            for (let i = 1; i < rows.length; i++) {
                const row = rows[i];
                if (!row[0]) continue;
                const emp = { status: 'Active', last_name: '' };
                headers.forEach((h, index) => {
                    const val = row[index]?.trim();
                    if (h === 'first name' && val) emp.first_name = val;
                    if (h === 'last name') emp.last_name = val || '';
                    if (h === 'biometric id' && val) emp.biometric_id = val;
                    if (h === 'designation' && val) emp.designation = val;
                    if (h === 'role' && val) emp.role = val;
                    if (h === 'department' && val) emp.department = val;
                    if (h === 'category' && val) emp.category = val;
                    if (h === 'gender' && val) emp.gender = val;
                    if (h === 'phone' && val) emp.phone = val;
                    if (h === 'email' && val) emp.email = val;
                    if (h === 'status' && val) emp.status = val;
                    if (h === 'doj') emp.doj = parseCsvDate(val);
                    if (h === 'dob') emp.dob = parseCsvDate(val);
                    if (h === 'aadhaar' && val) {
                        const num = Number(val);
                        emp.aadhaar = isNaN(num) ? val : Math.round(num).toString();
                    }
                    if (h === 'pan' && val && val !== '-') emp.pan = val;
                    if (h === 'state' && val) emp.state = val;
                    if (h === 'contractor name' && val) emp.contractor_name = val;
                    if (h === 'basic salary' && val) emp.basic_salary = Number(val) || 0;
                });
                if (emp.first_name) {
                    if (emp.doj && !emp.joining_date) emp.joining_date = emp.doj;
                    payload.push(emp);
                }
            }
            if (payload.length > 0) {
                if (window.confirm(`Found ${payload.length} employees to upload. Proceed?`)) {
                    try {
                        const { error } = await supabase.from('employees').insert(payload);
                        if (error) throw error;
                        alert('Employees uploaded successfully!');
                        onRefresh();
                    } catch (err) {
                        alert('Error uploading employees: ' + err.message);
                    }
                }
            }
            e.target.value = null;
        };
        reader.readAsText(file);
    };

    return (
        <>
            <div className="space-y-5">
                {/* Top bar */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-wrap gap-3 items-center justify-between">
                    <div>
                        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                            <Users size={20} className="text-pink-500" /> Employee Directory
                        </h2>
                        <p className="text-sm text-slate-500 mt-0.5">Manage workforce, roles, and biometric assignments.</p>
                    </div>
                    <div className="flex gap-3 flex-wrap items-center">
                        <input
                            type="text" placeholder="Search name, ID, dept…" value={empSearch}
                            onChange={e => setEmpSearch(e.target.value)}
                            className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none w-52"
                        />
                        <select
                            value={empFilter} onChange={e => setEmpFilter(e.target.value)}
                            className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
                        >
                            <option value="all">All Employees</option>
                            <option value="active">Active Only</option>
                            <option value="inactive">Inactive Only</option>
                            <option value="staff">Staff Only</option>
                            <option value="contractual">Contractual Only</option>
                        </select>
                        <button
                            onClick={openAddEmp}
                            className="bg-pink-600 hover:bg-pink-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm transition-all flex items-center gap-2"
                        >
                            <UserPlus size={16} /> Add Employee
                        </button>
                        <input type="file" id="csv-upload" accept=".csv" className="hidden" onChange={handleCSVUpload} />
                        <label htmlFor="csv-upload" className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm transition-all flex items-center gap-2 cursor-pointer">
                            <Upload size={16} /> Bulk Upload
                        </label>
                    </div>
                </div>

                {/* Summary chips */}
                <div className="flex gap-3 flex-wrap">
                    {[
                        { label: 'Total', val: employees.length, color: 'slate' },
                        { label: 'Active', val: employees.filter(e => e.status === 'Active').length, color: 'emerald' },
                        { label: 'Inactive', val: employees.filter(e => e.status !== 'Active').length, color: 'red' },
                        { label: 'Staff', val: employees.filter(e => e.category === 'Staff').length, color: 'blue' },
                        { label: 'Contractual', val: employees.filter(e => e.category === 'Contractual').length, color: 'purple' },
                    ].map(({ label, val, color }) => (
                        <div key={label} className={`bg-${color}-50 border border-${color}-200 rounded-lg px-4 py-2 flex items-center gap-2`}>
                            <span className={`text-xl font-black text-${color}-700`}>{val}</span>
                            <span className={`text-xs font-bold text-${color}-600`}>{label}</span>
                        </div>
                    ))}
                </div>

                {/* Employee table */}
                {empLoading ? (
                    <div className="py-20 text-center text-slate-500">Loading employees…</div>
                ) : filteredEmployees.length === 0 ? (
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center">
                        <Users size={48} className="mx-auto text-slate-300 mb-4" />
                        <h3 className="text-lg font-bold text-slate-700">No Employees Found</h3>
                        <p className="text-slate-500 text-sm mt-1">Adjust your search or filter, or add a new employee.</p>
                    </div>
                ) : (
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200 text-sm">
                            <thead className="bg-slate-50">
                                <tr>
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Bio ID</th>
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Name</th>
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Role / Dept</th>
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Category</th>
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Gender</th>
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Contact</th>
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Shift</th>
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">DOJ</th>
                                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">Status</th>
                                    <th className="px-4 py-3"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                                {filteredEmployees.map(emp => (
                                    <tr key={emp.id} className="hover:bg-pink-50/20 transition-colors">
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-xs font-bold border border-slate-200">
                                                <Fingerprint size={11} className="text-pink-500" />{emp.biometric_id || '—'}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <div className="font-bold text-slate-900">{emp.first_name} {emp.last_name}</div>
                                            {emp.dob && <div className="text-xs text-slate-400">DOB: {fmtDate(emp.dob)}</div>}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <div className="font-medium text-slate-800">{emp.role || emp.designation || '—'}</div>
                                            <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                                                <Building2 size={11} />{emp.department || '—'}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <span className={`px-2 py-0.5 rounded text-xs font-bold
                                                ${emp.category === 'Contractual' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'}`}>
                                                {emp.category || 'Staff'}
                                            </span>
                                            {emp.category === 'Contractual' && emp.contractor_name && (
                                                <div className="text-xs text-slate-400 mt-0.5 truncate max-w-[120px]">{emp.contractor_name}</div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{emp.gender || '—'}</td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            {emp.phone && (
                                                <div className="flex items-center gap-1 text-xs text-slate-600">
                                                    <Phone size={11} className="text-slate-400" />{emp.phone}
                                                </div>
                                            )}
                                            {emp.email && (
                                                <div className="flex items-center gap-1 text-xs text-slate-400 mt-0.5">
                                                    <Mail size={11} />{emp.email}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                                            {emp.shifts?.name || '—'}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <div className="text-xs text-slate-600 flex items-center gap-1">
                                                <Calendar size={11} className="text-slate-400" />
                                                {fmtDate(emp.doj || emp.joining_date)}
                                            </div>
                                            {emp.exit_date && (
                                                <div className="text-xs text-red-400 mt-0.5">Exit: {fmtDate(emp.exit_date)}</div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center whitespace-nowrap">
                                            <span className={`px-2 py-0.5 rounded-full text-xs font-bold
                                                ${emp.status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                                                {emp.status}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <button
                                                onClick={() => openEditEmp(emp)}
                                                className="p-1.5 text-slate-400 hover:text-pink-600 hover:bg-pink-50 rounded-lg transition-colors"
                                            >
                                                <Edit2 size={14} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* ════════ ADD / EDIT EMPLOYEE MODAL ════════ */}
            {showEmpModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-start justify-center z-50 p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl my-6">
                        <div className="bg-slate-900 px-6 py-4 flex justify-between items-center rounded-t-2xl sticky top-0 z-10">
                            <h3 className="text-lg font-bold text-white flex items-center gap-2">
                                <UserPlus size={18} className="text-pink-400" />
                                {editEmp ? 'Edit Employee' : 'Add New Employee'}
                            </h3>
                            <button onClick={() => setShowEmpModal(false)} className="text-slate-400 hover:text-white"><X size={20} /></button>
                        </div>

                        <form onSubmit={handleSaveEmp} className="p-6 space-y-6">
                            {/* ── Personal Information ── */}
                            <section>
                                <h4 className="text-xs font-bold text-pink-600 uppercase tracking-widest mb-3 pb-1.5 border-b border-pink-100">
                                    Personal Information
                                </h4>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <Field label="First Name" required>
                                        <input required type="text" value={empForm.first_name}
                                            onChange={e => setEmpForm({ ...empForm, first_name: e.target.value })} className={inp} />
                                    </Field>
                                    <Field label="Last Name">
                                        <input type="text" value={empForm.last_name}
                                            onChange={e => setEmpForm({ ...empForm, last_name: e.target.value })} className={inp} />
                                    </Field>
                                    <Field label="Biometric ID" required>
                                        <input required type="text" value={empForm.biometric_id}
                                            onChange={e => setEmpForm({ ...empForm, biometric_id: e.target.value })}
                                            className={inp} placeholder="e.g. 101" />
                                    </Field>
                                    <Field label="Gender">
                                        <select value={empForm.gender} onChange={e => {
                                            const gender = e.target.value;
                                            let rate = empForm.basic_salary;
                                            if (empForm.category === 'Contractual' && empForm.role) {
                                                const isFemale = gender?.toLowerCase() === 'female';
                                                if (isFemale) {
                                                    const rateMapF = { Unskilled: 400, 'Semi-skilled': 430, Skilled: 630 };
                                                    if (rateMapF[empForm.role]) rate = rateMapF[empForm.role];
                                                } else {
                                                    const rateMapM = { Unskilled: 500, 'Semi-skilled': 550, Skilled: 600, 'High skill': 840 };
                                                    if (rateMapM[empForm.role]) rate = rateMapM[empForm.role];
                                                }
                                            }
                                            setEmpForm({ ...empForm, gender, basic_salary: rate });
                                        }} className={sel}>
                                            <option value="">Select</option>
                                            <option>Male</option><option>Female</option><option>Other</option>
                                        </select>
                                    </Field>
                                    <Field label="Date of Birth">
                                        <input type="date" value={empForm.dob}
                                            onChange={e => setEmpForm({ ...empForm, dob: e.target.value })} className={inp} />
                                    </Field>
                                    <Field label="State">
                                        <input type="text" value={empForm.state}
                                            onChange={e => setEmpForm({ ...empForm, state: e.target.value })}
                                            className={inp} placeholder="e.g. Maharashtra" />
                                    </Field>
                                </div>
                            </section>

                            {/* ── Documents ── */}
                            <section>
                                <h4 className="text-xs font-bold text-pink-600 uppercase tracking-widest mb-3 pb-1.5 border-b border-pink-100">
                                    Documents
                                </h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <Field label="Aadhaar Number">
                                        <input type="text" maxLength={12} value={empForm.aadhaar}
                                            onChange={e => setEmpForm({ ...empForm, aadhaar: e.target.value.replace(/\D/g, '') })}
                                            className={inp} placeholder="12-digit number" />
                                    </Field>
                                    <Field label="PAN Number">
                                        <input type="text" maxLength={10} value={empForm.pan}
                                            onChange={e => setEmpForm({ ...empForm, pan: e.target.value.toUpperCase() })}
                                            className={inp} placeholder="ABCDE1234F" />
                                    </Field>
                                    <Field label="Bank Name">
                                        <input type="text" value={empForm.bank_name}
                                            onChange={e => setEmpForm({ ...empForm, bank_name: e.target.value })}
                                            className={inp} placeholder="e.g. Bank of Baroda" />
                                    </Field>
                                    <Field label="Bank A/C No.">
                                        <input type="text" value={empForm.bank_account_no}
                                            onChange={e => setEmpForm({ ...empForm, bank_account_no: e.target.value.replace(/\D/g, '') })}
                                            className={inp} placeholder="Account Number" />
                                    </Field>
                                    <Field label="UAN No.">
                                        <input type="text" value={empForm.uan_no}
                                            onChange={e => setEmpForm({ ...empForm, uan_no: e.target.value.replace(/\D/g, '') })}
                                            className={inp} placeholder="12-digit UAN" />
                                    </Field>
                                    <Field label="ESIC No.">
                                        <input type="text" value={empForm.esic_no}
                                            onChange={e => setEmpForm({ ...empForm, esic_no: e.target.value.replace(/\D/g, '') })}
                                            className={inp} placeholder="17-digit ESIC" />
                                    </Field>
                                </div>
                            </section>

                            {/* ── Employment Details ── */}
                            <section>
                                <h4 className="text-xs font-bold text-pink-600 uppercase tracking-widest mb-3 pb-1.5 border-b border-pink-100">
                                    Employment Details
                                </h4>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <Field label="Role / Designation">
                                        {empForm.category === 'Contractual' ? (
                                            <select value={empForm.role}
                                                onChange={e => {
                                                    const role = e.target.value;
                                                    let rate = empForm.basic_salary;
                                                    const isFemale = empForm.gender?.toLowerCase() === 'female';
                                                    if (isFemale) {
                                                        const rateMapF = { Unskilled: 400, 'Semi-skilled': 430, Skilled: 630 };
                                                        if (rateMapF[role]) rate = rateMapF[role];
                                                    } else {
                                                        const rateMapM = { Unskilled: 500, 'Semi-skilled': 550, Skilled: 600, 'High skill': 840 };
                                                        if (rateMapM[role]) rate = rateMapM[role];
                                                    }
                                                    setEmpForm({ ...empForm, role, designation: role, basic_salary: rate });
                                                }}
                                                className={sel}>
                                                <option value="">Select Role</option>
                                                <option>Unskilled</option>
                                                <option>Semi-skilled</option>
                                                <option>Skilled</option>
                                                <option>High skill</option>
                                            </select>
                                        ) : (
                                            <input type="text" value={empForm.role}
                                                onChange={e => setEmpForm({ ...empForm, role: e.target.value, designation: e.target.value })}
                                                className={inp} placeholder="e.g. Machine Operator" />
                                        )}
                                    </Field>
                                    <Field label="Department">
                                        <select value={empForm.department} onChange={e => setEmpForm({ ...empForm, department: e.target.value })} className={sel}>
                                            <option value="">Select Dept</option>
                                            {['Production', 'Quality', 'Stores', 'Accounts', 'Purchase', 'Management', 'HR', 'Dispatch'].map(d => (
                                                <option key={d}>{d}</option>
                                            ))}
                                        </select>
                                    </Field>
                                    <Field label="Category" required>
                                        <select value={empForm.category} onChange={e => setEmpForm({ ...empForm, category: e.target.value })} className={sel}>
                                            <option value="Staff">Staff</option>
                                            <option value="Contractual">Contractual</option>
                                        </select>
                                    </Field>
                                    {empForm.category === 'Contractual' && (
                                        <Field label="Contractor / Agency Name" className="md:col-span-2">
                                            <input type="text" value={empForm.contractor_name}
                                                onChange={e => setEmpForm({ ...empForm, contractor_name: e.target.value })}
                                                className={inp} placeholder="Name of the contractor or agency" />
                                        </Field>
                                    )}
                                    <Field label="Shift">
                                        <select value={empForm.shift_id} onChange={e => setEmpForm({ ...empForm, shift_id: e.target.value })} className={sel}>
                                            <option value="">No shift assigned</option>
                                            {shifts.map(s => (
                                                <option key={s.id} value={s.id}>{s.name} ({s.start_time}–{s.end_time})</option>
                                            ))}
                                        </select>
                                    </Field>
                                    <Field label="Status">
                                        <select value={empForm.status} onChange={e => setEmpForm({ ...empForm, status: e.target.value })} className={sel}>
                                            <option value="Active">Active</option>
                                            <option value="Inactive">Inactive</option>
                                        </select>
                                    </Field>
                                    <Field label="Date of Joining" required>
                                        <input required type="date" value={empForm.doj}
                                            onChange={e => setEmpForm({ ...empForm, doj: e.target.value, joining_date: e.target.value })} className={inp} />
                                    </Field>
                                    <Field label="Exit Date">
                                        <input type="date" value={empForm.exit_date}
                                            onChange={e => setEmpForm({ ...empForm, exit_date: e.target.value })} className={inp} />
                                    </Field>
                                    <Field label={empForm.category === 'Contractual' ? 'Rate (₹/day)' : 'Gross Salary (₹)'}>
                                        <input type="number" min="0" value={empForm.basic_salary}
                                            onChange={e => setEmpForm({ ...empForm, basic_salary: e.target.value })}
                                            className={`${inp} ${empForm.category === 'Contractual' ? 'bg-slate-100 font-bold text-purple-700' : ''}`} placeholder="0" />
                                        {empForm.category === 'Contractual' && (
                                            <p className="text-xs text-slate-400 mt-1">Auto-filled based on skill and gender, but editable.</p>
                                        )}
                                    </Field>
                                </div>
                            </section>

                            {/* ── Contact ── */}
                            <section>
                                <h4 className="text-xs font-bold text-pink-600 uppercase tracking-widest mb-3 pb-1.5 border-b border-pink-100">
                                    Contact Information
                                </h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <Field label="Phone Number">
                                        <input type="tel" value={empForm.phone}
                                            onChange={e => setEmpForm({ ...empForm, phone: e.target.value })}
                                            className={inp} placeholder="10-digit mobile" />
                                    </Field>
                                    <Field label="Email Address">
                                        <input type="email" value={empForm.email}
                                            onChange={e => setEmpForm({ ...empForm, email: e.target.value })} className={inp} />
                                    </Field>
                                </div>
                            </section>

                            {/* Footer */}
                            <div className="flex justify-between border-t border-slate-100 pt-4">
                                <div>
                                    {editEmp && (
                                        <button type="button" onClick={handleDeleteEmp} disabled={empSubmitting}
                                            className="px-4 py-2 font-bold text-red-600 hover:bg-red-50 hover:text-red-700 rounded-lg transition-colors flex items-center gap-2">
                                            <Trash2 size={15} /> Delete
                                        </button>
                                    )}
                                </div>
                                <div className="flex gap-3">
                                    <button type="button" onClick={() => setShowEmpModal(false)}
                                        className="px-4 py-2 font-bold text-slate-600 hover:text-slate-900 transition-colors">
                                        Cancel
                                    </button>
                                    <button type="submit" disabled={empSubmitting}
                                        className="bg-pink-600 hover:bg-pink-700 text-white px-6 py-2 rounded-lg font-bold shadow-sm transition-colors disabled:opacity-50 flex items-center gap-2">
                                        <Save size={15} />
                                        {empSubmitting ? 'Saving…' : (editEmp ? 'Update Employee' : 'Add Employee')}
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}
