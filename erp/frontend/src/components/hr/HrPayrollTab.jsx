import React, { useState, useEffect, useCallback } from 'react';
import { Briefcase, Calendar, ChevronDown, Printer, Save, Download, FileText, Info, X, Clock } from 'lucide-react';
import { StatusBadge, fmtTime } from './hrUtils';
import { supabase } from '../../supabaseClient';

// ── Constants ──────────────────────────────────────────────────────────────────
const NOW = new Date();
const THIS_MONTH = `${NOW.getFullYear()}-${String(NOW.getMonth() + 1).padStart(2, '0')}`;
const PAGE_SIZE = 1000;

const DEFAULT_PAYROLL_COLS = {
    grossSalary: true, basicFixed: true, hraFixed: true, convFixed: true, medFixed: true, specialFixed: true,
    presentDays: true, weeklyOff: true, paidLeaves: true, paidHolidays: true, totalWdays: true, otHours: true, lateMins: true,
    basicAmount: true, hraAmount: true, convAmount: true, specialAmount: true, otAmount: true, attendanceBonus: true, totalEarnings: true,
    latePenalty: true, pTax: true, empPf: true, empEsic: true, esiInsurance: true, lwfEmp: true, lwfEmployer: true,
    salaryAdvance: true, salaryAdvanceRecovery: true, totalDeductions: true, netSalary: true,
};

// ── Pure utility functions ─────────────────────────────────────────────────────

