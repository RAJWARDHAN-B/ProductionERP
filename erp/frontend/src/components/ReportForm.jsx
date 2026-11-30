import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import { fetchProductionReports } from '../apiClient';
import Select from 'react-select';

/**
 * Convert decimal hours to HH:MM string.
 * e.g. 9.0366 → "9:02"
 */
function toHHMM(decimalHours) {
  if (!decimalHours || isNaN(decimalHours) || decimalHours <= 0) return '—';
  const totalMinutes = Math.round(decimalHours * 60);
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hrs}:${String(mins).padStart(2, '0')}`;
}

export default function ReportForm({ initialData, onSuccess, onCancel, userId }) {
  const [operatorsData, setOperatorsData] = useState([]);
  const [machinesData, setMachinesData] = useState([]); // full objects with prod_per_hr
  const [machinesDict, setMachinesDict] = useState({}); // { name -> { prod_per_hr } }
  const [partsData, setPartsData] = useState([]);
  const [partsDict, setPartsDict] = useState({});
  const [whyReasons, setWhyReasons] = useState([]);
  const [remarkOpts, setRemarkOpts] = useState({ maintenance: [], tooling: [], action_taken: [] });
  const [availableMaterials, setAvailableMaterials] = useState({});
  const [productionReportsReady, setProductionReportsReady] = useState(false);
  const [productionReportsError, setProductionReportsError] = useState('');

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    shift: '1st',
    machine_no: '',
    operator_name: '',
    part_no: '',
    barcode: '',
    prod_per_hr: '',
    actual_production: '',
    available_hours: '12',
    why_reason: '',
    rejection: '0',
    end_pieces: '0',
    machine_status: '',
    remarks: '',
    actual_production_unit: 'NOS',
    rejection_unit: 'NOS',
    end_pieces_unit: 'NOS',
    maintenance_remark: '',
    tooling_remark: '',
    action_taken: '',
    absent_operators: []
  });

  const [errors, setErrors] = useState({});

  // Live-computed output hours in HH:MM as operator types
  const liveOutputHHMM = useMemo(() => {
    const prod = parseFloat(formData.actual_production) || 0;
    const phr  = parseInt(formData.prod_per_hr) || 0;
    if (!prod || !phr) return '—';
    return toHHMM(prod / phr);
  }, [formData.actual_production, formData.prod_per_hr]);

  // Live utilization % preview
  const liveUtil = useMemo(() => {
    const prod = parseFloat(formData.actual_production) || 0;
    const phr  = parseInt(formData.prod_per_hr) || 1;
    const avail = parseFloat(formData.available_hours) || 0;
    if (!prod || !avail) return null;
    return ((prod / phr / avail) * 100).toFixed(1);
  }, [formData.actual_production, formData.prod_per_hr, formData.available_hours]);

  // Live: actual_production exceeds prod_per_hr × available_hours
  const liveExceedsLimit = useMemo(() => {
    const prod  = parseFloat(formData.actual_production) || 0;
    const phr   = parseInt(formData.prod_per_hr) || 0;
    const avail = parseFloat(formData.available_hours) || 0;
    if (!prod || !phr || !avail) return null;
    const limit = phr * avail;
    return prod > limit ? { prod, limit: Math.floor(limit), phr, avail } : null;
  }, [formData.actual_production, formData.prod_per_hr, formData.available_hours]);

  // Live: prod_per_hr exceeds the standard for selected part
  // Only warn if the entered value exceeds the part standard AND is NOT the machine's own DB default
  const liveProdHrExceedsStd = useMemo(() => {
    const phr = parseInt(formData.prod_per_hr) || 0;
    if (!formData.part_no || !partsDict[formData.part_no]) return null;
    const std = partsDict[formData.part_no].standardProd;
    if (phr <= std) return null;
    // If this value matches the machine's own default prod_per_hr from DB, don't warn
    const machineDefault = machinesDict[formData.machine_no]?.prod_per_hr;
    if (machineDefault != null && phr === machineDefault) return null;
    return { phr, std };
  }, [formData.prod_per_hr, formData.part_no, formData.machine_no, partsDict, machinesDict]);

  // Live calculated consumed material for current form
  const currentConsumed = useMemo(() => {
    if (!formData.part_no || !partsDict[formData.part_no]) return 0;
    const partInfo = partsDict[formData.part_no];
    if (!partInfo.rawMaterialId) return 0;

    const gw = Number(partInfo.grossWeight || 0);
    let consumed = 0;
    const act = parseFloat(formData.actual_production) || 0;
    const rej = parseFloat(formData.rejection) || 0;
    
    if (formData.actual_production_unit === 'NOS') consumed += act * gw;
    else if (formData.actual_production_unit === 'Kgs') consumed += act;
    else if (formData.actual_production_unit === 'Grams') consumed += (act / 1000);

    if (formData.rejection_unit === 'NOS') consumed += rej * gw;
    else if (formData.rejection_unit === 'Kgs') consumed += rej;
    else if (formData.rejection_unit === 'Grams') consumed += (rej / 1000);

    return consumed;
  }, [formData.actual_production, formData.rejection, formData.actual_production_unit, formData.rejection_unit, formData.part_no, partsDict]);

  const rawAvailable = useMemo(() => {
      if (!formData.part_no || !partsDict[formData.part_no]) return null;
      const partInfo = partsDict[formData.part_no];
      if (!partInfo.rawMaterialId) return null;

      let avail = availableMaterials[partInfo.rawMaterialId] || 0;
      
      // If editing, add back the previously consumed material by this report
      if (initialData && initialData.part_no === formData.part_no) {
          let pUnit = 'NOS', rUnit = 'NOS';
          const unitMatch = initialData.remarks?.match(/\[Units: Prod:([^,]+), Rej:([^,]+)/);
          if (unitMatch) {
              pUnit = unitMatch[1].toUpperCase();
              rUnit = unitMatch[2].toUpperCase();
          } else if (initialData.remarks?.includes('[Unit: Kgs]')) {
              pUnit = 'KGS'; rUnit = 'KGS';
          }
          
          let prevConsumed = 0;
          const act = Number(initialData.actual_production || 0);
          const rej = Number(initialData.rejection || 0);
          const gw = Number(partInfo.grossWeight || 0);
          
          if (pUnit === 'NOS') prevConsumed += act * gw;
          else if (pUnit === 'KGS') prevConsumed += act;
          else if (pUnit === 'GRAMS') prevConsumed += (act / 1000);

          if (rUnit === 'NOS') prevConsumed += rej * gw;
          else if (rUnit === 'KGS') prevConsumed += rej;
          else if (rUnit === 'GRAMS') prevConsumed += (rej / 1000);

          avail += prevConsumed;
      }
      return avail;
  }, [formData.part_no, partsDict, availableMaterials, initialData]);

  useEffect(() => {
    fetchMasterData();
  }, []);

  const fetchMasterData = async () => {
    const obRes = await supabase.from('operators').select('*').order('name');
    if (obRes.data) setOperatorsData(obRes.data.map(o => o.name));

    const mcRes = await supabase.from('machines').select('*')
      .or('machine_type.eq.primary,machine_type.eq.both,machine_type.is.null')
      .order('name');
    if (mcRes.data) {
       setMachinesData(mcRes.data);
       // Build a dict for quick lookup: { machineName -> { prod_per_hr } }
       const mDict = {};
       mcRes.data.forEach(m => { mDict[m.name] = { prod_per_hr: m.prod_per_hr ?? null }; });
       setMachinesDict(mDict);
       if (!formData.machine_no && mcRes.data.length > 0) {
           const firstMachine = mcRes.data[0];
           setFormData(f => ({
             ...f,
             machine_no: firstMachine.name,
             // Auto-fill prod_per_hr from machine default if not already set
             prod_per_hr: f.prod_per_hr === '' && firstMachine.prod_per_hr != null
               ? String(firstMachine.prod_per_hr)
               : f.prod_per_hr
           }));
       }
    }

    const ptRes = await supabase.from('parts').select('*').order('part_no');
    if (ptRes.data) {
        setPartsData(ptRes.data.map(p => p.part_no));
        const dict = {};
        ptRes.data.forEach(p => {
            dict[p.part_no] = {
                barcode: p.barcode,
                standardProd: p.standard_prod,
                grossWeight: p.gross_weight || null,
                rawMaterialId: p.raw_material_id || null,
            };
        });
        setPartsDict(dict);
    }

    const whyRes = await supabase.from('why_reasons').select('value').order('value');
    if (whyRes.data) setWhyReasons(whyRes.data.map(r => r.value));

    const rkRes = await supabase.from('remark_options').select('category, value').order('value');
    if (rkRes.data) {
        const grouped = { maintenance: [], tooling: [], action_taken: [] };
        rkRes.data.forEach(r => { if (grouped[r.category]) grouped[r.category].push(r.value); });
        setRemarkOpts(grouped);
    }

    // --- MATERIAL CALCULATIONS ---
    let req;
    let ret;
    let prod;
    try {
        [req, ret, prod] = await Promise.all([
            supabase.from('material_requisitions').select('item_id, issued_qty').eq('status', 'Approved'),
            supabase.from('material_returns').select('item_id, return_qty').eq('status', 'Approved'),
            fetchProductionReports()
        ]);
    } catch (error) {
        console.error('Failed to load production data for material calculations:', error);
        setProductionReportsError(error.message);
        return;
    }

    const matStock = {}; // raw_material_id -> available (Kgs)
    
    if (req.data) {
        req.data.forEach(r => {
            matStock[r.item_id] = (matStock[r.item_id] || 0) + Number(r.issued_qty || 0);
        });
    }
    if (ret.data) {
        ret.data.forEach(r => {
            matStock[r.item_id] = (matStock[r.item_id] || 0) - Number(r.return_qty || 0);
        });
    }
    
    if (prod && ptRes.data) {
        // Create lookup for part -> raw_material & gross_weight
        const pMap = {};
        ptRes.data.forEach(p => {
            pMap[p.part_no] = { raw_id: p.raw_material_id, gw: p.gross_weight };
        });

        prod.forEach(pr => {
            const partInfo = pMap[pr.part_no];
            if (partInfo && partInfo.raw_id) {
                let pUnit = 'NOS', rUnit = 'NOS';
                const unitMatch = pr.remarks?.match(/\[Units: Prod:([^,]+), Rej:([^,]+)/);
                if (unitMatch) {
                    pUnit = unitMatch[1].toUpperCase();
                    rUnit = unitMatch[2].toUpperCase();
                } else if (pr.remarks?.includes('[Unit: Kgs]')) {
                    pUnit = 'KGS'; rUnit = 'KGS';
                }
                
                let consumed = 0;
                const act = Number(pr.actual_production || 0);
                const rej = Number(pr.rejection || 0);
                const gw = Number(partInfo.gw || 0);
                
                // Actual production consumption
                if (pUnit === 'NOS') consumed += act * gw;
                else if (pUnit === 'KGS') consumed += act;
                else if (pUnit === 'GRAMS') consumed += (act / 1000);

                // Rejection consumption
                if (rUnit === 'NOS') consumed += rej * gw;
                else if (rUnit === 'KGS') consumed += rej;
                else if (rUnit === 'GRAMS') consumed += (rej / 1000);

                matStock[partInfo.raw_id] -= consumed;
            }
        });
    }
    setAvailableMaterials(matStock);
    setProductionReportsError('');
    setProductionReportsReady(true);
  };

  useEffect(() => {
    if (initialData) {
      // Try parsing the new units format, or fallback to old
      let pUnit = 'NOS', rUnit = 'NOS', eUnit = 'NOS';
      const unitMatch = initialData.remarks?.match(/\[Units: Prod:([^,]+), Rej:([^,]+), End:([^\]]+)\]/);
      if (unitMatch) {
        pUnit = unitMatch[1];
        rUnit = unitMatch[2];
        eUnit = unitMatch[3];
      } else if (initialData.remarks?.includes('[Unit: Kgs]')) {
        pUnit = 'Kgs'; rUnit = 'Kgs'; eUnit = 'Kgs';
      } else if (initialData.unit) {
        pUnit = initialData.unit; rUnit = initialData.unit; eUnit = initialData.unit;
      }
      
      setFormData({
         ...initialData,
         actual_production_unit: pUnit,
         rejection_unit: rUnit,
         end_pieces_unit: eUnit,
         maintenance_remark: initialData.remarks?.includes('Maintenance:') ? 'Maintenance' : '',
         tooling_remark: initialData.remarks?.includes('Tooling:') ? 'Tooling' : '',
      });
    }
  }, [initialData]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    let newFormData = { ...formData, [name]: value };

    if (name === 'part_no' && partsDict[value]) {
      newFormData.barcode = partsDict[value].barcode;
      // Use part's standard_prod as the default prod_per_hr when a part is selected,
      // UNLESS the current machine has a DB default — then use the machine's default
      const machineDefault = machinesDict[formData.machine_no]?.prod_per_hr;
      newFormData.prod_per_hr = machineDefault != null
        ? String(machineDefault)
        : String(partsDict[value].standardProd);
    }

    if (name === 'machine_no' && machinesDict[value]?.prod_per_hr != null) {
      // When machine changes, update prod_per_hr from machine's DB default
      // (only if no part is selected yet, or always override with machine default)
      newFormData.prod_per_hr = String(machinesDict[value].prod_per_hr);
    }

    setFormData(newFormData);
  };

  const handleMultiSelect = (selectedOptions) => {
    setFormData({ ...formData, absent_operators: selectedOptions ? selectedOptions.map(o => o.value) : [] });
  };

  const validate = () => {
    const errs = {};
    const availHrs = parseFloat(formData.available_hours) || 0;
    const actualProd = parseFloat(formData.actual_production) || 0;
    const prodHr = parseInt(formData.prod_per_hr) || 0;

    if (availHrs > 12) errs.available_hours = "Max 12 hours";
    if (availHrs < 12 && !formData.why_reason) errs.why_reason = "Reason required if Available Hours < 12";
    if (actualProd > prodHr * availHrs) errs.actual_production = "Cannot exceed Prod/Hr × Available Hours";
    
    if (formData.part_no && partsDict[formData.part_no]) {
       const machineDefault = machinesDict[formData.machine_no]?.prod_per_hr;
       const isFromMachineDefault = machineDefault != null && prodHr === machineDefault;
       if (prodHr > partsDict[formData.part_no].standardProd && !isFromMachineDefault) {
          errs.prod_per_hr = `Cannot exceed standard (${partsDict[formData.part_no].standardProd})`;
       }
    }

    if (formData.actual_production_unit === 'NOS' && !Number.isInteger(Number(formData.actual_production))) {
        errs.actual_production = "NOS must be an integer";
    }
    if (formData.rejection_unit === 'NOS' && !Number.isInteger(Number(formData.rejection))) {
        errs.rejection = "NOS must be an integer";
    }
    if (formData.end_pieces_unit === 'NOS' && !Number.isInteger(Number(formData.end_pieces))) {
        errs.end_pieces = "NOS must be an integer";
    }

    if (rawAvailable !== null && currentConsumed > rawAvailable) {
        const diff = (currentConsumed - rawAvailable).toFixed(2);
        errs.actual_production = `Exceeds material limit by ${diff} Kgs. Available: ${rawAvailable.toFixed(2)} Kgs`;
        errs.rejection = `Material limit exceeded.`;
    }

    if (!formData.operator_name) errs.operator_name = "Operator is required";
    if (!formData.part_no) errs.part_no = "Part No is required";

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!productionReportsReady) {
      alert(productionReportsError || 'Production material data is still loading. Please try again.');
      return;
    }
    if (!validate()) return;

    const availHrs = parseFloat(formData.available_hours) || 0;
    const actualProd = parseFloat(formData.actual_production) || 0;
    const prodHr = parseInt(formData.prod_per_hr) || 1;

    const outputHours = Number((actualProd / prodHr).toFixed(2));
    const utilization = availHrs > 0 ? Number(((outputHours / availHrs) * 100).toFixed(2)) : 0;

    const finalRemarks = [
       formData.maintenance_remark ? `Maintenance: ${formData.maintenance_remark}` : '',
       formData.tooling_remark ? `Tooling: ${formData.tooling_remark}` : '',
       formData.action_taken ? `Action: ${formData.action_taken}` : '',
       formData.remarks ? `Other: ${formData.remarks}` : ''
    ].filter(Boolean).join(' | ');

    // Extract unit from remarks if present
    const payload = {
        date: formData.date,
        shift: formData.shift,
        machine_no: formData.machine_no,
        operator_name: formData.operator_name,
        part_no: formData.part_no,
        barcode: formData.barcode,
        prod_per_hr: parseInt(formData.prod_per_hr),
        actual_production: actualProd,
        available_hours: availHrs,
        why_reason: availHrs < 12 ? formData.why_reason : null,
        rejection: parseFloat(formData.rejection) || 0,
        end_pieces: parseFloat(formData.end_pieces) || 0,
        output_hours: outputHours,
        utilization: utilization,
        machine_status: formData.machine_status,
        remarks: `[Units: Prod:${formData.actual_production_unit}, Rej:${formData.rejection_unit}, End:${formData.end_pieces_unit}] ` + finalRemarks,
        absent_operators: formData.absent_operators,
        user_id: userId
    };

    let error;
    const newOkQty = Math.max(0, actualProd);

    if (initialData) {
       // Fetch existing WIP to adjust it correctly
       const oldWipRes = await supabase.from('wip_production_queue').select('*').eq('source_production_report_id', initialData.id).single();
       
       const res = await supabase.from('production_reports').update(payload).eq('id', initialData.id);
       error = res.error;
       
       if (!error) {
           const oldOkQty = Math.max(0, initialData.actual_production || 0);
           const diff = newOkQty - oldOkQty;
           
           if (oldWipRes.data) {
               await supabase.from('wip_production_queue').update({
                   available_qty: Number(oldWipRes.data.available_qty) + diff,
                   date: payload.date,
                   shift: payload.shift,
                   part_no: payload.part_no,
                   barcode: payload.barcode
               }).eq('id', oldWipRes.data.id);
           } else if (newOkQty > 0) {
               await supabase.from('wip_production_queue').insert([{
                   source_production_report_id: initialData.id,
                   date: payload.date,
                   shift: payload.shift,
                   part_no: payload.part_no,
                   barcode: payload.barcode,
                   available_qty: newOkQty
               }]);
           }
       }
    } else {
       const res = await supabase.from('production_reports').insert([payload]).select();
       error = res.error;
       if (!error && res.data && res.data.length > 0) {
           const savedId = res.data[0].id;
           if (newOkQty > 0) {
               await supabase.from('wip_production_queue').insert([{
                   source_production_report_id: savedId,
                   date: payload.date,
                   shift: payload.shift,
                   part_no: payload.part_no,
                   barcode: payload.barcode,
                   available_qty: newOkQty
               }]);
           }
       }
    }

    if (error) {
       console.error("Submit Error:", error);
       alert("Error saving record: " + error.message);
    } else {
       onSuccess();
    }
  };

  const availableOperators = operatorsData.filter(o => o !== formData.operator_name);
  const operatorOptions = availableOperators.map(o => ({ value: o, label: o }));
  const selectedAbsent = formData.absent_operators.map(o => ({ value: o, label: o }));

  const inputClass = "mt-1.5 block w-full border border-slate-300 rounded-md shadow-inner bg-slate-50 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 sm:text-sm font-medium p-2.5 transition-colors";
  const labelClass = "block text-xs font-bold text-slate-700 uppercase tracking-widest";

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-5">
        
        <div>
          <label className={labelClass}>Date</label>
          <input type="date" name="date" value={formData.date} onChange={handleChange} required className={inputClass} />
        </div>
        
        <div>
          <label className={labelClass}>Shift</label>
          <select name="shift" value={formData.shift} onChange={handleChange} className={inputClass}>
            <option value="1st">1st Shift (Day)</option>
            <option value="2nd">2nd Shift (Night)</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>Machine No</label>
          <select name="machine_no" value={formData.machine_no} onChange={handleChange} className={inputClass}>
             {machinesData.length === 0 && <option value="">Loading...</option>}
            {machinesData.map(m => (
              <option key={m.name} value={m.name}>{m.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClass}>Operator</label>
          <select name="operator_name" value={formData.operator_name} onChange={handleChange} required className={inputClass}>
             <option value="">Select Operator</option>
             {operatorsData.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
          {errors.operator_name && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.operator_name}</p>}
        </div>

        <div>
          <label className={labelClass}>Part Number</label>
          <input list="parts" name="part_no" value={formData.part_no} onChange={handleChange} required placeholder="Enter or select part" className={inputClass} />
          <datalist id="parts">
             {partsData.map(p => <option key={p} value={p}/>)}
          </datalist>
          {errors.part_no && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.part_no}</p>}
          {formData.part_no && rawAvailable !== null && (
            <p className={`text-xs mt-1.5 font-bold ${currentConsumed > rawAvailable ? 'text-red-600' : 'text-slate-500'}`}>
              Available Material: {Math.max(0, rawAvailable - currentConsumed).toFixed(2)} / {rawAvailable.toFixed(2)} Kgs
            </p>
          )}
        </div>

        <div>
          <label className={labelClass}>Barcode</label>
          <input type="text" name="barcode" value={formData.barcode} onChange={handleChange} className={`${inputClass} bg-slate-200 text-slate-500 border-dashed cursor-not-allowed`} readOnly placeholder="Auto-fills from Part" />
        </div>

        <div>
           <label className={labelClass}>Prod per Hour</label>
          <input type="number" name="prod_per_hr" value={formData.prod_per_hr} onChange={handleChange} required className={inputClass} />
          {errors.prod_per_hr && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.prod_per_hr}</p>}
        </div>

        <div>
          <label className={labelClass}>Available Hours</label>
          <input type="number" step="0.5" name="available_hours" value={formData.available_hours} onChange={handleChange} max="12" required className={inputClass} />
          {errors.available_hours && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.available_hours}</p>}
        </div>

        {/* ── LIVE: Prod/Hr exceeds standard warning ── */}
        {liveProdHrExceedsStd && (
          <div className="col-span-full flex items-start gap-3 bg-amber-50 border border-amber-300 rounded-lg px-4 py-3 -mt-1">
            <svg className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /></svg>
            <div>
              <p className="text-sm font-extrabold text-amber-800">Prod/Hr exceeds standard for this part</p>
              <p className="text-xs text-amber-700 mt-0.5">
                You entered <span className="font-bold">{liveProdHrExceedsStd.phr}</span> but the standard is <span className="font-bold">{liveProdHrExceedsStd.std}</span>. This will be blocked on save.
              </p>
            </div>
          </div>
        )}

        <div>
          <label className={labelClass}>Acceptance / Actual Prod</label>
          <div className="flex mt-1.5 gap-2">
            <div className="flex-1">
              <input type="number" step={formData.actual_production_unit === 'NOS' ? '1' : 'any'} name="actual_production" value={formData.actual_production} onChange={handleChange} required className={`${inputClass} !mt-0`} />
            </div>
            <div className="w-24 flex-shrink-0">
              <select name="actual_production_unit" value={formData.actual_production_unit} onChange={handleChange} className={`${inputClass} !mt-0 px-2`}>
                <option value="NOS">NOS</option>
                <option value="Kgs">Kgs</option>
                <option value="Grams">Grams</option>
              </select>
            </div>
          </div>
          {errors.actual_production && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.actual_production}</p>}
        </div>

        {/* ── LIVE: Exceeds max limit error ── */}
        {liveExceedsLimit && (
          <div className="col-span-full flex items-start gap-3 bg-red-50 border border-red-300 rounded-lg px-4 py-3 -mt-1">
            <svg className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <div>
              <p className="text-sm font-extrabold text-red-700">Actual production exceeds maximum limit</p>
              <p className="text-xs text-red-600 mt-0.5">
                You entered <span className="font-bold">{liveExceedsLimit.prod}</span> but the maximum is{' '}
                <span className="font-bold">{liveExceedsLimit.limit}</span>{' '}
                ({liveExceedsLimit.phr} prod/hr × {liveExceedsLimit.avail} hrs). Please correct before saving.
              </p>
            </div>
          </div>
        )}

        {/* Live Output Hours in HH:MM */}
        <div>
          <label className={labelClass}>Actual Output Hrs</label>
          <div className={`${inputClass} mt-1.5 flex items-center justify-between bg-slate-100 border-dashed cursor-default select-none`}>
            <span className={`font-black text-base tracking-wide ${
              liveOutputHHMM === '—' ? 'text-slate-400' : 'text-emerald-700'
            }`}>
              {liveOutputHHMM}
            </span>
            {liveUtil !== null && (
              <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                parseFloat(liveUtil) >= 100 ? 'bg-emerald-100 text-emerald-700'
                : parseFloat(liveUtil) >= 70  ? 'bg-blue-100 text-blue-700'
                : parseFloat(liveUtil) >= 50  ? 'bg-amber-100 text-amber-700'
                : 'bg-red-100 text-red-600'
              }`}>
                {liveUtil}%
              </span>
            )}
          </div>
          <p className="text-slate-400 text-xs mt-1">HH:MM · auto-calculated</p>
        </div>

        <div>
          <label className={labelClass}>Failure / Rejection</label>
          <div className="flex mt-1.5 gap-2">
            <div className="flex-1">
              <input type="number" step={formData.rejection_unit === 'NOS' ? '1' : 'any'} name="rejection" value={formData.rejection} onChange={handleChange} min="0" className={`${inputClass} !mt-0`} />
            </div>
            <div className="w-24 flex-shrink-0">
              <select name="rejection_unit" value={formData.rejection_unit} onChange={handleChange} className={`${inputClass} !mt-0 px-2`}>
                <option value="NOS">NOS</option>
                <option value="Kgs">Kgs</option>
                <option value="Grams">Grams</option>
              </select>
            </div>
          </div>
          {errors.rejection && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.rejection}</p>}
        </div>

        <div>
          <label className={labelClass}>End Qty</label>
          <div className="flex mt-1.5 gap-2">
            <div className="flex-1">
              <input type="number" step={formData.end_pieces_unit === 'NOS' ? '1' : 'any'} name="end_pieces" value={formData.end_pieces} onChange={handleChange} min="0" className={`${inputClass} !mt-0`} />
            </div>
            <div className="w-24 flex-shrink-0">
              <select name="end_pieces_unit" value={formData.end_pieces_unit} onChange={handleChange} className={`${inputClass} !mt-0 px-2`}>
                <option value="NOS">NOS</option>
                <option value="Kgs">Kgs</option>
                <option value="Grams">Grams</option>
              </select>
            </div>
          </div>
          {errors.end_pieces && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.end_pieces}</p>}
        </div>

        {parseFloat(formData.available_hours) < 12 && (
          <div className="bg-amber-50 rounded p-2 border border-amber-200 shadow-sm -m-2">
            <label className={`${labelClass} text-amber-800`}>WHY Reason (Shortfall)</label>
            <select name="why_reason" value={formData.why_reason} onChange={handleChange} className={inputClass}>
              <option value="">Select Reason</option>
              {whyReasons.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            {errors.why_reason && <p className="text-amber-600 text-xs mt-1 font-bold">{errors.why_reason}</p>}
          </div>
        )}
      </div>

      <div className="border-t-2 border-slate-100 pt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div>
            <label className={labelClass}>Maintenance</label>
            <select name="maintenance_remark" value={formData.maintenance_remark} onChange={handleChange} className={inputClass}>
              <option value="">None</option>
              {remarkOpts.maintenance.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
        </div>
        <div>
            <label className={labelClass}>Tooling</label>
            <select name="tooling_remark" value={formData.tooling_remark} onChange={handleChange} className={inputClass}>
              <option value="">None</option>
              {remarkOpts.tooling.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
        </div>
        <div>
            <label className={labelClass}>Action Taken</label>
            <select name="action_taken" value={formData.action_taken} onChange={handleChange} className={inputClass}>
              <option value="">None</option>
              {remarkOpts.action_taken.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
        </div>
        <div className="md:col-span-3">
             <label className={labelClass}>Machine Status (Custom remarks)</label>
             <input type="text" name="machine_status" value={formData.machine_status} onChange={handleChange} className={inputClass} placeholder="Describe any irregularities..." />
        </div>
      </div>

      <div className="border-t-2 border-slate-100 pt-6">
         <label className={`${labelClass} mb-2`}>Absent Operators</label>
         <Select
            isMulti
            name="absent_operators"
            options={operatorOptions}
            className="basic-multi-select shadow-sm"
            classNamePrefix="select"
            onChange={handleMultiSelect}
            value={selectedAbsent}
            styles={{
               control: (base) => ({
                 ...base,
                 padding: '2px',
                 borderColor: '#cbd5e1',
                 backgroundColor: '#f8fafc'
               })
            }}
         />
      </div>

      <div className="flex justify-end gap-3 pt-6 border-t border-slate-200">
        <button type="button" onClick={onCancel} className="px-6 py-2.5 bg-white border border-slate-300 text-slate-700 font-bold tracking-wide rounded-md hover:bg-slate-50 transition-colors uppercase text-sm shadow-sm">Cancel</button>
        <button type="submit" className="px-6 py-2.5 bg-emerald-600 text-white font-bold tracking-wide rounded-md hover:bg-emerald-500 transition-colors uppercase text-sm shadow-sm">Save Production Record</button>
      </div>
    </form>
  );
}
