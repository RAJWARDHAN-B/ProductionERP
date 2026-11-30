// Shared utility functions for the Accounts module

export const numberToWords = (amount) => {
    if (!amount || Number(amount) === 0) return 'ZERO RUPEES ONLY';
    const num = Math.floor(Number(amount));
    const paise = Math.round((Number(amount) - num) * 100);
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
        'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
        'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const toW = (n) => {
        if (n === 0) return '';
        if (n < 20) return ones[n] + ' ';
        if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '') + ' ';
        if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred ' + toW(n % 100);
        if (n < 100000) return toW(Math.floor(n / 1000)) + 'Thousand ' + toW(n % 1000);
        if (n < 10000000) return toW(Math.floor(n / 100000)) + 'Lakh ' + toW(n % 100000);
        return toW(Math.floor(n / 10000000)) + 'Crore ' + toW(n % 10000000);
    };
    let words = 'RUPEES ' + toW(num).trim();
    if (paise > 0) words += ' AND ' + toW(paise).trim() + ' PAISE';
    return words + ' ONLY';
};

export const getInvoiceStatus = (inv) => {
    if (inv.status === 'paid') return { label: 'Paid', color: 'bg-emerald-100 text-emerald-800' };

    const grnDate = inv.grn_entries?.grn_date || inv.invoice_date;
    const due = new Date(grnDate);
    due.setDate(due.getDate() + 45);
    const today = new Date();

    const diffTime = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (today > due) {
        return { label: `Overdue by ${Math.abs(diffDays)} days`, color: 'bg-red-100 text-red-800 font-bold border border-red-200 shadow-sm' };
    }

    return { label: `Pending Payment (${diffDays} days left)`, color: 'bg-amber-100 text-amber-800' };
};
