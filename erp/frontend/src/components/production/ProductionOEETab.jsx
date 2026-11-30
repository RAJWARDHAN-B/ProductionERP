import { useState } from 'react';
import { supabase } from '../../supabaseClient';
import { FileSpreadsheet, Download } from 'lucide-react';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

export default function ProductionOEETab({ session }) {
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().substring(0, 7)); // YYYY-MM
  const [selectedShift, setSelectedShift] = useState('both');
  const [isExporting, setIsExporting] = useState(false);
  
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [isExportingYearly, setIsExportingYearly] = useState(false);

  const handleExport = async () => {
    if (!selectedMonth) return alert("Please select a month");
    setIsExporting(true);
    try {
      const [year, month] = selectedMonth.split('-');
      const startDate = `${selectedMonth}-01`;
      const daysInMonth = new Date(year, month, 0).getDate();
      const endDate = `${selectedMonth}-${daysInMonth}`;

      let query = supabase
        .from('production_reports')
        .select('date, machine_no, utilization')
        .gte('date', startDate)
        .lte('date', endDate);

      if (selectedShift !== 'both') {
         query = query.eq('shift', selectedShift);
      }

      const { data, error } = await query;
      if (error) throw error;

      // Group by date and machine
      const dataMap = {};
      const uniqueMachinesSet = new Set();
      
      data.forEach(r => {
        if (!dataMap[r.date]) dataMap[r.date] = {};
        if (!dataMap[r.date][r.machine_no]) {
           dataMap[r.date][r.machine_no] = [];
        }
        dataMap[r.date][r.machine_no].push(Number(r.utilization) || 0);
        if (r.machine_no) uniqueMachinesSet.add(r.machine_no);
      });

      const uniqueMachines = Array.from(uniqueMachinesSet).sort();
      const machineList = uniqueMachines.length > 0 
          ? uniqueMachines 
          : Array.from({length: 24}, (_, i) => `MC-${(i+1).toString().padStart(2, '0')}`);

      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('OEE Report');

      // Add logo
      const logoResp = await fetch('/GABRIL-LOGO-removebg.png');
      const logoBuffer = await logoResp.arrayBuffer();
      const logoId = wb.addImage({ buffer: logoBuffer, extension: 'png' });
      ws.addImage(logoId, {
        tl: { col: 0, row: 0 },
        br: { col: 3, row: 3 },
        editAs: 'oneCell',
      });
      ws.getRow(1).height = 30;
      ws.getRow(2).height = 28;
      ws.getRow(3).height = 28;

      // Titles
      const titleStyle = { bold: true, size: 14 };
      ws.getCell('I2').value = 'Overall Equipment Effectiveness';
      ws.getCell('I2').font = titleStyle;
      ws.getCell('I2').alignment = { horizontal: 'center', vertical: 'middle' };
      ws.mergeCells('I2:N2');

      ws.getCell('V1').value = 'Format No.:- GIPL/PROD/F06';
      ws.getCell('V1').font = { bold: true };
      ws.getCell('V2').value = 'Rev.:- 00';
      ws.getCell('V2').font = { bold: true };

      // Row 4
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const displayMonth = `${monthNames[parseInt(month)-1]}-${year.substring(2)}`;
      ws.getCell('A4').value = displayMonth;
      ws.getCell('A4').font = { bold: true };
      ws.getCell('A4').alignment = { horizontal: 'center', vertical: 'middle' };
      
      ws.getCell('B4').value = selectedShift === 'both' ? 'BOTH SHIFTS' : `SHIFT-${selectedShift.replace('st', '').replace('nd', '')}`;
      ws.getCell('B4').font = { bold: true };
      ws.getCell('B4').alignment = { horizontal: 'center', vertical: 'middle' };

      ws.getCell('V4').value = 'Rev Date : 01-10-2018';
      ws.getCell('V4').font = { bold: true };

      // Row 5 headers
      const headers = ['DATE', ...machineList, 'Total Avg.'];

      const hdrRow = ws.getRow(5);
      headers.forEach((h, i) => {
        const cell = hdrRow.getCell(i + 1);
        cell.value = h;
        cell.font = { bold: true };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.border = {
          top: { style: 'thin' }, bottom: { style: 'thin' },
          left: { style: 'thin' }, right: { style: 'thin' },
        };
      });

      // Rows for each day
      for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${month}-${day.toString().padStart(2, '0')}`;
        const displayDate = `${day.toString().padStart(2, '0')}-${month}-${year}`;
        const rowData = [displayDate];
        
        let sumUtil = 0;
        let countUtil = 0;

        for (let i = 0; i < machineList.length; i++) {
          const mc = machineList[i];
          if (dataMap[dateStr] && dataMap[dateStr][mc]) {
             const utils = dataMap[dateStr][mc];
             const avg = utils.reduce((a,b) => a+b, 0) / utils.length;
             rowData.push(avg);
             sumUtil += avg;
             countUtil++;
          } else {
             rowData.push('');
          }
        }
        
        const totalAvg = countUtil > 0 ? (sumUtil / countUtil) : '';
        rowData.push(totalAvg);

        const row = ws.addRow(rowData);
        
        row.eachCell((cell, colNum) => {
           cell.border = {
             top: { style: 'hair' }, bottom: { style: 'hair' },
             left: { style: 'hair' }, right: { style: 'hair' },
           };
           cell.alignment = { horizontal: 'center', vertical: 'middle' };
           
           if (colNum > 1 && colNum <= machineList.length + 1) { // Machine columns
              const val = cell.value;
              if (typeof val === 'number') {
                 cell.value = `${Math.round(val)}%`;
                 let bgColor = 'FFFFFFFF'; // White default
                 if (val >= 80) bgColor = 'FF00B050'; // Dark Green
                 else if (val >= 71) bgColor = 'FF92D050'; // Light Green
                 else if (val >= 51) bgColor = 'FFFFFF00'; // Yellow
                 else bgColor = 'FFFF0000'; // Red
                 
                 cell.fill = {
                   type: 'pattern',
                   pattern: 'solid',
                   fgColor: { argb: bgColor }
                 };
              }
           } else if (colNum === machineList.length + 2) { // Total Avg
              const val = cell.value;
              if (typeof val === 'number') {
                 cell.value = `${Math.round(val)}%`;
                 cell.font = { bold: true };
              } else if (val === '') {
                 cell.value = '#DIV/0!';
              }
           }
        });
      }

      // Column widths
      ws.getColumn(1).width = 12;
      for (let i = 2; i <= machineList.length + 1; i++) {
         ws.getColumn(i).width = 8;
      }
      ws.getColumn(machineList.length + 2).width = 10;

      const buffer = await wb.xlsx.writeBuffer();
      saveAs(
        new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `OEE_Report_${displayMonth}_Shift${selectedShift}.xlsx`
      );

    } catch (err) {
      console.error(err);
      alert('Failed to generate report: ' + err.message);
    }
    setIsExporting(false);
  };

  const handleExportYearly = async () => {
    if (!selectedYear) return alert("Please select a year");
    setIsExportingYearly(true);
    try {
      const startDate = `${selectedYear}-01-01`;
      const endDate = `${selectedYear}-12-31`;

      const { data, error } = await supabase
        .from('production_reports')
        .select('date, utilization')
        .gte('date', startDate)
        .lte('date', endDate);

      if (error) throw error;

      // Group by month
      const monthlyData = {
         '01': [], '02': [], '03': [], '04': [], '05': [], '06': [],
         '07': [], '08': [], '09': [], '10': [], '11': [], '12': []
      };

      data.forEach(r => {
        const month = r.date.substring(5, 7);
        if (monthlyData[month]) {
           monthlyData[month].push(Number(r.utilization) || 0);
        }
      });

      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Yearly OEE');

      // Add logo
      const logoResp = await fetch('/GABRIL-LOGO-removebg.png');
      const logoBuffer = await logoResp.arrayBuffer();
      const logoId = wb.addImage({ buffer: logoBuffer, extension: 'png' });
      ws.addImage(logoId, {
        tl: { col: 0, row: 0 },
        br: { col: 2, row: 2 },
        editAs: 'oneCell',
      });
      ws.getRow(1).height = 30;
      ws.getRow(2).height = 30;

      // Titles similar to image
      ws.getCell('D1').value = `QUALITY OBJECTIVES FOR ${selectedYear}`;
      ws.getCell('D1').font = { bold: true, size: 16 };
      ws.getCell('D1').alignment = { horizontal: 'center', vertical: 'middle' };
      ws.mergeCells('D1:N2');

      ws.getCell('O1').value = 'Format No: GIPL/MR/F08';
      ws.getCell('O2').value = 'Rev No: 01';

      ws.getCell('A3').value = 'Department Name : Production';
      ws.getCell('A3').font = { bold: true };
      ws.mergeCells('A3:C3');

      ws.getCell('D3').value = `UPDATED ON-${new Date().toLocaleDateString('en-GB').replace(/\//g, '.')}`;
      ws.getCell('D3').alignment = { horizontal: 'center' };
      ws.mergeCells('D3:N3');

      // Headers
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const headerRowData = [
         'Sr.No.', 'Quality Objectives', 'Unit of Measure', 'Frequency', 'Target', 'Source',
         ...monthNames.map(m => `${m}-${selectedYear.substring(2)}`),
         'Average'
      ];

      const hdrRow = ws.getRow(4);
      headerRowData.forEach((h, i) => {
         const cell = hdrRow.getCell(i + 1);
         cell.value = h;
         cell.font = { bold: true, color: { argb: 'FF000080' } };
         cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
         cell.border = {
           top: { style: 'thin' }, bottom: { style: 'thin' },
           left: { style: 'thin' }, right: { style: 'thin' },
         };
      });
      hdrRow.height = 35;

      // Data Row
      const rowData = [
         2, 'OEE', '%', 'Monthly', 80, 'Production Report'
      ];

      let yearlySum = 0;
      let yearlyCount = 0;

      for (let i = 1; i <= 12; i++) {
         const month = i.toString().padStart(2, '0');
         const utils = monthlyData[month];
         if (utils.length > 0) {
            const avg = utils.reduce((a,b) => a+b, 0) / utils.length;
            rowData.push(avg);
            yearlySum += avg;
            yearlyCount++;
         } else {
            rowData.push(''); // No data
         }
      }

      const yearlyAvg = yearlyCount > 0 ? (yearlySum / yearlyCount) : '';
      rowData.push(yearlyAvg);

      const dataRow = ws.addRow(rowData);
      dataRow.eachCell((cell, colNum) => {
         cell.alignment = { horizontal: 'center', vertical: 'middle' };
         cell.border = {
           top: { style: 'thin' }, bottom: { style: 'thin' },
           left: { style: 'thin' }, right: { style: 'thin' },
         };
         if (colNum > 6 && typeof cell.value === 'number') {
             cell.value = `${cell.value.toFixed(2)}%`;
             if (colNum === 19) { // Average column
                cell.font = { bold: true, color: { argb: 'FF000080' } };
                cell.fill = {
                   type: 'pattern',
                   pattern: 'solid',
                   fgColor: { argb: 'FF92D050' } // Light green
                };
             }
         }
      });
      dataRow.height = 30;

      // Footer
      ws.addRow([]);
      const footerRow = ws.addRow(['Prepared By : ', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'Approved By : ']);
      footerRow.getCell(1).font = { bold: true };
      footerRow.getCell(18).font = { bold: true };

      // Column Widths
      ws.getColumn(1).width = 6;
      ws.getColumn(2).width = 20;
      ws.getColumn(3).width = 15;
      ws.getColumn(4).width = 12;
      ws.getColumn(5).width = 8;
      ws.getColumn(6).width = 18;
      for (let i = 7; i <= 19; i++) {
         ws.getColumn(i).width = 12;
      }

      const buffer = await wb.xlsx.writeBuffer();
      saveAs(
        new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `Yearly_OEE_Report_${selectedYear}.xlsx`
      );

    } catch (err) {
      console.error(err);
      alert('Failed to generate yearly report: ' + err.message);
    }
    setIsExportingYearly(false);
  };

  return (
    <div className="p-6 max-w-4xl mx-auto w-full">
      <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden">
         <div className="bg-slate-900 px-6 py-4 border-b border-slate-800">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <FileSpreadsheet className="text-emerald-400" />
              Overall Equipment Effectiveness (OEE) Report
            </h2>
            <p className="text-slate-400 text-sm mt-1">Download monthly efficiency reports grouped by machine and date.</p>
         </div>
         
         <div className="p-6 md:p-8 flex flex-col gap-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
               <div>
                  <label className="block text-sm font-bold text-slate-700 uppercase mb-2">Select Month</label>
                  <input 
                     type="month" 
                     value={selectedMonth}
                     onChange={e => setSelectedMonth(e.target.value)}
                     className="w-full bg-slate-50 border border-slate-300 rounded-lg p-3 text-slate-800 font-medium outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
                  />
               </div>
               <div>
                  <label className="block text-sm font-bold text-slate-700 uppercase mb-2">Select Shift</label>
                  <select 
                     value={selectedShift}
                     onChange={e => setSelectedShift(e.target.value)}
                     className="w-full bg-slate-50 border border-slate-300 rounded-lg p-3 text-slate-800 font-medium outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
                  >
                     <option value="both">Both Shifts</option>
                     <option value="1st">Shift 1</option>
                     <option value="2nd">Shift 2</option>
                  </select>
               </div>
            </div>
            
            <div className="pt-4 border-t border-slate-100">
               <button 
                  onClick={handleExport}
                  disabled={isExporting}
                  className="w-full md:w-auto bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 text-white font-bold py-3 px-8 rounded-lg shadow-md transition-colors flex items-center justify-center gap-2 tracking-wide"
               >
                  {isExporting ? (
                     <div className="w-5 h-5 rounded-full border-2 border-white border-t-transparent animate-spin"></div>
                  ) : (
                     <Download size={20} />
                  )}
                  {isExporting ? 'GENERATING...' : 'DOWNLOAD OEE REPORT'}
               </button>
            </div>
            
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 mt-2">
               <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Color Coding Rules</h3>
               <div className="flex flex-wrap gap-4 text-sm font-medium">
                  <div className="flex items-center gap-2">
                     <span className="w-4 h-4 rounded bg-[#00B050] inline-block shadow-sm"></span> 80% - 100% (Dark Green)
                  </div>
                  <div className="flex items-center gap-2">
                     <span className="w-4 h-4 rounded bg-[#92D050] inline-block shadow-sm"></span> 71% - 79% (Light Green)
                  </div>
                  <div className="flex items-center gap-2">
                     <span className="w-4 h-4 rounded bg-[#FFFF00] inline-block shadow-sm border border-slate-200"></span> 51% - 70% (Yellow)
                  </div>
                  <div className="flex items-center gap-2">
                     <span className="w-4 h-4 rounded bg-[#FF0000] inline-block shadow-sm border border-slate-200"></span> 0% - 50% (Red)
                  </div>
               </div>
            </div>
         </div>
      </div>
      
      {/* YEARLY REPORT SECTION */}
      <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden mt-8">
         <div className="bg-slate-900 px-6 py-4 border-b border-slate-800">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <FileSpreadsheet className="text-blue-400" />
              Yearly OEE Objectives Report
            </h2>
            <p className="text-slate-400 text-sm mt-1">Download annual efficiency summary grouped by month across all shifts.</p>
         </div>
         
         <div className="p-6 md:p-8 flex flex-col gap-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
               <div>
                  <label className="block text-sm font-bold text-slate-700 uppercase mb-2">Select Year</label>
                  <select 
                     value={selectedYear}
                     onChange={e => setSelectedYear(e.target.value)}
                     className="w-full bg-slate-50 border border-slate-300 rounded-lg p-3 text-slate-800 font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                  >
                     {[...Array(10)].map((_, i) => {
                        const year = new Date().getFullYear() - 5 + i;
                        return <option key={year} value={year}>{year}</option>;
                     })}
                  </select>
               </div>
            </div>
            
            <div className="pt-4 border-t border-slate-100">
               <button 
                  onClick={handleExportYearly}
                  disabled={isExportingYearly}
                  className="w-full md:w-auto bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 text-white font-bold py-3 px-8 rounded-lg shadow-md transition-colors flex items-center justify-center gap-2 tracking-wide"
               >
                  {isExportingYearly ? (
                     <div className="w-5 h-5 rounded-full border-2 border-white border-t-transparent animate-spin"></div>
                  ) : (
                     <Download size={20} />
                  )}
                  {isExportingYearly ? 'GENERATING...' : 'DOWNLOAD YEARLY REPORT'}
               </button>
            </div>
         </div>
      </div>
    </div>
  );
}