/** Paginate through a Supabase query and return all rows. */
async function fetchAllPages(queryFn) {
    let rows = [], offset = 0;
    while (true) {
        const { data, error } = await queryFn(offset);
        if (error) { console.error('fetchAllPages:', error); break; }
        rows = rows.concat(data || []);
        if (!data || data.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
    }
    return rows;
}

/** Convert number to Indian words (payslip use). */
function numToWords(num) {
    const a = ['', 'one ', 'two ', 'three ', 'four ', 'five ', 'six ', 'seven ', 'eight ',
        'nine ', 'ten ', 'eleven ', 'twelve ', 'thirteen ', 'fourteen ', 'fifteen ',
        'sixteen ', 'seventeen ', 'eighteen ', 'nineteen '];
    const b = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    const s = num.toString();
    if (s.length > 9) return 'overflow';
    const n = ('000000000' + s).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
    if (!n) return '';
    let str = '';
    str += n[1] != 0 ? (a[+n[1]] || b[n[1][0]] + ' ' + a[n[1][1]]) + 'crore ' : '';
    str += n[2] != 0 ? (a[+n[2]] || b[n[2][0]] + ' ' + a[n[2][1]]) + 'lakh ' : '';
    str += n[3] != 0 ? (a[+n[3]] || b[n[3][0]] + ' ' + a[n[3][1]]) + 'thousand ' : '';
    str += n[4] != 0 ? (a[+n[4]] || b[n[4][0]] + ' ' + a[n[4][1]]) + 'hundred ' : '';
    str += n[5] != 0 ? ((str !== '') ? 'and ' : '') + (a[+n[5]] || b[n[5][0]] + ' ' + a[n[5][1]]) + 'only ' : '';
    return str.toUpperCase().trim();
}

/** Split a float into { int, arr } for payslip rendering. */
function splitVal(v) {
    const num = parseFloat(v) || 0;
    return { int: Math.round(num), arr: Math.abs(num - Math.floor(num)).toFixed(2).slice(1) };
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function HrPayrollTab({ employees, companyHolidays, employeeLeaves }) {
    // ── Local state ──────────────────────────────────────────────────────────
    const [payrollMonth, setPayrollMonth] = useState(THIS_MONTH);
    const [payrollType, setPayrollType] = useState('staff'); // 'staff' | 'contractual'
    const [payrollData, setPayrollData] = useState([]);
    const [payrollLoading, setPayrollLoading] = useState(false);
    const [payrollSearch, setPayrollSearch] = useState('');
    const [contractualSummaryAdvance, setContractualSummaryAdvance] = useState(0);
    const [showColDropdown, setShowColDropdown] = useState(false);
    const [lateDetailModal, setLateDetailModal] = useState(null);

    const [payrollCols, setPayrollCols] = useState(() => {
        try {
            const saved = localStorage.getItem('dpr_payroll_cols');
            if (saved) {
                const parsed = JSON.parse(saved);
                // Always ensure newly-added cols default to true
                return { ...DEFAULT_PAYROLL_COLS, ...parsed };
            }
        } catch (_) { /* ignore */ }
        return DEFAULT_PAYROLL_COLS;
    });

    useEffect(() => {
        localStorage.setItem('dpr_payroll_cols', JSON.stringify(payrollCols));
    }, [payrollCols]);

    const toggleCol = useCallback((col) => {
        setPayrollCols(prev => ({ ...prev, [col]: !prev[col] }));
    }, []);

    // ── Compute payroll ──────────────────────────────────────────────────────
    const computePayroll = useCallback(async () => {
        if (!employees.length) return;
        setPayrollLoading(true);
        try {
            const [yyyy, mm] = payrollMonth.split('-').map(Number);
            const from = `${payrollMonth}-01`;
            // Calendar-safe last-day calculation (no string re-parsing)
            const daysInMonth = new Date(yyyy, mm, 0).getDate();
            const to = `${payrollMonth}-${String(daysInMonth).padStart(2, '0')}`;

            // Thursday count for weekly-off calculation
            let thursdayCount = 0;
            for (let d = 1; d <= daysInMonth; d++) {
                if (new Date(yyyy, mm - 1, d).getDay() === 4) thursdayCount++;
            }

            // ── Fetch data in parallel ────────────────────────────────────────
            const [attData, leaveData, savedPayroll] = await Promise.all([
                fetchAllPages((offset) =>
                    supabase.from('attendance_daily')
                        .select('biometric_id, employee_id, attendance_date, status, normal_hours, ot_hours, total_hours, late_mins, early_mins, manual_reason')
                        .gte('attendance_date', from)
                        .lte('attendance_date', to)
                        .range(offset, offset + PAGE_SIZE - 1)
                ),
                fetchAllPages((offset) =>
                    supabase.from('employee_leaves')
                        .select('employee_id, leave_date, leave_type')
                        .gte('leave_date', from)
                        .lte('leave_date', to)
                        .range(offset, offset + PAGE_SIZE - 1)
                ),
                supabase.from('payroll_records').select('*').eq('payroll_month', payrollMonth),
            ]);

            const savedMap = {};
            (savedPayroll.data || []).forEach(p => { savedMap[p.employee_id] = p; });

            const monthHolidays = companyHolidays.filter(h => h.holiday_date.startsWith(payrollMonth)).length;

            const computed = employees
                .filter(e => e.status === 'Active' || e.basic_salary > 0)
                .map(emp => {
                    const myAtt = attData.filter(a =>
                        String(a.biometric_id).trim() === String(emp.biometric_id).trim() || a.employee_id === emp.id
                    );

                    let presentDays = 0, totalOTHours = 0;
                    myAtt.forEach(a => {
                        if (a.status === 'Present' || a.status === 'Late' || a.manual_reason) presentDays += 1;
                        else if (a.status === 'Half Day') presentDays += 0.5;
                        totalOTHours += (a.ot_hours || 0);
                    });
                    presentDays = parseFloat(presentDays.toFixed(2));

                    const totalLateMins  = myAtt.reduce((s, a) => s + (a.late_mins || 0), 0);
                    const totalEarlyMins = myAtt.reduce((s, a) => s + (a.early_mins || 0), 0);
                    const totalLateEarlyMins = totalLateMins + totalEarlyMins;

                    const paidLeavesCount = employeeLeaves.filter(l => l.employee_id === emp.id && l.leave_type === 'PL').length;
                    const weeklyOff = emp.category !== 'Contractual' ? thursdayCount : 0;
                    const payableDays = parseFloat((presentDays + monthHolidays + weeklyOff + paidLeavesCount).toFixed(2));

                    // Leave balance (accrued 1.5 days/month after 6 months of service)
                    let leaveBalance = 0;
                    if (emp.doj || emp.joining_date) {
                        const doj = new Date(emp.doj || emp.joining_date);
                        const refDate = new Date(`${payrollMonth}-01`);
                        const diffMonths = Math.ceil(Math.abs(refDate - doj) / (1000 * 60 * 60 * 24 * 30));
                        if (diffMonths > 6) leaveBalance = (diffMonths - 6) * 1.5;
                    }

                    const gross = emp.basic_salary || 0;
                    const basicFixed   = gross * 0.50;
                    const hraFixed     = gross * 0.40;
                    const convFixed    = gross * 0.05;
                    const specialFixed = gross * 0.05;
                    const medFixed     = 0;

                    const f = (v) => daysInMonth > 0 ? v / daysInMonth * payableDays : 0;
                    const basicAmount   = f(basicFixed);
                    const hraAmount     = f(hraFixed);
                    const convAmount    = f(convFixed);
                    const specialAmount = f(specialFixed);

                    const requiredDays = daysInMonth - weeklyOff - monthHolidays;
                    const bonusAmount  = presentDays >= requiredDays ? (emp.category === 'Contractual' ? 200 : 400) : 0;

                    const shiftNameLower = emp.shifts?.name?.trim().toLowerCase() || '';
                    const isOTShift  = ['1st shift', 'evening shift'].includes(shiftNameLower);
                    const finalOTHours = isOTShift ? totalOTHours : 0;
                    const otAmount   = gross > 0 && daysInMonth > 0 ? (gross / daysInMonth / 8 * finalOTHours) : 0;

                    const totalEarnings = basicAmount + hraAmount + convAmount + specialAmount + bonusAmount + otAmount;

                    // Late/early deduction
                    let lateDeductionDays = 0;
                    if (totalLateEarlyMins > 50)  lateDeductionDays = 0.5;
                    else if (totalLateEarlyMins >= 30) lateDeductionDays = 0.25;
                    const latePenaltyAmount = daysInMonth > 0 ? gross / daysInMonth * lateDeductionDays : 0;

                    // Statutory deductions (saved values take precedence)
                    const pTax    = savedMap[emp.id]?.p_tax      ?? (emp.gender?.toUpperCase() === 'MALE' ? (gross > 9999 ? 200 : gross > 7499 ? 175 : 0) : 0);
                    const empPf   = savedMap[emp.id]?.emp_pf     ?? Math.round(basicAmount * 0.12);
                    const empEsic = savedMap[emp.id]?.emp_esic   ?? (gross < 21000 ? Math.round(gross * 0.0325) : 0);
                    const esiInsurance         = savedMap[emp.id]?.esi_insurance          ?? 0;
                    const lwfEmp               = savedMap[emp.id]?.lwf_emp                ?? 0;
                    const lwfEmployer          = savedMap[emp.id]?.lwf_employer           ?? 0;
                    const salaryAdvance        = savedMap[emp.id]?.salary_advance         ?? 0;
                    const salaryAdvanceRecovery = savedMap[emp.id]?.salary_advance_recovery ?? 0;

                    const totalDeductions = Number(pTax) + Number(empPf) + Number(empEsic) + Number(esiInsurance) + Number(lwfEmp) + Number(lwfEmployer) + Number(salaryAdvanceRecovery);
                    const netPayable = totalEarnings - totalDeductions;

                    const r = (v) => parseFloat(v.toFixed(2));
                    return {
                        ...emp,
                        presentDays, weeklyOff, paidLeaves: paidLeavesCount,
                        leaveBalance: r(leaveBalance), holidays: monthHolidays,
                        totalLateMins, totalEarlyMins, totalLateEarlyMins,
                        payableDays,
                        basicFixed: r(basicFixed), hraFixed: r(hraFixed), convFixed: r(convFixed),
                        specialFixed: r(specialFixed), medFixed: r(medFixed),
                        basicAmount: r(basicAmount), hraAmount: r(hraAmount), convAmount: r(convAmount),
                        specialAmount: r(specialAmount), bonusAmount: r(bonusAmount),
                        otHours: r(finalOTHours), otAmount: r(otAmount), totalEarnings: r(totalEarnings),
                        latePenaltyAmount: savedMap[emp.id]?.late_penalty_amount ?? Math.round(latePenaltyAmount),
                        pTax, empPf, empEsic, esiInsurance, lwfEmp, lwfEmployer,
                        salaryAdvance, salaryAdvanceRecovery,
                        totalDeductions: r(totalDeductions), netPayable: r(netPayable),
                        isSaved: !!savedMap[emp.id],
                        attendanceRecords: myAtt,
                    };
                });

            setPayrollData(computed);
        } catch (err) {
            console.error('computePayroll error:', err);
        } finally {
            setPayrollLoading(false);
        }
    }, [employees, companyHolidays, employeeLeaves, payrollMonth]);

    // Recompute whenever key inputs change and employees are loaded
    useEffect(() => {
        if (employees.length > 0) computePayroll();
    }, [computePayroll]);

    // ── Handlers ─────────────────────────────────────────────────────────────
    const handlePayrollEdit = useCallback((empId, field, value) => {
        setPayrollData(prev => prev.map(p => {
            if (p.id !== empId) return p;
            const updated = { ...p, [field]: Number(value) || 0 };

            if (field === 'paidLeaves') {
                const [yyyy, mm] = payrollMonth.split('-').map(Number);
                const dim = new Date(yyyy, mm, 0).getDate();
                updated.payableDays = parseFloat((updated.presentDays + updated.holidays + updated.weeklyOff + updated.paidLeaves).toFixed(2));
                const g = updated.basic_salary || 0;
                const f = (v) => dim > 0 ? parseFloat((v / dim * updated.payableDays).toFixed(2)) : 0;
                updated.basicAmount   = f(g * 0.50);
                updated.hraAmount     = f(g * 0.40);
                updated.convAmount    = f(g * 0.05);
                updated.specialAmount = f(g * 0.05);
                updated.empPf = Math.round(updated.basicAmount * 0.12);
                updated.totalEarnings = parseFloat((updated.basicAmount + updated.hraAmount + updated.convAmount + updated.specialAmount + updated.bonusAmount + updated.otAmount).toFixed(2));
            }

            updated.totalDeductions = parseFloat(
                (Number(updated.pTax) + Number(updated.empPf) + Number(updated.empEsic) + Number(updated.esiInsurance) +
                 Number(updated.lwfEmp) + Number(updated.lwfEmployer) + Number(updated.salaryAdvanceRecovery) + Number(updated.otherDeductions || 0)).toFixed(2)
            );
            updated.netPayable = parseFloat((updated.totalEarnings - updated.totalDeductions).toFixed(2));
            return updated;
        }));
    }, [payrollMonth]);

    const handleSavePayroll = useCallback(async () => {
        const payload = payrollData.map(p => ({
            employee_id: p.id,
            payroll_month: payrollMonth,
            gross_salary: p.basic_salary || 0,
            present_days: p.presentDays,
            paid_holidays: p.holidays,
            paid_leaves_used: p.paidLeaves,
            payable_days: p.payableDays,
            ot_hours: p.otHours,
            basic_amount: p.basicAmount,
            hra_amount: p.hraAmount,
            conv_amount: p.convAmount,
            special_amount: p.specialAmount,
            bonus_amount: p.bonusAmount,
            ot_amount: p.otAmount,
            net_payable: p.netPayable,
            late_penalty_amount: p.latePenaltyAmount || 0,
            p_tax: p.pTax,
            emp_pf: p.empPf,
            emp_esic: p.empEsic,
            esi_insurance: p.esiInsurance,
            lwf_emp: p.lwfEmp,
            lwf_employer: p.lwfEmployer,
            salary_advance: p.salaryAdvance,
            salary_advance_recovery: p.salaryAdvanceRecovery,
            total_deductions: p.totalDeductions,
        }));
        const { error } = await supabase.from('payroll_records').upsert(payload, { onConflict: 'employee_id,payroll_month' });
        if (error) {
            alert('Error saving payroll: ' + error.message);
        } else {
            alert('Payroll saved successfully!');
            computePayroll();
        }
    }, [payrollData, payrollMonth, computePayroll]);

    const handleExportPayroll = useCallback(() => {
        const headers = ['Employee Name', 'Bio ID', 'Gross Salary', 'Present Days', 'Paid Holidays', 'Paid Leaves', 'Payable Days', 'Basic', 'HRA', 'Conv', 'Special', 'Bonus', 'OT Hours', 'OT Amount', 'Net Payable'];
        const rows = payrollData.map(p => [
            `${p.first_name} ${p.last_name}`, p.biometric_id, p.basic_salary, p.presentDays,
            p.holidays, p.paidLeaves, p.payableDays, p.basicAmount, p.hraAmount,
            p.convAmount, p.specialAmount, p.bonusAmount, p.otHours, p.otAmount, p.netPayable,
        ]);
        const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const link = Object.assign(document.createElement('a'), { href: encodeURI(csv), download: `Payroll_${payrollMonth}.csv` });
        document.body.appendChild(link);
        link.click();
        link.remove();
    }, [payrollData, payrollMonth]);

    const handlePrintPayslips = useCallback(() => {
        const filtered = payrollData.filter(p => payrollType === 'staff' ? p.category !== 'Contractual' : p.category === 'Contractual');
        if (!filtered.length) { alert('No payroll data to print.'); return; }

        const [y, m] = payrollMonth.split('-');
        const daysInMonth = new Date(+y, +m, 0).getDate();
        const monthName = new Date(+y, +m - 1).toLocaleString('default', { month: 'long', year: 'numeric' }).toUpperCase();

        let html = `<html><head><title>Payslips - ${monthName}</title><style>
            @media print { .page-break { page-break-after: always; } body { -webkit-print-color-adjust: exact; margin:0; padding:0; } }
            * { box-sizing: border-box; font-size: 11px !important; }
            body { font-family: 'Times New Roman', Times, serif; color: #000; margin: 12px; }
            .slip { border: 2px solid #000; margin-bottom: 20px; }
            .bb { border-bottom: 1px solid #000; } .br { border-right: 1px solid #000; }
            .b  { font-weight: bold; } .r { text-align: right; } .c { text-align: center; } .l { text-align: left; }
            table { border-collapse: collapse; width: 100%; }
            .sal-tbl th { border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 3px 6px; }
            .sal-tbl td { padding: 2px 6px; vertical-align: top; }
            .sal-tbl tfoot td { border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 3px 6px; font-weight: bold; }
        </style></head><body>`;

        filtered.forEach((p, idx) => {
            const e = employees.find(emp => emp.id === p.id) || {};
            const pageBreakClass = idx < filtered.length - 1 ? 'page-break' : '';
            const absentDays = Math.max(0, daysInMonth - (p.presentDays || 0) - (p.holidays || 0) - (p.paidLeaves || 0) - (p.weeklyOff || 0));

            const basicRateInt = Math.round((e.basic_salary || 0) * 0.5);
            const hraRateInt   = Math.round((e.basic_salary || 0) * 0.4);
            const otherRateInt = Math.round((e.basic_salary || 0) - basicRateInt - hraRateInt);

            const basic    = splitVal(p.basicAmount || 0);
            const hra      = splitVal(p.hraAmount || 0);
            const otherAlw = splitVal(p.category === 'Contractual' ? (p.otherAlw || 0) : ((p.convAmount || 0) + (p.specialAmount || 0)));
            const grossE   = splitVal(p.totalEarnings || 0);
            const pf       = splitVal(p.empPf || 0);
            const pt       = splitVal(p.pTax || 0);
            const esic     = splitVal(p.empEsic || 0);
            const lwf      = splitVal(p.lwfEmp || 0);
            const ins      = splitVal(p.esiInsurance || 0);
            const otherDed = splitVal(p.otherDed || p.salaryAdvanceRecovery || 0);
            const totalDed = splitVal(p.totalDed || p.totalDeductions || 0);
            const netPay   = Math.round(p.netPayable || 0);

            const earn = (label, rateInt, sv) => `<td class="b">${label}</td><td class="r">${rateInt !== null ? rateInt : ''}</td><td class="r">${sv.int}</td><td class="r br">${sv.arr}</td>`;
            const earnBlank = () => `<td></td><td></td><td></td><td class="br"></td>`;
            const ded = (label, sv) => `<td class="b" style="padding-left:10px;">${label}</td><td class="r">${sv.int}</td><td class="r">${sv.arr}</td>`;
            const dedZero = (label) => `<td class="b" style="padding-left:10px;">${label}</td><td class="r">0</td><td class="r">.00</td>`;

            html += `<div class="${pageBreakClass} slip">`;
            html += `<div class="bb" style="display:flex;align-items:center;padding:4px 8px;">
                <div style="width:170px;flex-shrink:0;"><img src="${window.location.origin}/GABRIL-LOGO-removebg.png" style="height:55px;display:block;" /></div>
                <div style="flex:1;text-align:center;font-weight:bold;padding-right:170px;">GABRIL INDUSTRIES PVT. LTD.</div>
            </div>`;
            html += `<div class="bb c b" style="padding:3px 8px;">
                <div>B-6 &amp; B-12, S.No. 146/A/2, PARAMVEER INDUSTRIAL COMPLEX,</div>
                <div>PIRANGUT, TAL. MULSHI, DIST. PUNE - 412115.</div>
            </div>`;
            html += `<div class="bb" style="display:flex;align-items:center;padding:4px 10px;gap:20px;">
                <div><span class="b">PAYMENT SLIP :</span>&nbsp;&nbsp;<span class="b">${monthName}</span></div>
                <div style="margin-left:20px;"><span class="b">PAN No. :</span>&nbsp;&nbsp;${e.pan || ''}</div>
                <div style="margin-left:auto;"><span class="b">Bank A/c Details :</span>&nbsp;${e.bank_account_no || ''}&nbsp;&nbsp;${e.bank_name || ''}</div>
            </div>`;
            html += `<div style="display:flex;padding:4px 10px;">
                <div style="flex:1;"><span class="b">Employee Name :</span> ${e.first_name || ''} ${e.last_name || ''}</div>
                <div style="flex:1;"><span class="b">Designation :</span> ${e.designation || ''}</div>
                <div style="flex:1;"><span class="b">UAN No. :</span> ${e.uan_no || ''}</div>
            </div>`;
            html += `<div class="bb" style="display:flex;padding:4px 10px;padding-bottom:8px;">
                <div style="flex:1;"><span class="b">Employee Code :</span> ${e.biometric_id || ''}</div>
                <div style="flex:1;"><span class="b">Department :</span> ${e.department || ''}</div>
                <div style="flex:1;"><span class="b">ESIC No. :</span> ${e.esic_no || ''}</div>
            </div>`;
            html += `<div class="bb" style="display:flex;align-items:flex-start;">
                <div class="b" style="width:100px;padding:8px;">Attendance</div>
                <div style="flex:1;display:grid;grid-template-columns:repeat(3,1fr);padding:4px 0;">
                    <div style="display:flex;align-items:center;padding:2px 4px;"><span class="b" style="min-width:90px;text-align:right;padding-right:6px;">Present Days :</span><span style="min-width:36px;text-align:center;">${p.presentDays || 0}</span></div>
                    <div style="display:flex;align-items:center;padding:2px 4px;"><span class="b" style="min-width:90px;text-align:right;padding-right:6px;">Paid Leaves :</span><span style="min-width:36px;text-align:center;">${parseFloat(p.paidLeaves || 0).toFixed(2)}</span></div>
                    <div style="display:flex;align-items:center;padding:2px 4px;"><span class="b" style="min-width:90px;text-align:right;padding-right:6px;">Absent Days :</span><span style="min-width:36px;text-align:center;">${parseFloat(absentDays).toFixed(1)}</span></div>
                    <div style="display:flex;align-items:center;padding:2px 4px;"><span class="b" style="min-width:90px;text-align:right;padding-right:6px;">Weekly Off :</span><span style="min-width:36px;text-align:center;">${p.weeklyOff || 0}</span></div>
                    <div style="display:flex;align-items:center;padding:2px 4px;"><span class="b" style="min-width:90px;text-align:right;padding-right:6px;">C/Offs :</span><span style="min-width:36px;text-align:center;">0.00</span></div>
                    <div style="display:flex;align-items:center;padding:2px 4px;"><span class="b" style="min-width:90px;text-align:right;padding-right:6px;">Adjust Days :</span><span style="min-width:36px;text-align:center;">0.00</span></div>
                    <div style="display:flex;align-items:center;padding:2px 4px;"><span class="b" style="min-width:90px;text-align:right;padding-right:6px;">Paid Holidays :</span><span style="min-width:36px;text-align:center;">${p.holidays || 0}</span></div>
                    <div style="display:flex;align-items:center;padding:2px 4px;"><span class="b" style="min-width:90px;text-align:right;padding-right:6px;">OutDoor Dutys :</span><span style="min-width:36px;text-align:center;">0.00</span></div>
                    <div style="display:flex;align-items:center;padding:2px 4px;"><span class="b" style="min-width:90px;text-align:right;padding-right:6px;">Payable Days :</span><span style="min-width:36px;text-align:center;">${parseFloat(p.payableDays || 0).toFixed(1)}</span></div>
                </div>
            </div>`;
            html += `<table class="sal-tbl">
                <thead><tr>
                    <th style="width:18%;text-align:left;"></th>
                    <th style="width:11%;" class="r">SALARY RATE</th>
                    <th style="width:11%;" class="r">EARNINGS</th>
                    <th style="width:9%;border-right:1px solid #000;" class="r">ARREARS</th>
                    <th style="width:26%;text-align:left;padding-left:10px;">DEDUCTION</th>
                    <th style="width:13%;" class="r">&nbsp;</th>
                    <th style="width:12%;" class="r">ARREARS</th>
                </tr></thead>
                <tbody>
                    <tr>${earn('Basic', basicRateInt, basic)}${ded('P. F.', pf)}</tr>
                    <tr>${earn('D. A.', 0, { int: 0, arr: '.00' })}${ded('P. T.', pt)}</tr>
                    <tr>${earn('H. R. A.', hraRateInt, hra)}${ded('E. S. I. C.', esic)}</tr>
                    <tr>${earnBlank()}${ded('L. W. F.', lwf)}</tr>
                    <tr>${earnBlank()}${ded('INSURANCE', ins)}</tr>
                    <tr>${earn('Other All.', otherRateInt, otherAlw)}${dedZero('SHOES &amp; UNIFORM')}</tr>
                    <tr>${earnBlank()}${dedZero('TDS')}</tr>
                    <tr>${earnBlank()}${ded('OTHER DED.', otherDed)}</tr>
                    <tr><td colspan="4" style="padding:20px 0;border-right:1px solid #000;"></td><td colspan="3"></td></tr>
                </tbody>
                <tfoot><tr>
                    <td class="b">GROSS EARNINGS :</td><td></td>
                    <td class="r">${grossE.int}</td>
                    <td class="r" style="border-right:1px solid #000;">${grossE.arr}</td>
                    <td class="b" style="padding-left:10px;">TOTAL DEDUCTION :</td>
                    <td class="r">${totalDed.int}</td>
                    <td class="r">${totalDed.arr}</td>
                </tr></tfoot>
            </table>`;
            html += `<div class="bb" style="padding:10px 14px;">
                <div style="display:flex;align-items:baseline;margin-bottom:8px;">
                    <span class="b" style="min-width:160px;">NET PAID RS. :</span>
                    <span class="b" style="margin-left:60px;">${netPay}</span>
                </div>
                <div style="display:flex;align-items:baseline;">
                    <span class="b" style="min-width:160px;">NET PAID IN WORDS :</span>
                    <span class="b" style="margin-left:40px;">${numToWords(netPay) || ''}</span>
                </div>
            </div>`;
            html += `<div class="c b" style="padding:8px;">This is a system-generated salary slip and does not require a signature.</div>`;
            html += `</div>`;
        });

        html += `</body></html>`;
        const win = window.open('', '_blank');
        if (!win) { alert('Please allow popups to print payslips.'); return; }
        win.document.write(html);
        win.document.close();
        setTimeout(() => win.print(), 500);
    }, [payrollData, payrollType, payrollMonth, employees]);

    // ── Render ────────────────────────────────────────────────────────────────
    const openLateDetailModal = (empRecord) => setLateDetailModal({ emp: empRecord, attRows: empRecord.attendanceRecords || [] });

    return (
        <div className="space-y-5">
            {/* Controls */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-wrap gap-4 items-center justify-between">
                <div>
                    <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                        <Briefcase size={20} className="text-pink-500" /> Payroll Management
                    </h2>
                    <p className="text-sm text-slate-500 mt-0.5">Automated salary calculation based on attendance.</p>
                </div>
                <div className="flex gap-3 flex-wrap items-center">
                    {/* Staff / Contractual toggle */}
                    <div className="flex rounded-lg border border-slate-200 overflow-hidden text-sm font-bold">
                        <button onClick={() => setPayrollType('staff')} className={`px-4 py-2 transition-colors ${payrollType === 'staff' ? 'bg-pink-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>Staff</button>
                        <button onClick={() => setPayrollType('contractual')} className={`px-4 py-2 transition-colors ${payrollType === 'contractual' ? 'bg-purple-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>Contractual</button>
                    </div>
                    <input type="month" value={payrollMonth} onChange={e => setPayrollMonth(e.target.value)}
                        className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                    <div className="flex items-center gap-2 border border-emerald-200 bg-emerald-50 rounded-lg px-3 py-2">
                        <Calendar size={14} className="text-emerald-600" />
                        <label className="text-sm font-bold text-emerald-800">Auto Holidays:</label>
                        <span className="font-black text-emerald-700">{companyHolidays.filter(h => h.holiday_date.startsWith(payrollMonth)).length}</span>
                    </div>
                    <input type="text" placeholder="Search employee…" value={payrollSearch} onChange={e => setPayrollSearch(e.target.value)}
                        className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none w-48" />
                    {payrollType === 'staff' && (
                        <div className="relative">
                            <button onClick={() => setShowColDropdown(!showColDropdown)} className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 px-4 py-2 rounded-lg text-sm font-bold shadow-sm flex items-center gap-2 transition-colors">
                                Columns <ChevronDown size={16} />
                            </button>
                            {showColDropdown && (
                                <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 shadow-xl rounded-lg z-50 p-3 max-h-96 overflow-y-auto">
                                    <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">Column Visibility</h4>
                                    {Object.entries(payrollCols).map(([key, isVisible]) => (
                                        <label key={key} className="flex items-center gap-2 py-1 cursor-pointer">
                                            <input type="checkbox" checked={isVisible} onChange={() => toggleCol(key)} className="rounded text-pink-600 focus:ring-pink-500" />
                                            <span className="text-sm text-slate-700">{key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())}</span>
                                        </label>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                    <button onClick={handlePrintPayslips} className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm flex items-center gap-2 transition-colors"><Printer size={16} /> Print Payslips</button>
                    <button onClick={handleSavePayroll} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm flex items-center gap-2 transition-colors"><Save size={16} /> Save</button>
                    <button onClick={handleExportPayroll} className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm flex items-center gap-2 transition-colors"><Download size={16} /> Export</button>
                </div>
            </div>

            {/* Rules */}
            <div className="bg-pink-50 border border-pink-100 rounded-xl p-4 text-sm text-slate-600">
                <strong className="text-slate-800">Payroll Rules:</strong>
                <ul className="list-disc pl-5 mt-1 space-y-0.5">
                    <li><span className="font-bold text-pink-600">Present Days</span> are calculated as <code className="bg-pink-100 px-1 rounded text-pink-800">Total Normal Hours / 8.0</code>.</li>
                    <li><span className="font-bold text-emerald-600">Leave Accrual</span>: 1.5 days/month starting 6 months after Date of Joining.</li>
                    <li><span className="font-bold text-blue-600">Bonus</span>: ₹400 added if actual present days ≥ required days.</li>
                    <li><span className="font-bold text-purple-600">OT Amount</span>: <code className="bg-purple-100 px-1 rounded text-purple-800">(Gross / Days in Month) / 8.0 × OT Hours</code>.</li>
                </ul>
            </div>

            {/* Payroll Table */}
            {payrollLoading ? (
                <div className="py-20 text-center text-slate-500">Calculating payroll…</div>
            ) : payrollType === 'contractual' ? (() => {
                // ── Contractual Payroll Table ─────────────────────────────────
                const contractualData = payrollData.filter(p =>
                    p.category === 'Contractual' &&
                    (!payrollSearch || `${p.first_name} ${p.last_name}`.toLowerCase().includes(payrollSearch.toLowerCase()))
                );
                if (contractualData.length === 0) return (
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center">
                        <FileText size={48} className="mx-auto text-slate-300 mb-4" />
                        <h3 className="text-lg font-bold text-slate-700">No Contractual Employees</h3>
                        <p className="text-slate-500 text-sm mt-1">No active contractual employees found for this month.</p>
                    </div>
                );
                const cData = contractualData.map(p => {
                    const rate = p.basic_salary || 0;
                    const pd   = p.presentDays;
                    const otH  = p.otHours;
                    const pdAmt    = parseFloat((rate * pd).toFixed(2));
                    const otAmt    = parseFloat((otH / 8 * rate).toFixed(2));
                    const bonus    = p.bonusAmount || 0;
                    const total    = parseFloat((pdAmt + otAmt + bonus).toFixed(2));
                    const gross    = pdAmt;
                    const basic    = parseFloat((gross / 2).toFixed(2));
                    const hra      = parseFloat((gross * 0.4).toFixed(2));
                    const otherAlw = parseFloat((gross - basic - hra).toFixed(2));
                    const gender   = p.gender?.toUpperCase();
                    const pTax     = gender === 'MALE' ? (gross > 9999 ? 200 : gross > 7499 ? 175 : 0) : 0;
                    const empPf    = parseFloat((basic * 0.12).toFixed(2));
                    const empEsic  = parseFloat((gross * 0.0075).toFixed(2));
                    const esiInsurance  = p.esiInsurance || 0;
                    const lwfEmp        = p.lwfEmp || 0;
                    const lwfEmployer   = p.lwfEmployer || 0;
                    const advRec        = p.salaryAdvanceRecovery || 0;
                    const otherDed      = p.otherDeductions || 0;
                    const totalDed      = parseFloat((pTax + empPf + empEsic + esiInsurance + lwfEmp + advRec + otherDed).toFixed(2));
                    const netPayable    = parseFloat((total - totalDed).toFixed(2));
                    return { ...p, rate, pdAmt, otAmt, bonus, total, gross, basic, hra, otherAlw, pTax, empPf, empEsic, esiInsurance, lwfEmp, lwfEmployer, advRec, otherDed, totalDed, netPayable };
                });
                return (
                    <div className="space-y-4">
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto pb-4">
                            <table className="min-w-max divide-y divide-slate-200 text-sm">
                                <thead className="bg-slate-50">
                                    <tr>
                                        <th rowSpan="2" className="px-4 py-2 text-left text-xs font-bold text-slate-500 uppercase border-r border-slate-200 bg-slate-100">Employee</th>
                                        <th colSpan="2" className="px-4 py-2 text-center text-xs font-bold text-slate-500 uppercase border-r border-slate-200 bg-slate-100">Attendance</th>
                                        <th colSpan="4" className="px-4 py-2 text-center text-xs font-bold text-slate-500 uppercase border-r border-slate-200 bg-slate-100">Earnings</th>
                                        <th rowSpan="2" className="px-4 py-2 text-right text-xs font-bold text-slate-700 uppercase bg-yellow-100 border-r border-slate-200">Total Earned</th>
                                        <th colSpan="4" className="px-4 py-2 text-center text-xs font-bold text-slate-500 uppercase border-r border-slate-200 bg-slate-100">Salary Breakdown</th>
                                        <th colSpan="9" className="px-4 py-2 text-center text-xs font-bold text-red-600 uppercase border-r border-slate-200 bg-red-50">Deductions</th>
                                        <th rowSpan="2" className="px-4 py-2 text-right text-xs font-bold text-blue-700 uppercase bg-blue-100">Net Payable</th>
                                    </tr>
                                    <tr>
                                        <th className="px-4 py-2 text-center text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Present Days</th>
                                        <th className="px-4 py-2 text-center text-xs font-bold text-slate-500 uppercase border-r border-slate-200 whitespace-nowrap">OT Hours</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Rate</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">PD Amt</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">OT Amt</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase border-r border-slate-200 whitespace-nowrap">Bonus</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase border-l border-slate-200 whitespace-nowrap">Gross</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Basic</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">HRA</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase border-r border-slate-200 whitespace-nowrap">Other Alw.</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-red-500 uppercase whitespace-nowrap">P Tax</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-red-500 uppercase whitespace-nowrap">Emp PF</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-red-500 uppercase whitespace-nowrap">Emp ESIC</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-red-500 uppercase whitespace-nowrap">ESI/Ins</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-red-500 uppercase whitespace-nowrap">LWF Emp</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-red-500 uppercase whitespace-nowrap">LWF Empr</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-red-500 uppercase whitespace-nowrap">Canteen Ded.</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-red-500 uppercase whitespace-nowrap">Other Ded.</th>
                                        <th className="px-4 py-2 text-right text-xs font-bold text-red-500 uppercase border-r border-slate-200 whitespace-nowrap">Total Ded.</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                    {cData.map(p => (
                                        <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                                            <td className="px-4 py-2 whitespace-nowrap border-r border-slate-200">
                                                <div className="font-bold text-slate-900">{p.first_name} {p.last_name}</div>
                                                <div className="text-[10px] text-purple-500 font-bold">{p.role || '—'}</div>
                                            </td>
                                            <td className="px-4 py-2 text-center font-medium">{p.presentDays}</td>
                                            <td className="px-4 py-2 text-center text-purple-600 font-medium border-r border-slate-200">{p.otHours > 0 ? `${p.otHours}h` : '—'}</td>
                                            <td className="px-4 py-2 text-right font-bold text-slate-700">₹{p.rate}</td>
                                            <td className="px-4 py-2 text-right text-slate-600">₹{p.pdAmt}</td>
                                            <td className="px-4 py-2 text-right text-slate-600">{p.otAmt > 0 ? `₹${p.otAmt}` : '—'}</td>
                                            <td className="px-4 py-2 text-right text-emerald-600 border-r border-slate-200">{p.bonus > 0 ? `₹${p.bonus}` : '—'}</td>
                                            <td className="px-4 py-2 text-right font-bold text-slate-800 bg-yellow-50 border-r border-slate-200">₹{p.total}</td>
                                            <td className="px-4 py-2 text-right border-l border-slate-200 text-slate-600">₹{p.gross}</td>
                                            <td className="px-4 py-2 text-right text-slate-600">₹{p.basic}</td>
                                            <td className="px-4 py-2 text-right text-slate-600">₹{p.hra}</td>
                                            <td className="px-4 py-2 text-right text-slate-600 border-r border-slate-200">₹{p.otherAlw}</td>
                                            <td className="px-4 py-2 text-right text-red-600">{p.pTax > 0 ? `₹${p.pTax}` : '—'}</td>
                                            <td className="px-4 py-2 text-right text-red-600">{p.empPf > 0 ? `₹${p.empPf}` : '—'}</td>
                                            <td className="px-4 py-2 text-right text-red-600">{p.empEsic > 0 ? `₹${p.empEsic}` : '—'}</td>
                                            <td className="px-4 py-2"><input type="number" min="0" step="0.5" value={p.esiInsurance || 0} onChange={e => handlePayrollEdit(p.id, 'esiInsurance', Number(e.target.value))} className="w-16 px-1 py-1 text-center border border-slate-300 focus:border-pink-500 outline-none rounded text-xs" /></td>
                                            <td className="px-4 py-2"><input type="number" min="0" step="0.5" value={p.lwfEmp || 0} onChange={e => handlePayrollEdit(p.id, 'lwfEmp', Number(e.target.value))} className="w-16 px-1 py-1 text-center border border-slate-300 focus:border-pink-500 outline-none rounded text-xs" /></td>
                                            <td className="px-4 py-2"><input type="number" min="0" step="0.5" value={p.lwfEmployer || 0} onChange={e => handlePayrollEdit(p.id, 'lwfEmployer', Number(e.target.value))} className="w-16 px-1 py-1 text-center border border-slate-300 focus:border-pink-500 outline-none rounded text-xs" /></td>
                                            <td className="px-4 py-2"><input type="number" min="0" step="0.5" value={p.advRec || 0} onChange={e => handlePayrollEdit(p.id, 'salaryAdvanceRecovery', Number(e.target.value))} className="w-16 px-1 py-1 text-center border border-slate-300 focus:border-pink-500 outline-none rounded text-xs" /></td>
                                            <td className="px-4 py-2"><input type="number" min="0" step="0.5" value={p.otherDed || 0} onChange={e => handlePayrollEdit(p.id, 'otherDeductions', Number(e.target.value))} className="w-16 px-1 py-1 text-center border border-slate-300 focus:border-pink-500 outline-none rounded text-xs" /></td>
                                            <td className="px-4 py-2 text-right font-bold text-red-700 border-r border-slate-200 bg-red-50/50">₹{p.totalDed}</td>
                                            <td className="px-4 py-2 text-right font-black text-blue-700 bg-blue-50 text-base">₹{p.netPayable}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Contractual Summary Table */}
                        <div className="mt-8 max-w-2xl bg-white border border-slate-300 rounded-sm shadow-sm overflow-hidden text-sm">
                            {(() => {
                                const sumNetPayable  = cData.reduce((a, p) => a + p.netPayable, 0);
                                const sumGross       = cData.reduce((a, p) => a + p.gross, 0);
                                const sumBasic       = cData.reduce((a, p) => a + p.basic, 0);
                                const sumEsic        = cData.reduce((a, p) => a + (p.empEsic || 0), 0);
                                const sumPf          = cData.reduce((a, p) => a + (p.empPf || 0), 0);
                                const sumLwfEmployer = cData.reduce((a, p) => a + (p.lwfEmployer || 0), 0);
                                const sumLwfEmployee = cData.reduce((a, p) => a + (p.lwfEmp || 0), 0);

                                const esiEmployer    = sumGross * 0.0325;
                                const esiEmployee    = sumEsic;
                                const serviceCharges = Math.round(sumNetPayable * 0.05);
                                const pfEmployer     = sumBasic * 0.1325;
                                const pfEmployee     = sumPf;
                                const taxableAmount  = sumNetPayable + esiEmployer + esiEmployee + serviceCharges + pfEmployer + pfEmployee + sumLwfEmployer + sumLwfEmployee;
                                const cgst           = Math.round(taxableAmount * 0.09);
                                const sgst           = Math.round(taxableAmount * 0.09);
                                const grossAmount    = taxableAmount + cgst + sgst;
                                const tds            = Math.round(taxableAmount * 0.01);
                                const finalNetPayable = grossAmount - tds + Number(contractualSummaryAdvance);
                                const fmt = (n) => new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

                                const Row = ({ label, val, cls = '' }) => (
                                    <tr className={cls}>
                                        <td className="px-4 py-2 border-r border-slate-300">{label}</td>
                                        <td className="px-4 py-2 text-right">{val}</td>
                                    </tr>
                                );

                                return (
                                    <table className="w-full divide-y divide-slate-300 border-collapse">
                                        <thead>
                                            <tr>
                                                <th className="px-4 py-2 text-left font-black text-slate-800 border-r border-slate-300">Labour Charges</th>
                                                <th className="px-4 py-2 text-right font-black text-slate-800">—</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-300 font-bold text-slate-800">
                                            <Row label="Total Amount" val={fmt(sumNetPayable)} cls="bg-yellow-300" />
                                            <Row label="ESI @ 3.25%" val={fmt(esiEmployer)} />
                                            <Row label="Employees Share ESI @ 0.75%" val={fmt(esiEmployee)} />
                                            <Row label="Service Charges @ 5%" val={fmt(serviceCharges)} />
                                            <Row label="Provident Fund Employer Share" val={fmt(pfEmployer)} />
                                            <Row label="Provident Fund Employees Share" val={fmt(pfEmployee)} />
                                            <Row label="LWF Employer share" val={sumLwfEmployer > 0 ? fmt(sumLwfEmployer) : '—'} />
                                            <Row label="LWF Employee Share" val={sumLwfEmployee > 0 ? fmt(sumLwfEmployee) : '—'} />
                                            <Row label="Taxable Amount" val={fmt(taxableAmount)} cls="bg-yellow-300" />
                                            <Row label="CGST 9.00%" val={fmt(cgst)} />
                                            <Row label="SGST 9.00%" val={fmt(sgst)} />
                                            <Row label="GROSS AMOUNT" val={fmt(grossAmount)} cls="bg-yellow-300" />
                                            <Row label="TDS 1%" val={fmt(tds)} />
                                            <tr>
                                                <td className="px-4 py-2 border-r border-slate-300">Advance / Fine / Balance Amount</td>
                                                <td className="px-2 py-1 text-right">
                                                    <input type="number"
                                                        className="w-full px-2 py-1 text-right font-bold text-slate-800 outline-none focus:ring-2 focus:ring-pink-500 rounded bg-slate-50 border border-slate-300"
                                                        value={contractualSummaryAdvance || ''}
                                                        onChange={e => setContractualSummaryAdvance(e.target.value)} />
                                                </td>
                                            </tr>
                                            <Row label="Net Payable" val={fmt(finalNetPayable)} cls="bg-blue-300" />
                                        </tbody>
                                    </table>
                                );
                            })()}
                        </div>
                    </div>
                );
            })() : payrollData.filter(p => p.category !== 'Contractual').length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center">
                    <FileText size={48} className="mx-auto text-slate-300 mb-4" />
                    <h3 className="text-lg font-bold text-slate-700">No Eligible Employees</h3>
                    <p className="text-slate-500 text-sm mt-1">Ensure employees are marked 'Active' and have a Basic Salary set.</p>
                </div>
            ) : (
                <div className="space-y-8">
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto pb-4">
                        <table className="min-w-max divide-y divide-slate-200 text-sm">
                            <thead className="bg-slate-50">
                                <tr>
                                    <th rowSpan="2" className="px-4 py-2 text-left text-xs font-bold text-slate-500 uppercase border-r border-slate-200">Employee</th>
                                    {(payrollCols.grossSalary || payrollCols.basicFixed || payrollCols.hraFixed || payrollCols.convFixed || payrollCols.medFixed || payrollCols.specialFixed) && (
                                        <th colSpan={[payrollCols.grossSalary, payrollCols.basicFixed, payrollCols.hraFixed, payrollCols.convFixed, payrollCols.medFixed, payrollCols.specialFixed].filter(Boolean).length} className="px-4 py-2 text-center text-xs font-bold text-slate-700 uppercase border-r border-slate-200 bg-slate-100">Fixed Salary</th>
                                    )}
                                    {(payrollCols.presentDays || payrollCols.weeklyOff || payrollCols.paidLeaves || payrollCols.paidHolidays || payrollCols.totalWdays || payrollCols.otHours || payrollCols.lateMins) && (
                                        <th colSpan={[payrollCols.presentDays, payrollCols.weeklyOff, payrollCols.paidLeaves, payrollCols.paidHolidays, payrollCols.totalWdays, payrollCols.otHours, payrollCols.lateMins].filter(Boolean).length} className="px-4 py-2 text-center text-xs font-bold text-slate-700 uppercase border-r border-slate-200 bg-slate-100">Attendance</th>
                                    )}
                                    {(payrollCols.basicAmount || payrollCols.hraAmount || payrollCols.convAmount || payrollCols.specialAmount || payrollCols.otAmount || payrollCols.attendanceBonus || payrollCols.totalEarnings) && (
                                        <th colSpan={[payrollCols.basicAmount, payrollCols.hraAmount, payrollCols.convAmount, payrollCols.specialAmount, payrollCols.otAmount, payrollCols.attendanceBonus, payrollCols.totalEarnings].filter(Boolean).length} className="px-4 py-2 text-center text-xs font-bold text-slate-700 uppercase border-r border-slate-200 bg-emerald-50">Earnings</th>
                                    )}
                                    {(payrollCols.latePenalty || payrollCols.pTax || payrollCols.empPf || payrollCols.empEsic || payrollCols.esiInsurance || payrollCols.lwfEmp || payrollCols.lwfEmployer || payrollCols.salaryAdvance || payrollCols.salaryAdvanceRecovery || payrollCols.totalDeductions) && (
                                        <th colSpan={[payrollCols.latePenalty, payrollCols.pTax, payrollCols.empPf, payrollCols.empEsic, payrollCols.esiInsurance, payrollCols.lwfEmp, payrollCols.lwfEmployer, payrollCols.salaryAdvance, payrollCols.salaryAdvanceRecovery, payrollCols.totalDeductions].filter(Boolean).length} className="px-4 py-2 text-center text-xs font-bold text-slate-700 uppercase border-r border-slate-200 bg-slate-100">Deductions &amp; Advances</th>
                                    )}
                                    {payrollCols.netSalary && <th rowSpan="2" className="px-4 py-2 text-center text-xs font-bold text-slate-700 uppercase bg-slate-100">Net Pay</th>}
                                </tr>
                                <tr>
                                    {payrollCols.grossSalary && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Gross Salary</th>}
                                    {payrollCols.basicFixed && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Basic</th>}
                                    {payrollCols.hraFixed && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">HRA</th>}
                                    {payrollCols.convFixed && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Conv. Alw.</th>}
                                    {payrollCols.medFixed && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Med. Alw.</th>}
                                    {payrollCols.specialFixed && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase border-r border-slate-200 whitespace-nowrap">Special Alw.</th>}
                                    {payrollCols.presentDays && <th className="px-4 py-2 text-center text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Present Days</th>}
                                    {payrollCols.weeklyOff && <th className="px-4 py-2 text-center text-xs font-bold text-emerald-600 uppercase whitespace-nowrap">Weekly Off</th>}
                                    {payrollCols.paidLeaves && <th className="px-4 py-2 text-center text-xs font-bold text-blue-600 uppercase whitespace-nowrap">Paid Leaves</th>}
                                    {payrollCols.paidHolidays && <th className="px-4 py-2 text-center text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Paid Holidays</th>}
                                    {payrollCols.totalWdays && <th className="px-4 py-2 text-center text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Total W.days</th>}
                                    {payrollCols.otHours && <th className="px-4 py-2 text-center text-xs font-bold text-slate-500 uppercase border-r border-slate-200 whitespace-nowrap">O.T Hours</th>}
                                    {payrollCols.lateMins && <th className="px-4 py-2 text-center text-xs font-bold text-orange-500 uppercase border-r border-slate-200 whitespace-nowrap">Late+Early (mins)</th>}
                                    {payrollCols.basicAmount && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Basic</th>}
                                    {payrollCols.hraAmount && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">HRA</th>}
                                    {payrollCols.convAmount && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Conv. Alw.</th>}
                                    {payrollCols.specialAmount && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Special Alw.</th>}
                                    {payrollCols.otAmount && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">O.T. Amount</th>}
                                    {payrollCols.attendanceBonus && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Att. Bonus</th>}
                                    {payrollCols.totalEarnings && <th className="px-4 py-2 text-right text-xs font-bold text-yellow-800 uppercase border-r border-slate-200 whitespace-nowrap bg-yellow-100/50">Gross Earned</th>}
                                    {payrollCols.latePenalty && <th className="px-4 py-2 text-right text-xs font-bold text-red-500 uppercase whitespace-nowrap">Late/Early Ded.</th>}
                                    {payrollCols.pTax && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">P. Tax</th>}
                                    {payrollCols.empPf && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Emp P.F.</th>}
                                    {payrollCols.empEsic && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Emp ESIC</th>}
                                    {payrollCols.esiInsurance && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">ESI/Ins.</th>}
                                    {payrollCols.lwfEmp && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">LWF Emp</th>}
                                    {payrollCols.lwfEmployer && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">LWF Employer</th>}
                                    {payrollCols.salaryAdvance && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Other Deductions</th>}
                                    {payrollCols.salaryAdvanceRecovery && <th className="px-4 py-2 text-right text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Adv. Rec.</th>}
                                    {payrollCols.totalDeductions && <th className="px-4 py-2 text-right text-xs font-bold text-slate-700 uppercase border-r border-slate-200 bg-yellow-100 whitespace-nowrap">Total Ded.</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                                {payrollData
                                    .filter(p => p.category !== 'Contractual' && (!payrollSearch || `${p.first_name} ${p.last_name}`.toLowerCase().includes(payrollSearch.toLowerCase())))
                                    .map(p => (
                                        <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                                            <td className="px-4 py-2 whitespace-nowrap border-r border-slate-200">
                                                <div className="font-bold text-slate-900">{p.first_name} {p.last_name}</div>
                                                <div className="text-[10px] text-slate-400">{p.isSaved && <span className="text-emerald-500 font-bold">(Saved)</span>}</div>
                                            </td>
                                            {payrollCols.grossSalary && <td className="px-4 py-2 text-right font-medium text-slate-700">₹{p.basic_salary}</td>}
                                            {payrollCols.basicFixed && <td className="px-4 py-2 text-right text-slate-600">₹{p.basicFixed}</td>}
                                            {payrollCols.hraFixed && <td className="px-4 py-2 text-right text-slate-600">₹{p.hraFixed}</td>}
                                            {payrollCols.convFixed && <td className="px-4 py-2 text-right text-slate-600">₹{p.convFixed}</td>}
                                            {payrollCols.medFixed && <td className="px-4 py-2 text-right text-slate-600">₹{p.medFixed}</td>}
                                            {payrollCols.specialFixed && <td className="px-4 py-2 text-right text-slate-600 border-r border-slate-200">₹{p.specialFixed}</td>}
                                            {payrollCols.presentDays && <td className="px-4 py-2 text-center font-medium text-slate-700">{p.presentDays}</td>}
                                            {payrollCols.weeklyOff && <td className="px-4 py-2 text-center font-medium text-emerald-700">{p.weeklyOff}</td>}
                                            {payrollCols.paidLeaves && (
                                                <td className="px-2 py-1">
                                                    <input type="number" min="0" step="0.5" value={p.paidLeaves}
                                                        onChange={e => handlePayrollEdit(p.id, 'paidLeaves', e.target.value)}
                                                        className="w-16 px-1 py-1 text-center border-2 border-blue-300 focus:border-blue-500 outline-none rounded text-xs font-bold text-blue-700 bg-blue-50" />
                                                </td>
                                            )}
                                            {payrollCols.paidHolidays && <td className="px-4 py-2 text-center text-slate-700">{p.holidays}</td>}
                                            {payrollCols.totalWdays && <td className="px-4 py-2 text-center font-bold text-emerald-700">{p.payableDays}</td>}
                                            {payrollCols.otHours && <td className="px-4 py-2 text-center font-bold text-purple-600 border-r border-slate-200">{p.otHours > 0 ? `${p.otHours}h` : '—'}</td>}
                                            {payrollCols.lateMins && (
                                                <td className="px-4 py-2 text-center border-r border-slate-200 cursor-pointer group" onClick={() => openLateDetailModal(p)} title="Click to see per-day breakdown">
                                                    {p.totalLateEarlyMins > 0
                                                        ? <span className={`font-bold underline underline-offset-2 decoration-dotted group-hover:opacity-75 ${p.totalLateEarlyMins > 50 ? 'text-red-600' : p.totalLateEarlyMins >= 30 ? 'text-orange-500' : 'text-slate-600'}`}>
                                                            {p.totalLateEarlyMins}
                                                            <span className="text-[9px] text-slate-400 ml-1">({p.totalLateMins}L+{p.totalEarlyMins}E)</span>
                                                        </span>
                                                        : <span className="text-slate-300">—</span>}
                                                    <Info size={10} className="inline ml-1 text-slate-300 group-hover:text-slate-500" />
                                                </td>
                                            )}
                                            {payrollCols.basicAmount && <td className="px-4 py-2 text-right text-slate-600">₹{p.basicAmount}</td>}
                                            {payrollCols.hraAmount && <td className="px-4 py-2 text-right text-slate-600">₹{p.hraAmount}</td>}
                                            {payrollCols.convAmount && <td className="px-4 py-2 text-right text-slate-600">₹{p.convAmount}</td>}
                                            {payrollCols.specialAmount && <td className="px-4 py-2 text-right text-slate-600">₹{p.specialAmount}</td>}
                                            {payrollCols.otAmount && <td className="px-4 py-2 text-right text-slate-600">{p.otAmount > 0 ? `₹${p.otAmount}` : '—'}</td>}
                                            {payrollCols.attendanceBonus && <td className="px-4 py-2 text-right text-emerald-600">{p.bonusAmount > 0 ? `₹${p.bonusAmount}` : '—'}</td>}
                                            {payrollCols.totalEarnings && <td className="px-4 py-2 text-right font-bold text-slate-800 border-r border-slate-200 bg-yellow-50/50">₹{p.totalEarnings}</td>}
                                            {payrollCols.latePenalty && (
                                                <td className="px-2 py-1">
                                                    <input type="number" min="0" step="1" value={p.latePenaltyAmount || 0}
                                                        onChange={e => handlePayrollEdit(p.id, 'latePenaltyAmount', e.target.value)}
                                                        className="w-20 px-1 py-1 text-center border-2 border-orange-300 focus:border-orange-500 outline-none rounded text-xs font-bold text-orange-700 bg-orange-50"
                                                        title="Late/Early deduction amount (editable)" />
                                                </td>
                                            )}
                                            {payrollCols.pTax && <td className="px-4 py-2 text-right text-slate-600">₹{p.pTax}</td>}
                                            {payrollCols.empPf && <td className="px-4 py-2 text-right text-slate-600">₹{p.empPf}</td>}
                                            {payrollCols.empEsic && <td className="px-4 py-2 text-right text-slate-600">₹{p.empEsic}</td>}
                                            {payrollCols.esiInsurance && <td className="px-2 py-1"><input type="number" className="w-16 px-1 py-1 text-right text-xs border border-slate-200 rounded" value={p.esiInsurance} onChange={e => handlePayrollEdit(p.id, 'esiInsurance', e.target.value)} /></td>}
                                            {payrollCols.lwfEmp && <td className="px-2 py-1"><input type="number" className="w-16 px-1 py-1 text-right text-xs border border-slate-200 rounded" value={p.lwfEmp} onChange={e => handlePayrollEdit(p.id, 'lwfEmp', e.target.value)} /></td>}
                                            {payrollCols.lwfEmployer && <td className="px-2 py-1"><input type="number" className="w-16 px-1 py-1 text-right text-xs border border-slate-200 rounded" value={p.lwfEmployer} onChange={e => handlePayrollEdit(p.id, 'lwfEmployer', e.target.value)} /></td>}
                                            {payrollCols.salaryAdvance && <td className="px-2 py-1"><input type="number" className="w-16 px-1 py-1 text-right text-xs border border-slate-200 rounded" value={p.salaryAdvance} onChange={e => handlePayrollEdit(p.id, 'salaryAdvance', e.target.value)} /></td>}
                                            {payrollCols.salaryAdvanceRecovery && <td className="px-2 py-1"><input type="number" className="w-16 px-1 py-1 text-right text-xs border border-slate-200 rounded" value={p.salaryAdvanceRecovery} onChange={e => handlePayrollEdit(p.id, 'salaryAdvanceRecovery', e.target.value)} /></td>}
                                            {payrollCols.totalDeductions && <td className="px-4 py-2 text-right font-bold text-red-600 border-r border-slate-200 bg-yellow-50/50">₹{p.totalDeductions}</td>}
                                            {payrollCols.netSalary && <td className="px-4 py-2 text-right font-black text-blue-600 bg-blue-50/30">₹{p.netPayable}</td>}
                                        </tr>
                                    ))}
                                {/* Totals Row */}
                                {(() => {
                                    const staffRows = payrollData.filter(p => p.category !== 'Contractual' && (!payrollSearch || `${p.first_name} ${p.last_name}`.toLowerCase().includes(payrollSearch.toLowerCase())));
                                    if (staffRows.length === 0) return null;
                                    const sum = (field) => staffRows.reduce((a, p) => a + (Number(p[field]) || 0), 0);
                                    return (
                                        <tr className="bg-slate-900 text-white font-black text-xs sticky bottom-0">
                                            <td className="px-4 py-3 border-r border-slate-600 whitespace-nowrap">TOTAL ({staffRows.length})</td>
                                            {payrollCols.grossSalary && <td className="px-4 py-3 text-right">₹{sum('basic_salary').toFixed(0)}</td>}
                                            {payrollCols.basicFixed && <td className="px-4 py-3 text-right">₹{sum('basicFixed').toFixed(0)}</td>}
                                            {payrollCols.hraFixed && <td className="px-4 py-3 text-right">₹{sum('hraFixed').toFixed(0)}</td>}
                                            {payrollCols.convFixed && <td className="px-4 py-3 text-right">₹{sum('convFixed').toFixed(0)}</td>}
                                            {payrollCols.medFixed && <td className="px-4 py-3 text-right">₹{sum('medFixed').toFixed(0)}</td>}
                                            {payrollCols.specialFixed && <td className="px-4 py-3 text-right border-r border-slate-600">₹{sum('specialFixed').toFixed(0)}</td>}
                                            {payrollCols.presentDays && <td className="px-4 py-3 text-center">{sum('presentDays').toFixed(1)}</td>}
                                            {payrollCols.weeklyOff && <td className="px-4 py-3 text-center">{sum('weeklyOff').toFixed(0)}</td>}
                                            {payrollCols.paidLeaves && <td className="px-4 py-3 text-center">{sum('paidLeaves').toFixed(0)}</td>}
                                            {payrollCols.paidHolidays && <td className="px-4 py-3 text-center">{sum('holidays').toFixed(0)}</td>}
                                            {payrollCols.totalWdays && <td className="px-4 py-3 text-center">{sum('payableDays').toFixed(1)}</td>}
                                            {payrollCols.otHours && <td className="px-4 py-3 text-center border-r border-slate-600">{sum('otHours').toFixed(2)}h</td>}
                                            {payrollCols.lateMins && <td className="px-4 py-3 text-center border-r border-slate-600">{sum('totalLateEarlyMins')}m</td>}
                                            {payrollCols.basicAmount && <td className="px-4 py-3 text-right">₹{sum('basicAmount').toFixed(0)}</td>}
                                            {payrollCols.hraAmount && <td className="px-4 py-3 text-right">₹{sum('hraAmount').toFixed(0)}</td>}
                                            {payrollCols.convAmount && <td className="px-4 py-3 text-right">₹{sum('convAmount').toFixed(0)}</td>}
                                            {payrollCols.specialAmount && <td className="px-4 py-3 text-right">₹{sum('specialAmount').toFixed(0)}</td>}
                                            {payrollCols.otAmount && <td className="px-4 py-3 text-right">₹{sum('otAmount').toFixed(0)}</td>}
                                            {payrollCols.attendanceBonus && <td className="px-4 py-3 text-right">₹{sum('bonusAmount').toFixed(0)}</td>}
                                            {payrollCols.totalEarnings && <td className="px-4 py-3 text-right border-r border-slate-600 bg-yellow-600">₹{sum('totalEarnings').toFixed(0)}</td>}
                                            {payrollCols.latePenalty && <td className="px-4 py-3 text-right text-red-300">₹{sum('latePenaltyAmount').toFixed(0)}</td>}
                                            {payrollCols.pTax && <td className="px-4 py-3 text-right">₹{sum('pTax').toFixed(0)}</td>}
                                            {payrollCols.empPf && <td className="px-4 py-3 text-right">₹{sum('empPf').toFixed(0)}</td>}
                                            {payrollCols.empEsic && <td className="px-4 py-3 text-right">₹{sum('empEsic').toFixed(0)}</td>}
                                            {payrollCols.esiInsurance && <td className="px-4 py-3 text-right">₹{sum('esiInsurance').toFixed(0)}</td>}
                                            {payrollCols.lwfEmp && <td className="px-4 py-3 text-right">₹{sum('lwfEmp').toFixed(0)}</td>}
                                            {payrollCols.lwfEmployer && <td className="px-4 py-3 text-right">₹{sum('lwfEmployer').toFixed(0)}</td>}
                                            {payrollCols.salaryAdvance && <td className="px-4 py-3 text-right">₹{sum('salaryAdvance').toFixed(0)}</td>}
                                            {payrollCols.salaryAdvanceRecovery && <td className="px-4 py-3 text-right">₹{sum('salaryAdvanceRecovery').toFixed(0)}</td>}
                                            {payrollCols.totalDeductions && <td className="px-4 py-3 text-right border-r border-slate-600 bg-red-800">₹{sum('totalDeductions').toFixed(0)}</td>}
                                            {payrollCols.netSalary && <td className="px-4 py-3 text-right bg-blue-700">₹{sum('netPayable').toFixed(0)}</td>}
                                        </tr>
                                    );
                                })()}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Late/Early Detail Modal */}
            {lateDetailModal && (() => {
                const { emp, attRows } = lateDetailModal;
                const fmtMins = (m) => m > 0 ? `${m}m` : '—';
                return (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
                            <div className="bg-slate-900 px-6 py-4 flex items-center justify-between">
                                <div>
                                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                                        <Clock size={18} className="text-orange-400" />
                                        Late/Early Breakdown — {emp.first_name} {emp.last_name}
                                    </h2>
                                    <p className="text-xs text-slate-400 mt-0.5">Payroll month: {payrollMonth} · Bio ID: {emp.biometric_id}</p>
                                </div>
                                <button onClick={() => setLateDetailModal(null)} className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-colors"><X size={20} /></button>
                            </div>
                            <div className="overflow-y-auto flex-1">
                                <table className="min-w-full divide-y divide-slate-200 text-sm">
                                    <thead className="bg-slate-50 sticky top-0">
                                        <tr>
                                            <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Date</th>
                                            <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">Status</th>
                                            <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">First In</th>
                                            <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">Last Out</th>
                                            <th className="px-4 py-3 text-center text-xs font-bold text-orange-500 uppercase">Late (mins)</th>
                                            <th className="px-4 py-3 text-center text-xs font-bold text-blue-500 uppercase">Early (mins)</th>
                                            <th className="px-4 py-3 text-center text-xs font-bold text-slate-700 uppercase">Daily Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {attRows.filter(a => (a.late_mins || 0) + (a.early_mins || 0) > 0).length === 0
                                            ? <tr><td colSpan="7" className="px-4 py-8 text-center text-slate-500">No late/early records for this month.</td></tr>
                                            : attRows.filter(a => (a.late_mins || 0) + (a.early_mins || 0) > 0).map((a, i) => {
                                                const total = (a.late_mins || 0) + (a.early_mins || 0);
                                                return (
                                                    <tr key={i} className="hover:bg-slate-50">
                                                        <td className="px-4 py-3 font-semibold text-slate-800">{new Date(a.attendance_date + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', weekday: 'short' })}</td>
                                                        <td className="px-4 py-3 text-center"><StatusBadge status={a.status} /></td>
                                                        <td className="px-4 py-3 text-center font-mono text-xs text-slate-600">{fmtTime(a.first_in)}</td>
                                                        <td className="px-4 py-3 text-center font-mono text-xs text-slate-600">{fmtTime(a.last_out)}</td>
                                                        <td className="px-4 py-3 text-center font-bold text-orange-500">{fmtMins(a.late_mins)}</td>
                                                        <td className="px-4 py-3 text-center font-bold text-blue-500">{fmtMins(a.early_mins)}</td>
                                                        <td className="px-4 py-3 text-center"><span className="font-black text-sm text-slate-600">{total}m</span></td>
                                                    </tr>
                                                );
                                            })}
                                    </tbody>
                                </table>
                            </div>
                            {(() => {
                                const totalMonthlyMins = attRows.reduce((s, a) => s + (a.late_mins || 0) + (a.early_mins || 0), 0);
                                const deduction = totalMonthlyMins > 50 ? 'Half Day' : totalMonthlyMins >= 30 ? '2 Hours' : 'None';
                                const dedCls = totalMonthlyMins > 50 ? 'text-red-600' : totalMonthlyMins >= 30 ? 'text-orange-500' : 'text-emerald-600';
                                return (
                                    <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                                        <div className="flex flex-col">
                                            <span className="text-xs text-slate-500 mb-1"><strong>Monthly Rule:</strong> 30–50 mins sum = 2 hr deduction · &gt;50 mins sum = Half day deduction</span>
                                            <div className="flex items-baseline gap-2">
                                                <span className="text-sm font-bold text-slate-700">Total Monthly Late/Early:</span>
                                                <span className="text-lg font-black text-slate-900">{totalMonthlyMins} mins</span>
                                                <span className="text-sm font-medium text-slate-500 mx-2">→</span>
                                                <span className="text-sm font-bold text-slate-700">Deduction Applied:</span>
                                                <span className={`text-lg font-black ${dedCls}`}>{deduction}</span>
                                            </div>
                                        </div>
                                        <button onClick={() => setLateDetailModal(null)} className="px-6 py-2 bg-slate-800 text-white rounded-lg font-bold text-sm hover:bg-slate-900 transition-colors">Close</button>
                                    </div>
                                );
                            })()}
                        </div>
                    </div>
                );
            })()}
        </div>
    );
}
