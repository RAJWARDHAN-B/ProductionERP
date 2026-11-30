import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabaseClient';
import Select from 'react-select';

export default function ProductionSecOpsTab({ initialData, onSuccess, onCancel, userId, session }) {
  const [operatorsData, setOperatorsData] = useState([]);
  const [machinesData, setMachinesData] = useState([]);
  const [machinesMap, setMachinesMap] = useState({});
  const [partsData, setPartsData] = useState([]);
  const [partsDict, setPartsDict] = useState({});
  const [wipBatches, setWipBatches] = useState([]);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const effectiveUserId = userId || session?.user?.id;

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    shift: '1st',
    sec_operator_name: '',
    sec_part_no: '',
    sec_barcode: '',
    sec_operation_type: '',
    sec_machine_name: '',
    sec_prod_qty: '',
    sec_rejection_qty: '',
    sec_actual_output_hrs: '',
    sec_remark: '',
  });

  useEffect(() => {
    fetchMasterData();
    if (initialData) {
      setFormData(prev => ({ ...prev, ...initialData }));
    }
  }, [initialData]);

  const fetchMasterData = async () => {
    const obRes = await supabase.from('operators').select('*').order('name');
    if (obRes.data) setOperatorsData(obRes.data.map(o => o.name));

    const mcRes = await supabase.from('machines').select('*')
      .or('machine_type.eq.secondary,machine_type.eq.both,machine_type.is.null')
      .order('name');
    if (mcRes.data) {
      setMachinesData(mcRes.data.map(m => m.name));
      const mMap = {};
      mcRes.data.forEach(m => { mMap[m.name] = { prod_per_hr: m.prod_per_hr || null }; });
      setMachinesMap(mMap);
    }

    const ptRes = await supabase.from('parts').select('*').order('part_no');
    if (ptRes.data) {
      setPartsData(ptRes.data.map(p => p.part_no));
      const dict = {};
      ptRes.data.forEach(p => { dict[p.part_no] = { barcode: p.barcode || '', ops: p.secondary_operations || [] }; });
      setPartsDict(dict);
    }

    const wipRes = await supabase.from('wip_production_queue').select('*').gt('available_qty', 0).order('date', { ascending: true });
    if (wipRes.data) setWipBatches(wipRes.data);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    let updated = { ...formData, [name]: value };
    if (name === 'sec_part_no' && partsDict[value] !== undefined) {
      updated.sec_barcode = partsDict[value].barcode;
      const ops = partsDict[value].ops;
      if (ops && ops.length > 0) updated.sec_operation_type = ops[0];
    }
    setFormData(updated);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const secQty = parseFloat(formData.sec_prod_qty) || 0;
    const secRej = parseFloat(formData.sec_rejection_qty) || 0;
    const totalConsumed = secQty + secRej;

    const ops = partsDict[formData.sec_part_no]?.ops || [];
    const opIndex = ops.indexOf(formData.sec_operation_type);
    let prevStage = 'Primary';
    if (opIndex > 0) prevStage = ops[opIndex - 1];

    let partWipBatches = [];
    if (!initialData?.id && formData.sec_part_no) {
      partWipBatches = wipBatches.filter(w => w.part_no === formData.sec_part_no && w.stage === prevStage);
      const totalAvailable = partWipBatches.reduce((sum, b) => sum + Number(b.available_qty), 0);
      if (totalConsumed > totalAvailable) {
        alert(`Insufficient WIP for ${formData.sec_part_no} at stage '${prevStage}'. You need ${totalConsumed} pcs, but only ${totalAvailable} pcs are available.`);
        return;
      }
    }

    const payload = {
      date: formData.date,
      shift: formData.shift,
      sec_operator_name: formData.sec_operator_name || null,
      sec_part_no: formData.sec_part_no || null,
      sec_barcode: formData.sec_barcode || null,
      sec_operation_type: formData.sec_operation_type || null,
      sec_machine_name: formData.sec_machine_name || null,
      sec_prod_qty: parseFloat(formData.sec_prod_qty) || 0,
      sec_rejection_qty: parseFloat(formData.sec_rejection_qty) || 0,
      sec_actual_output_hrs: (() => {
        const qty = parseFloat(formData.sec_prod_qty) || 0;
        const machinePhr = machinesMap[formData.sec_machine_name]?.prod_per_hr;
        if (qty && machinePhr) return parseFloat((qty / machinePhr).toFixed(2));
        return parseFloat(formData.sec_actual_output_hrs) || 0;
      })(),
      sec_remark: formData.sec_remark || null,
      user_id: effectiveUserId,
    };

    let error;
    let savedId = initialData?.id || null;
    if (initialData?.id) {
      const res = await supabase.from('inspection_secondary_reports').update(payload).eq('id', initialData.id);
      error = res.error;
    } else {
      const res = await supabase.from('inspection_secondary_reports').insert([payload]).select();
      error = res.error;
      if (!error && res.data && res.data.length > 0) savedId = res.data[0].id;
    }

    if (error) {
      console.error('Submit Error:', error);
      alert('Error saving record: ' + error.message);
    } else {
      if (!initialData?.id && totalConsumed > 0 && partWipBatches.length > 0) {
        let remainingToDeduct = totalConsumed;
        for (const batch of partWipBatches) {
          if (remainingToDeduct <= 0) break;
          const deductAmount = Math.min(Number(batch.available_qty), remainingToDeduct);
          await supabase.from('wip_production_queue').update({ available_qty: Number(batch.available_qty) - deductAmount }).eq('id', batch.id);
          remainingToDeduct -= deductAmount;
        }
      }

      if (!initialData?.id && secQty > 0) {
        await supabase.from('wip_production_queue').insert([{
          source_production_report_id: null,
          date: payload.date, shift: payload.shift,
          part_no: payload.sec_part_no, barcode: payload.sec_barcode,
          available_qty: secQty,
          stage: formData.sec_operation_type || 'Unknown Secondary',
        }]);
      }

      const isLastOperation = ops.length === 0 || opIndex === ops.length - 1;
      if (!initialData?.id && savedId && secQty > 0 && isLastOperation) {
        await supabase.from('visual_inspection_reports').insert([{
          date: payload.date, shift: payload.shift,
          part_no: payload.sec_part_no || null, barcode: payload.sec_barcode || null,
          source_secondary_report_id: savedId,
          input_qty: secQty, ok_qty: 0, rejection_qty: 0, rework_qty: 0,
          status: 'pending', created_by: effectiveUserId || null,
        }]);
      }

      if (onSuccess) {
        onSuccess();
      } else {
        setSubmitSuccess(true);
        setFormData({
          date: new Date().toISOString().split('T')[0],
          shift: '1st',
          sec_operator_name: '', sec_part_no: '', sec_barcode: '',
          sec_operation_type: '', sec_machine_name: '',
          sec_prod_qty: '', sec_rejection_qty: '',
          sec_actual_output_hrs: '', sec_remark: '',
        });
        fetchMasterData();
        setTimeout(() => setSubmitSuccess(false), 4000);
      }
    }
  };

  const inputClass = 'mt-1.5 block w-full border border-slate-300 rounded-md shadow-inner bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm font-medium p-2.5 transition-colors text-slate-800';
  const labelClass = 'block text-xs font-bold text-slate-600 uppercase tracking-widest';

  const renderOps = partsDict[formData.sec_part_no]?.ops || [];
  const renderOpIndex = renderOps.indexOf(formData.sec_operation_type);
  const renderPrevStage = renderOpIndex > 0 ? renderOps[renderOpIndex - 1] : 'Primary';

  const liveSecOutputHrs = useMemo(() => {
    const qty = parseFloat(formData.sec_prod_qty) || 0;
    const machinePhr = machinesMap[formData.sec_machine_name]?.prod_per_hr;
    if (!qty || !machinePhr) return null;
    const hrs = qty / machinePhr;
    const totalMins = Math.round(hrs * 60);
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return { decimal: parseFloat(hrs.toFixed(2)), display: `${h}:${String(m).padStart(2, '0')}` };
  }, [formData.sec_prod_qty, formData.sec_machine_name, machinesMap]);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">

      {submitSuccess && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-lg px-5 py-3 flex items-center gap-3 text-emerald-800 font-semibold text-sm">
          <span className="text-emerald-500 text-xl">✓</span>
          Secondary operation recorded successfully!
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pb-5 border-b border-slate-200">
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
      </div>

      <div className="space-y-5">
        <div>
          <label className={labelClass}>Operator Name</label>
          <select name="sec_operator_name" value={formData.sec_operator_name} onChange={handleChange} className={inputClass}>
            <option value="">Select or skip...</option>
            {operatorsData.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>

        <div>
          <label className={labelClass}>
            Part No.
            {formData.sec_part_no && (
              <span className="ml-2 text-[10px] text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded shadow-sm border border-indigo-100">
                Ready for {formData.sec_operation_type || 'Next Op'}: {wipBatches.filter(w => w.part_no === formData.sec_part_no && w.stage === renderPrevStage).reduce((sum, b) => sum + Number(b.available_qty), 0)} pcs
              </span>
            )}
          </label>
          <input list="sec-parts" name="sec_part_no" value={formData.sec_part_no} onChange={handleChange} placeholder="Enter or select..." className={inputClass} />
        </div>

        <div>
          <label className={labelClass}>Barcode No.</label>
          <input type="text" name="sec_barcode" value={formData.sec_barcode} readOnly
            className={`${inputClass} bg-slate-100 text-slate-400 border-dashed cursor-not-allowed`}
            placeholder="Auto-fills from Part No." />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Operation Type</label>
            {partsDict[formData.sec_part_no]?.ops?.length > 0 ? (
              <select name="sec_operation_type" value={formData.sec_operation_type} onChange={handleChange} className={inputClass}>
                {partsDict[formData.sec_part_no].ops.map(op => <option key={op} value={op}>{op}</option>)}
              </select>
            ) : (
              <input type="text" name="sec_operation_type" value={formData.sec_operation_type} onChange={handleChange} className={inputClass} placeholder="e.g. Facing, Counter" />
            )}
          </div>
          <div>
            <label className={labelClass}>Machine Name & No</label>
            <select name="sec_machine_name" value={formData.sec_machine_name} onChange={handleChange} className={inputClass}>
              <option value="">Select...</option>
              {machinesData.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Prod. Qty.</label>
            <input type="number" step="any" name="sec_prod_qty" value={formData.sec_prod_qty} onChange={handleChange} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Rejection</label>
            <input type="number" step="any" name="sec_rejection_qty" value={formData.sec_rejection_qty} onChange={handleChange} className={inputClass} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Actual Output Hrs.</label>
            {liveSecOutputHrs ? (
              <div className={`${inputClass} flex items-center justify-between bg-emerald-50 border-emerald-200 cursor-default select-none`}>
                <span className="font-black text-base text-emerald-700 tracking-wide">{liveSecOutputHrs.display}</span>
                <span className="text-xs text-emerald-500 font-semibold">HH:MM · auto</span>
              </div>
            ) : (
              <input type="number" step="any" name="sec_actual_output_hrs" value={formData.sec_actual_output_hrs} onChange={handleChange} className={inputClass} placeholder="Enter manually..." />
            )}
            {!machinesMap[formData.sec_machine_name]?.prod_per_hr && formData.sec_machine_name && (
              <p className="text-[10px] text-amber-600 mt-1">No Prod/Hr set for this machine. Set it in Admin → Machines.</p>
            )}
          </div>
          <div>
            <label className={labelClass}>Remark</label>
            <input type="text" name="sec_remark" value={formData.sec_remark} onChange={handleChange} className={inputClass} placeholder="Any notes..." />
          </div>
        </div>
      </div>

      <datalist id="sec-parts">
        {partsData.map(p => <option key={p} value={p} />)}
      </datalist>

      <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
        {onCancel && (
          <button type="button" onClick={onCancel} className="px-6 py-2.5 bg-white border border-slate-300 text-slate-700 font-bold tracking-wide rounded-md hover:bg-slate-50 transition-colors uppercase text-sm shadow-sm">
            Cancel
          </button>
        )}
        <button type="submit" className="px-6 py-2.5 bg-indigo-600 text-white font-bold tracking-wide rounded-md hover:bg-indigo-500 transition-colors uppercase text-sm shadow-sm">
          Save Log Entry
        </button>
      </div>
    </form>
  );
}
