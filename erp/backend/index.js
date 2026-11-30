require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const excelJS = require('exceljs');

const app = express();
app.use(cors());
app.use(express.json());

const supabaseUrl = process.env.SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || 'placeholder_key';
const supabase = createClient(supabaseUrl, supabaseKey);

app.get('/export-excel', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('production_reports')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Supabase error:', error);
            return res.status(500).json({ error: error.message });
        }

        const workbook = new excelJS.Workbook();
        const worksheet = workbook.addWorksheet('Daily Production Report');

        // Styles
        const headerStyle = {
            font: { bold: true, color: { argb: 'FFFFFFFF' } },
            fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F81BD' } },
            alignment: { horizontal: 'center' }
        };

        // Title & Logo Area
        worksheet.mergeCells('A1:O2');
        const titleCell = worksheet.getCell('A1');
        titleCell.value = 'COMPANY NAME - DAILY PRODUCTION REPORT';
        titleCell.font = { size: 16, bold: true };
        titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

        // Define columns
        worksheet.columns = [
            { header: 'Date', key: 'date', width: 12 },
            { header: 'Shift', key: 'shift', width: 8 },
            { header: 'Machine', key: 'machine_no', width: 10 },
            { header: 'Operator', key: 'operator_name', width: 20 },
            { header: 'Part No', key: 'part_no', width: 15 },
            { header: 'Barcode', key: 'barcode', width: 20 },
            { header: 'Prod/Hr', key: 'prod_per_hr', width: 10 },
            { header: 'Actual Prod', key: 'actual_production', width: 12 },
            { header: 'Avail Hrs', key: 'available_hours', width: 10 },
            { header: 'Rec. Rej', key: 'rejection', width: 10 },
            { header: 'End Pcs', key: 'end_pieces', width: 10 },
            { header: 'Output Hrs', key: 'output_hours', width: 12 },
            { header: 'Util %', key: 'utilization', width: 10 },
            { header: 'Why Reason', key: 'why_reason', width: 18 },
            { header: 'Remarks', key: 'remarks', width: 25 },
        ];

        // Apply styles to header row
        const headerRow = worksheet.getRow(3);
        headerRow.eachCell((cell) => {
            cell.style = headerStyle;
        });

        // Add Data Rows
        let totalProdHr = 0;
        let totalActual = 0;
        let totalOutputHrs = 0;
        let totalUtil = 0;

        data.forEach((item) => {
            worksheet.addRow({
                date: item.date,
                shift: item.shift,
                machine_no: item.machine_no,
                operator_name: item.operator_name,
                part_no: item.part_no,
                barcode: item.barcode,
                prod_per_hr: item.prod_per_hr,
                actual_production: item.actual_production,
                available_hours: item.available_hours,
                rejection: item.rejection,
                end_pieces: item.end_pieces,
                output_hours: item.output_hours,
                utilization: item.utilization,
                why_reason: item.why_reason || '',
                remarks: item.remarks || '',
            });

            totalProdHr += (item.prod_per_hr || 0);
            totalActual += (item.actual_production || 0);
            totalOutputHrs += (item.output_hours || 0);
            totalUtil += (item.utilization || 0);
        });

        // Totals
        const totalRows = data.length > 0 ? data.length : 1;
        const avgOutputHrs = (totalOutputHrs / totalRows).toFixed(2);
        const avgUtil = (totalUtil / totalRows).toFixed(2);

        worksheet.addRow([]);
        const summaryRow = worksheet.addRow({
            operator_name: 'TOTALS / AVG',
            prod_per_hr: totalProdHr,
            actual_production: totalActual,
            output_hours: avgOutputHrs,
            utilization: avgUtil
        });
        summaryRow.font = { bold: true };
        summaryRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };

        // Absent Operators section
        worksheet.addRow([]);
        worksheet.addRow(['Absent Operators:']);
        if (data.length > 0 && data[0].absent_operators) {
           worksheet.addRow([data[0].absent_operators.join(', ')]);
        }

        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
            'Content-Disposition',
            'attachment; filename=' + 'Daily_Production_Report.xlsx'
        );

        await workbook.xlsx.write(res);
        res.status(200).end();

    } catch (err) {
        console.error('Export error:', err);
        res.status(500).json({ error: 'Failed to export excel' });
    }
});

app.post('/notify-manual-attendance', async (req, res) => {
    try {
        const { employee_name, date, start_time, end_time, duration, reason } = req.body;
        
        // Fetch all hr and admin users who have telegram_chat_id
        const { data, error } = await supabase
            .from('user_approvals')
            .select('telegram_chat_id')
            .not('telegram_chat_id', 'is', null)
            .neq('telegram_chat_id', '')
            .or('role.eq.hr,role.eq.admin,email.eq.admin@gabril.com');

        if (error) {
            console.error('Supabase error fetching chat IDs:', error);
            return res.status(500).json({ error: error.message });
        }

        const chatIds = data.map(d => d.telegram_chat_id);
        if (chatIds.length === 0) {
            return res.status(200).json({ message: 'No Telegram Chat IDs found for HR or Admin' });
        }

        const message = `
⚠️ *Manual Attendance Update* ⚠️
*Employee:* ${employee_name}
*Date:* ${date}
*Time:* ${start_time} to ${end_time}
*Duration:* ${duration} hours
*Reason:* ${reason}

🔗 [View in HR Portal](https://gabrildpr.vercel.app/)
        `.trim();

        const botToken = process.env.TELEGRAM_BOT_TOKEN;
        if (!botToken) {
            return res.status(500).json({ error: 'Telegram Bot Token not configured on server' });
        }

        const sendPromises = chatIds.map(chatId => {
            const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
            return fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    text: message,
                    parse_mode: 'Markdown'
                })
            }).then(response => response.json());
        });

        const results = await Promise.all(sendPromises);
        res.status(200).json({ message: 'Notifications sent', results });
    } catch (err) {
        console.error('Notification error:', err);
        res.status(500).json({ error: 'Failed to send notifications' });
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Backend server running on port ${PORT}`));
