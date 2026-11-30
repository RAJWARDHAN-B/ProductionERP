import React from 'react';
import { supabase } from '../../supabaseClient';

export default function NpdGanttTab({ npdData, onUpdate }) {
  // We'll map the Gantt milestones
  const milestones = [
    { key: 'cft_team_meeting_date', label: 'CFT Team Mtg', expectedDay: 1 },
    { key: 'quote_submitted_on', label: 'Quote Submitted', expectedDay: 2 }, // from main table
    { key: 'customer_sample_po_date', label: 'Customer PO', expectedDay: 4 },
    { key: 'rm_enquiry_order_date', label: 'RM Enquiry/Order', expectedDay: 5 },
    { key: 'rm_receipt_date', label: 'RM Receipt', expectedDay: 10 },
    { key: 'tooling_gauges_enquiry_date', label: 'Tooling Enquiry', expectedDay: 5 },
    { key: 'tooling_gauges_receipt_date', label: 'Tooling Receipt', expectedDay: 15 },
    { key: 'machining_date', label: 'Machining', expectedDay: 20 },
    { key: 'secondary_operations_date', label: 'Secondary Ops', expectedDay: 25 },
    { key: 'first_piece_inspection_date', label: '1st Piece Insp', expectedDay: 28 },
    { key: 'sample_batch_production_date', label: 'Sample Prod', expectedDay: 35 },
    { key: 'surface_treatment_date', label: 'Surface Treatment', expectedDay: 38 },
    { key: 'final_inspection_date', label: 'Final Insp', expectedDay: 40 },
    { key: 'sample_batch_dispatch_date', label: 'Sample Dispatch', expectedDay: 42 },
    { key: 'approval_from_customer_date', label: 'Cust Approval', expectedDay: 45 },
    { key: 'psw_sign_off_date', label: 'PSW Sign Off', expectedDay: 45 }
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800">New Development Gantt Chart</h2>
          <p className="text-sm text-slate-500">Visual timeline tracking within 45 days of OA.</p>
        </div>
      </div>
      
      {npdData.filter(d => d.oa_to_customer_date).length === 0 ? (
        <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200 text-center text-slate-500">
          No records with an "OA to Customer" date set. Set an OA date to generate a Gantt chart.
        </div>
      ) : (
        <div className="space-y-8">
          {npdData.filter(d => d.oa_to_customer_date).map(row => {
            const startDate = new Date(row.oa_to_customer_date);
            const totalDays = 45; // Fixed 45 day window

            return (
              <div key={row.id} className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 overflow-x-auto">
                <div className="mb-4 flex items-center justify-between min-w-[800px]">
                  <h3 className="font-bold text-slate-800 text-lg">{row.part_no} <span className="text-slate-500 text-sm font-normal">({row.customer_name})</span></h3>
                  <div className="text-sm font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded">
                    OA Date: {row.oa_to_customer_date} → Target: {row.sample_submission_date}
                  </div>
                </div>
                
                {/* Visual Timeline Axis */}
                <div className="relative pt-32 pb-4 min-w-[800px]">
                  {/* Axis line */}
                  <div className="absolute top-32 left-0 right-0 h-1 bg-slate-200 rounded"></div>
                  
                  {/* Milestones */}
                  {milestones.map((ms) => {
                    const expectedPercentage = (ms.expectedDay / totalDays) * 100;
                    const actualDateStr = row[ms.key];
                    let actualPercentage = null;
                    let isDelayed = false;

                    if (actualDateStr) {
                      const actualD = new Date(actualDateStr);
                      const diffTime = actualD - startDate;
                      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                      actualPercentage = (diffDays / totalDays) * 100;
                      // Clamp for visual rendering
                      actualPercentage = Math.max(0, Math.min(100, actualPercentage));
                      if (diffDays > ms.expectedDay) isDelayed = true;
                    }

                    return (
                      <React.Fragment key={ms.key}>
                        {/* Expected Marker (Dashed) */}
                        <div 
                          className="absolute top-32 w-px h-8 border-l-2 border-dashed border-slate-300"
                          style={{ left: `${Math.min(expectedPercentage, 100)}%` }}
                        >
                          <div className={`absolute -top-2 left-1.5 origin-bottom-left -rotate-45 text-[10px] font-semibold text-slate-400 whitespace-nowrap`}>
                            {ms.label} (Exp)
                          </div>
                        </div>

                        {/* Actual Marker */}
                        {actualPercentage !== null && (
                          <div 
                            className={`absolute top-[124px] w-3 h-3 rounded-full -translate-x-1.5 ${isDelayed ? 'bg-red-500 shadow-[0_0_0_4px_rgba(239,68,68,0.2)]' : 'bg-orange-500 shadow-[0_0_0_4px_rgba(249,115,22,0.2)]'} z-10`}
                            style={{ left: `${actualPercentage}%` }}
                            title={`${ms.label}: ${actualDateStr}`}
                          >
                             <div className="absolute top-5 left-1/2 -translate-x-1/2 text-[10px] font-bold text-slate-700 whitespace-nowrap">
                               {ms.label}
                             </div>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>

                {/* Milestone Form (Hidden by default, shown as a simple quick-edit table) */}
                <div className="mt-8 pt-4 border-t border-slate-100 min-w-[800px]">
                  <h4 className="text-xs font-extrabold text-slate-500 uppercase mb-3">Update Milestone Dates</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
                    {milestones.filter(m => m.key !== 'quote_submitted_on').map(ms => (
                      <div key={ms.key} className="flex flex-col">
                        <label className="text-[10px] font-bold text-slate-600 truncate" title={ms.label}>{ms.label}</label>
                        <input 
                          type="date" 
                          className="border border-slate-200 rounded p-1 text-xs bg-slate-50 hover:bg-white focus:bg-white focus:ring-1 focus:ring-orange-500 transition-all"
                          value={row[ms.key] || ''}
                          onChange={async (e) => {
                            const val = e.target.value || null;
                            await supabase.from('npd_remarks').update({ [ms.key]: val }).eq('id', row.id);
                            onUpdate();
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
