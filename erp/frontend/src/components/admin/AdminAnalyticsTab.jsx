import React, { useState, useEffect } from 'react';
import { fetchProductionReports } from '../../apiClient';
import { Activity } from 'lucide-react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, 
  LineChart, Line, PieChart, Pie, Cell 
} from 'recharts';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#ffc658', '#4caf50', '#f44336'];

export default function AdminAnalyticsTab() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    setLoading(true);
    try {
      setReports(await fetchProductionReports());
    } catch (error) {
      console.error('Error fetching production reports:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-4 text-slate-500">
        <div className="w-10 h-10 border-4 border-slate-200 border-t-emerald-600 rounded-full animate-spin"></div>
        <p className="font-semibold tracking-wider">Loading Analytics Data...</p>
      </div>
    );
  }

  // Derived metrics
  const totalProduction = reports.reduce((acc, r) => acc + (r.actual_production || 0), 0);
  const totalRejection = reports.reduce((acc, r) => acc + (r.rejection || 0), 0);
  const totalOutputHrs = reports.reduce((acc, r) => acc + (Number(r.output_hours) || 0), 0);
  const totalAvailHrs = reports.reduce((acc, r) => acc + (Number(r.available_hours) || 0), 0);
  
  const avgUtil = totalAvailHrs > 0 ? ((totalOutputHrs / totalAvailHrs) * 100).toFixed(1) : 0;
  const plantScrapRate = totalProduction + totalRejection > 0 ? ((totalRejection / (totalProduction + totalRejection)) * 100).toFixed(2) : 0;

  // Chart 1: Production Trend (By Date)
  const productionByDateMap = reports.reduce((acc, r) => {
    if (!acc[r.date]) acc[r.date] = { date: r.date, production: 0, rejection: 0 };
    acc[r.date].production += r.actual_production || 0;
    acc[r.date].rejection += r.rejection || 0;
    return acc;
  }, {});
  // Sort dates chronologically for line chart
  const productionTrendData = Object.values(productionByDateMap).sort((a,b) => new Date(a.date) - new Date(b.date)).slice(-14);

  // Chart 2: Machine Utilization Averages
  const utilByMachineMap = reports.reduce((acc, r) => {
    if (!acc[r.machine_no]) acc[r.machine_no] = { machine_no: r.machine_no, totalUtil: 0, count: 0 };
    acc[r.machine_no].totalUtil += Number(r.utilization) || 0;
    acc[r.machine_no].count += 1;
    return acc;
  }, {});
  const machineUtilData = Object.values(utilByMachineMap).map(m => ({
    machine_no: m.machine_no,
    avg_utilization: Math.round(m.totalUtil / m.count)
  })).sort((a,b) => b.avg_utilization - a.avg_utilization);

  // Chart 3: Downtime Reasons
  const reasonsMap = reports.reduce((acc, r) => {
    const reason = r.why_reason || 'Unknown';
    if (!acc[reason]) acc[reason] = 0;
    acc[reason] += 1;
    return acc;
  }, {});
  const downtimeReasonsData = Object.entries(reasonsMap)
    .map(([reason, count]) => ({ name: reason, value: count }))
    .filter(d => d.name && d.name !== '—' && d.name !== 'None')
    .sort((a,b) => b.value - a.value)
    .slice(0, 5);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h2 className="text-xl font-extrabold text-slate-800 flex items-center gap-2">
          <Activity className="text-emerald-600"/> Plant Analytics Dashboard
        </h2>
        <p className="text-sm text-slate-500">Real-time macro level production insights</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl shadow-sm border-l-4 border-slate-700">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Total OK Output</p>
          <p className="text-3xl font-black text-slate-900">{totalProduction.toLocaleString()}</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border-l-4 border-emerald-500">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Avg Plant Utilization</p>
          <p className="text-3xl font-black text-emerald-600">{avgUtil}%</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border-l-4 border-red-500">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Plant Scrap Rate</p>
          <p className="text-3xl font-black text-red-600">{plantScrapRate}%</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border-l-4 border-blue-500">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Recorded Output Hrs</p>
          <p className="text-3xl font-black text-blue-600">{totalOutputHrs.toFixed(1)} / <span className="text-lg text-slate-400">{totalAvailHrs.toFixed(1)}</span></p>
        </div>
      </div>

      {/* Charts section 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Production Trend */}
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
          <h3 className="text-sm font-extrabold text-slate-700 uppercase tracking-widest mb-4 border-b border-slate-100 pb-2">14-Day Production Trend</h3>
          <div className="h-[300px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={productionTrendData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0"/>
                <XAxis dataKey="date" tick={{fontSize: 12}} tickMargin={10} minTickGap={20} />
                <YAxis tick={{fontSize: 12}} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 'bold' }} />
                <Legend iconType="circle" wrapperStyle={{fontSize: '12px'}}/>
                <Line type="monotone" name="OK Qty" dataKey="production" stroke="#10b981" strokeWidth={3} dot={{r: 4}} activeDot={{r: 6}} />
                <Line type="monotone" name="Rejection" dataKey="rejection" stroke="#ef4444" strokeWidth={2} dot={{r: 3}} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Machine Utilization */}
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
          <h3 className="text-sm font-extrabold text-slate-700 uppercase tracking-widest mb-4 border-b border-slate-100 pb-2">Average Utilization by Machine</h3>
          <div className="h-[300px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={machineUtilData.slice(0, 10)} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#e2e8f0"/>
                <XAxis type="number" domain={[0, 100]} tick={{fontSize: 12}} />
                <YAxis dataKey="machine_no" type="category" tick={{fontSize: 12, fontWeight: 'bold'}} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px' }} cursor={{fill: '#f1f5f9'}} />
                <Bar name="Avg Util %" dataKey="avg_utilization" fill="#3b82f6" radius={[0, 4, 4, 0]}>
                  {machineUtilData.slice(0, 10).map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.avg_utilization > 80 ? '#10b981' : entry.avg_utilization < 50 ? '#ef4444' : '#3b82f6'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts section 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Downtime Reasons Pie */}
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
          <h3 className="text-sm font-extrabold text-slate-700 uppercase tracking-widest mb-4 border-b border-slate-100 pb-2">Top Downtime & Shortfall Reasons</h3>
          <div className="h-[300px] w-full flex items-center justify-center mt-4">
            {downtimeReasonsData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={downtimeReasonsData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={100}
                    innerRadius={60}
                    fill="#8884d8"
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    style={{fontSize: '11px', fontWeight: 'bold'}}
                  >
                    {downtimeReasonsData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip wrapperStyle={{fontSize: '13px', fontWeight: 'bold'}} />
                </PieChart>
              </ResponsiveContainer>
             ) : (
              <p className="text-slate-400 italic text-sm">Not enough downtime data recorded.</p>
             )}
          </div>
        </div>

        {/* Shift Performance */}
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 flex flex-col justify-start items-center">
           <h3 className="text-sm font-extrabold text-slate-700 uppercase tracking-widest mb-4 border-b border-slate-100 pb-2 w-full">Quick Shift Insights</h3>
           
           <div className="w-full space-y-4">
             {(() => {
                const s1 = reports.filter(r => r.shift === '1st');
                const s2 = reports.filter(r => r.shift === '2nd');
                const s1AvgUtil = s1.length ? (s1.reduce((acc, r) => acc + (Number(r.utilization) || 0), 0) / s1.length).toFixed(1) : 0;
                const s2AvgUtil = s2.length ? (s2.reduce((acc, r) => acc + (Number(r.utilization) || 0), 0) / s2.length).toFixed(1) : 0;

                return (
                  <>
                    <div className="bg-amber-50 p-5 rounded-lg flex items-center justify-between border border-amber-100">
                      <div>
                         <p className="text-amber-800 font-bold uppercase tracking-widest text-xs">1st Shift Avg Utilization</p>
                         <p className="text-3xl font-black text-amber-600 mt-2">{s1AvgUtil}%</p>
                      </div>
                      <div className="text-right">
                         <p className="text-amber-700/70 font-bold text-xs uppercase tracking-wider mb-1">Records Captured</p>
                         <p className="text-xl font-bold text-amber-900 bg-amber-200/50 px-3 py-1 inline-block rounded">{s1.length}</p>
                      </div>
                    </div>
                    
                    <div className="bg-indigo-50 p-5 rounded-lg flex items-center justify-between border border-indigo-100">
                      <div>
                         <p className="text-indigo-800 font-bold uppercase tracking-widest text-xs">2nd Shift Avg Utilization</p>
                         <p className="text-3xl font-black text-indigo-600 mt-2">{s2AvgUtil}%</p>
                      </div>
                      <div className="text-right">
                         <p className="text-indigo-700/70 font-bold text-xs uppercase tracking-wider mb-1">Records Captured</p>
                         <p className="text-xl font-bold text-indigo-900 bg-indigo-200/50 px-3 py-1 inline-block rounded">{s2.length}</p>
                      </div>
                    </div>
                  </>
                );
             })()}
           </div>
        </div>

      </div>
    </div>
  );
}
