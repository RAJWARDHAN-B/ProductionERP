import React from 'react';

export default function StoreConsumptionTab({ productionReports = [], partsMap = {}, items = [] }) {
    // Calculate consumption per machine
    const machineConsumption = {};
    const parseUnits = (remarks) => {
        const m = remarks?.match(/\[Units: Prod:([^,]+), Rej:([^,]+), End:([^\]]+)\]/);
        return m ? { prod: m[1], rej: m[2], end: m[3] } : { prod: 'NOS', rej: 'NOS', end: 'NOS' };
    };
    const toKg = (value, unit, grossWeight) => {
        const v = parseFloat(value) || 0;
        if (unit === 'Kgs') return v;
        if (unit === 'Grams') return v / 1000;
        return v * (grossWeight || 0) / 1000;
    };
    productionReports.forEach(r => {
        const partInfo = partsMap[r.part_no];
        if (!partInfo?.rawMaterialId) return;

        const units = parseUnits(r.remarks);
        const kg = toKg(r.actual_production, units.prod, partInfo.grossWeight)
                 + toKg(r.rejection,         units.rej,  partInfo.grossWeight)
                 + toKg(r.end_pieces,        units.end,  partInfo.grossWeight);
        
        const mNo = r.machine_no || 'Unknown Machine';
        if (!machineConsumption[mNo]) machineConsumption[mNo] = {};
        machineConsumption[mNo][partInfo.rawMaterialId] = (machineConsumption[mNo][partInfo.rawMaterialId] || 0) + kg;
    });

    return (
        <div className="p-4 space-y-6">
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800">
                Showing raw material consumption grouped by machine. Values are calculated dynamically based on recent production reports. (Consumption = Quantity * Gross Weight)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {Object.entries(machineConsumption).sort(([a], [b]) => a.localeCompare(b)).map(([machine, materials]) => (
                    <div key={machine} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col">
                        <div className="bg-amber-50 px-4 py-3 border-b border-amber-100 font-bold text-amber-900 flex justify-between items-center">
                            <span>{machine}</span>
                        </div>
                        <div className="p-4 flex-1">
                            {Object.entries(materials).length === 0 ? (
                                <div className="text-slate-400 text-sm italic">No consumption data</div>
                            ) : (
                                <ul className="space-y-3">
                                    {Object.entries(materials).map(([matId, qty]) => {
                                        const item = items.find(i => i.id === matId);
                                        return (
                                            <li key={matId} className="flex justify-between items-center text-sm border-b border-slate-50 last:border-0 pb-2 last:pb-0">
                                                <span className="font-medium text-slate-700">{item ? item.item_name : 'Unknown Material'}</span>
                                                <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">{qty.toFixed(2)} Kg</span>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
