import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { supabase } from '../../supabaseClient';

export default function PurchaseOrdersTab({ purchaseOrders, poLoading, fetchPurchaseOrders, session, suppliers, items }) {
  const [editingPo, setEditingPo] = useState(null);
  const [editLineItems, setEditLineItems] = useState([]);
  const [printPo, setPrintPo] = useState(null);

  const handleEditPoQty = async (e) => {
    e.preventDefault();
    try {
      for (const item of editLineItems) {
        await supabase.from('po_items').update({ quantity: item.quantity, amount: item.quantity * item.rate }).eq('id', item.id);
      }
      
      const subtotal = editLineItems.reduce((sum, item) => sum + (item.quantity * item.rate), 0);
      const tax = subtotal * (editingPo.gst_percent / 100);
      const grandTotal = subtotal + tax;

      await supabase.from('purchase_orders').update({
        status: 'amended',
        total_amount: subtotal,
        tax_amount: tax,
        grand_total: grandTotal
      }).eq('id', editingPo.id);

      await supabase.from('po_logs').insert([{
        po_id: editingPo.id,
        updated_by: session.user.id,
        action: 'amended',
        details: 'Quantities updated manually'
      }]);

      alert('PO amended successfully!');
      setEditingPo(null);
      fetchPurchaseOrders();
    } catch (err) {
      alert("Error amending PO: " + err.message);
    }
  };

  const openEditModal = (po) => {
    setEditingPo(po);
    setEditLineItems(po.po_items.map(item => ({...item})));
  };

  const handlePrint = (po) => {
    setPrintPo(po);
    setTimeout(() => {
        window.print();
        setPrintPo(null);
    }, 500);
  };

  const printSupplierInfo = printPo ? suppliers.find(s => s.name === printPo.supplier_name) : null;
  const isMaharashtraSupplier = printSupplierInfo && printSupplierInfo.gst_number && printSupplierInfo.gst_number.startsWith('27');

  function numberToWords(num) {
    var a = ['','One ','Two ','Three ','Four ', 'Five ','Six ','Seven ','Eight ','Nine ','Ten ','Eleven ','Twelve ','Thirteen ','Fourteen ','Fifteen ','Sixteen ','Seventeen ','Eighteen ','Nineteen '];
    var b = ['', '', 'Twenty','Thirty','Forty','Fifty', 'Sixty','Seventy','Eighty','Ninety'];
    if ((num = num.toString()).length > 9) return 'overflow';
    var n = ('000000000' + num).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
    if (!n) return '';
    var str = '';
    str += (n[1] != 0) ? (a[Number(n[1])] || b[n[1][0]] + ' ' + a[n[1][1]]) + 'Crore ' : '';
    str += (n[2] != 0) ? (a[Number(n[2])] || b[n[2][0]] + ' ' + a[n[2][1]]) + 'Lakh ' : '';
    str += (n[3] != 0) ? (a[Number(n[3])] || b[n[3][0]] + ' ' + a[n[3][1]]) + 'Thousand ' : '';
    str += (n[4] != 0) ? (a[Number(n[4])] || b[n[4][0]] + ' ' + a[n[4][1]]) + 'Hundred ' : '';
    str += (n[5] != 0) ? ((str != '') ? 'and ' : '') + (a[Number(n[5])] || b[n[5][0]] + ' ' + a[n[5][1]]) + 'Only ' : 'Only';
    return str.trim();
  }

  return (
    <div className="space-y-6">
      {/* PRINT OVERLAY */}
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #print-section, #print-section * { visibility: visible; }
          #print-section { position: absolute; left: 0; top: 0; width: 100%; padding: 0mm; margin: 0; border: none; }
          @page { margin: 5mm; }
          .tally-border { border: 1px solid #000; }
          .tally-border-b { border-bottom: 1px solid #000; }
          .tally-border-r { border-right: 1px solid #000; }
        }
      `}</style>
      
      {printPo && (
        <div id="print-section" className="bg-white text-slate-900 text-[11px] font-sans p-6 w-full">
            <div className="flex justify-between items-start border-b-2 border-black pb-4 mb-4">
                <div className="flex gap-6 items-center">
                   <img src="/GABRIL-LOGO.png" alt="Gabril Industries" className="w-48 object-contain max-h-24" />
                   <div>
                     <p className="font-medium max-w-sm">
                       S No 146/A2, Paramveer Industrial Complex, B-6 & B-12, Tal, Pirangut, Mulshi, Maharashtra 412115
                     </p>
                     <p>Email: accounts@gabril.in</p>
                     <p>Company GSTIN/UIN: 27AAHCG2505J1ZO  |  Company PAN: AAHCG2505J</p>
                   </div>
                </div>
                <div className="text-right">
                   <h2 className="text-xl font-bold border-2 border-black px-6 py-2 tracking-widest text-center uppercase bg-slate-100">PURCHASE ORDER</h2>
                </div>
            </div>

            <div className="tally-border w-full">
               <div className="flex tally-border-b">
                   <div className="w-1/2 tally-border-r p-3 flex flex-col">
                       <p className="font-bold underline uppercase mb-2">Supplier (Bill from):</p>
                       <p className="font-black text-[13px]">{printPo.supplier_name}</p>
                       {printSupplierInfo && printSupplierInfo.supplier_code && <p className="font-bold text-[11px]">Code: {printSupplierInfo.supplier_code}</p>}
                       {printPo.status === 'amended' && <p className="font-bold text-[11px] text-amber-600 mt-1 uppercase border border-amber-600 inline-block px-1">Amended PO</p>}
                       {printSupplierInfo && (
                         <>
                            <p className="mt-1">{printSupplierInfo.address}</p>
                            {printSupplierInfo.contact && <p className="mt-1">Contact: {printSupplierInfo.contact}</p>}
                            <div className="mt-4 text-[10px]">
                               <p className="font-bold">GSTIN/UIN <span className="pl-4">: {printSupplierInfo.gst_number}</span></p>
                               <p className="font-bold">State Name <span className="pl-4">: Maharashtra, Code : 27</span></p>
                            </div>
                         </>
                       )}
                   </div>
                   <div className="w-1/2 flex flex-col">
                       <div className="flex tally-border-b h-12">
                           <div className="w-1/2 tally-border-r p-1 relative">
                             <span className="text-[9px] text-slate-600 block leading-none">Voucher No.</span>
                             <span className="font-bold text-[12px]">{printPo.po_number}</span>
                           </div>
                           <div className="w-1/2 p-1 relative">
                             <span className="text-[9px] text-slate-600 block leading-none">Dated</span>
                             <span className="font-bold text-[12px]">{new Date(printPo.po_date).toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: '2-digit'})}</span>
                           </div>
                       </div>
                       <div className="flex tally-border-b h-12">
                           <div className="w-1/2 tally-border-r p-1 relative">
                             <span className="text-[9px] text-slate-600 block leading-none">Reference No. & Date.</span>
                             <span className="font-bold">{printPo.reference_number || printPo.po_number}</span>
                           </div>
                           <div className="w-1/2 p-1 relative">
                             <span className="text-[9px] text-slate-600 block leading-none">Mode/Terms of Payment</span>
                             <span className="font-bold">{printPo.payment_terms}</span>
                           </div>
                       </div>
                       <div className="flex tally-border-b h-12">
                           <div className="w-1/2 tally-border-r p-1 relative">
                             <span className="text-[9px] text-slate-600 block leading-none">Dispatched through</span>
                             <span className="font-bold">{printPo.dispatched_through}</span>
                           </div>
                           <div className="w-1/2 p-1 relative">
                             <span className="text-[9px] text-slate-600 block leading-none">Other References</span>
                             <span className="font-bold">{printPo.other_references}</span>
                           </div>
                       </div>
                       <div className="flex tally-border-b h-12">
                           <div className="w-1/2 tally-border-r p-1 relative">
                             <span className="text-[9px] text-slate-600 block leading-none">Destination</span>
                             <span className="font-bold">{printPo.destination}</span>
                           </div>
                           <div className="w-1/2 p-1 relative"></div>
                       </div>
                       <div className="p-2 flex-grow">
                           <span className="text-[9px] text-slate-600 block mb-1">Terms of Delivery</span>
                           {printPo.delivery_date && <p className="font-bold">Delivery Date :- {new Date(printPo.delivery_date).toLocaleDateString('en-IN')}</p>}
                           {printPo.delivery_terms && <p className="font-bold">Delivery Terms :- {printPo.delivery_terms}</p>}
                           {printPo.remarks && <p className="font-bold mt-1">{printPo.remarks}</p>}
                       </div>
                   </div>
               </div>
               <table className="w-full">
                  <thead className="tally-border-b text-left">
                     <tr>
                        <th className="p-2 tally-border-r w-72">Description of Goods</th>
                        <th className="p-2 tally-border-r text-center w-16">HSN/SAC</th>
                        <th className="p-2 tally-border-r text-right w-20">Quantity</th>
                        <th className="p-2 tally-border-r text-right w-16">Rate</th>
                        <th className="p-2 tally-border-r text-center w-10">per</th>
                        <th className="p-2 tally-border-r text-right w-12">Disc. %</th>
                        <th className="p-2 text-right w-24">Amount</th>
                     </tr>
                  </thead>
                  <tbody>
                     {printPo.po_items.map((item, idx) => (
                        <tr key={idx}>
                           <td className="px-2 pt-2 pb-1 tally-border-r align-top">
                              <p className="font-bold">{item.item_name}</p>
                              {item.item_description && <p className="text-[10px] text-slate-600 italic mt-0.5">{item.item_description}</p>}
                           </td>
                           <td className="px-2 pt-2 pb-1 tally-border-r text-center align-top">{(item.hsn_sac || items.find(i => i.item_name === item.item_name)?.hsn_sac) || ''}</td>
                           <td className="px-2 pt-2 pb-1 tally-border-r text-right align-top font-bold">{item.quantity} {item.unit}</td>
                           <td className="px-2 pt-2 pb-1 tally-border-r text-right align-top">{Number(item.rate).toFixed(2)}</td>
                           <td className="px-2 pt-2 pb-1 tally-border-r text-center align-top text-[10px]">{item.unit}</td>
                           <td className="px-2 pt-2 pb-1 tally-border-r text-right align-top">{Number(item.discount_percent || 0).toFixed(0)} %</td>
                           <td className="px-2 pt-2 pb-1 text-right font-bold align-top">{Number(item.amount).toFixed(2)}</td>
                        </tr>
                     ))}
                     {isMaharashtraSupplier ? (
                        <>
                           <tr>
                              <td className="px-2 py-0.5 tally-border-r align-top flex justify-end font-bold text-[10px]">INPUT CGST @ {printPo.gst_percent/2}%</td>
                              <td className="px-2 py-0.5 tally-border-r align-top"></td><td className="px-2 py-0.5 tally-border-r align-top"></td><td className="px-2 py-0.5 tally-border-r align-top"></td><td className="px-2 py-0.5 tally-border-r align-top"></td>
                              <td className="px-2 py-0.5 tally-border-r align-top text-right font-bold text-[10px]">{printPo.gst_percent/2} %</td>
                              <td className="px-2 py-0.5 text-right font-bold align-top">{Number(printPo.tax_amount/2).toFixed(2)}</td>
                           </tr>
                           <tr>
                              <td className="px-2 py-0.5 tally-border-r align-top flex justify-end font-bold text-[10px]">INPUT SGST @ {printPo.gst_percent/2}%</td>
                              <td className="px-2 py-0.5 tally-border-r align-top"></td><td className="px-2 py-0.5 tally-border-r align-top"></td><td className="px-2 py-0.5 tally-border-r align-top"></td><td className="px-2 py-0.5 tally-border-r align-top"></td>
                              <td className="px-2 py-0.5 tally-border-r align-top text-right font-bold text-[10px]">{printPo.gst_percent/2} %</td>
                              <td className="px-2 py-0.5 text-right font-bold align-top">{Number(printPo.tax_amount/2).toFixed(2)}</td>
                           </tr>
                        </>
                     ) : (
                        <tr>
                           <td className="px-2 py-0.5 tally-border-r align-top flex justify-end font-bold text-[10px]">INPUT IGST @ {printPo.gst_percent}%</td>
                           <td className="px-2 py-0.5 tally-border-r align-top"></td><td className="px-2 py-0.5 tally-border-r align-top"></td><td className="px-2 py-0.5 tally-border-r align-top"></td><td className="px-2 py-0.5 tally-border-r align-top"></td>
                           <td className="px-2 py-0.5 tally-border-r align-top text-right font-bold text-[10px]">{printPo.gst_percent} %</td>
                           <td className="px-2 py-0.5 text-right font-bold align-top">{Number(printPo.tax_amount).toFixed(2)}</td>
                        </tr>
                     )}
                     <tr className="h-32">
                        <td className="tally-border-r"></td><td className="tally-border-r"></td><td className="tally-border-r"></td>
                        <td className="tally-border-r"></td><td className="tally-border-r"></td><td className="tally-border-r"></td><td></td>
                     </tr>
                  </tbody>
                  <tfoot className="tally-border-t">
                     <tr className="border-t border-black font-bold text-[12px]">
                        <td className="px-2 py-1 tally-border-r text-right italic">Total</td>
                        <td className="px-2 py-1 tally-border-r"></td>
                        <td className="px-2 py-1 tally-border-r text-right">{printPo.po_items.reduce((s,i) => s+Number(i.quantity),0)}</td>
                        <td className="px-2 py-1 tally-border-r"></td><td className="px-2 py-1 tally-border-r"></td><td className="px-2 py-1 tally-border-r"></td>
                        <td className="px-2 py-1 text-right">RS. {Number(printPo.grand_total).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                     </tr>
                  </tfoot>
               </table>
               <div className="flex border-t border-black">
                   <div className="w-2/3 p-2 tally-border-r">
                      <p className="text-[10px]">Amount Chargeable (in words)</p>
                      <p className="font-bold">RUPEES {numberToWords(Math.round(printPo.grand_total)).toUpperCase()}</p>
                   </div>
                   <div className="w-1/3 p-2 text-right">
                      <p className="font-medium mr-4 mt-2">E. & O.E</p>
                   </div>
               </div>
               {printPo.narration && (
                   <div className="border-t border-black p-2 bg-slate-50">
                       <p className="font-bold text-[10px] italic">Remarks / Narration:</p>
                       <p className="whitespace-pre-wrap text-[10px] mt-0.5 font-medium">{printPo.narration}</p>
                   </div>
               )}
            </div>
             <div className="flex justify-between border-t border-black pt-4 mt-4">
                <div className="w-1/2 text-[10px]">
                   <p className="font-bold underline mb-1">Terms & Conditions:</p>
                   <ol className="list-decimal pl-4 space-y-0.5 mb-3">
                      <li>Goods must be delivered in safe packaging.</li>
                      <li>Payment strictly as per mutually agreed terms.</li>
                      <li>Subject to Pune Jurisdiction.</li>
                      <li>PO No. must be quoted on Delivery Challan and Tax Invoice.</li>
                   </ol>
                   <p className="font-bold">Company GSTIN/UIN: <span className="font-normal text-slate-800">27AAHCG2505J1ZO</span></p>
                   <p className="font-bold">Company PAN: <span className="font-normal text-slate-800">AAHCG2505J</span></p>
                </div>
                <div className="text-center pt-6 pr-4 text-[10px]">
                   <p className="font-bold uppercase tracking-widest leading-loose text-xs">For Gabril Industries</p>
                   <div className="mt-12">
                     <p className="italic border-t border-black inline-block px-4 pt-1">Authorized Signatory</p>
                   </div>
                </div>
            </div>
        </div>
      )}

      <h2 className="text-2xl font-bold text-slate-800">Purchase Orders</h2>
      {poLoading ? (
        <p className="text-slate-500">Loading POs...</p>
      ) : purchaseOrders.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
          <p className="text-slate-500">No purchase orders found.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">PO Number</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Supplier</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Amount</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Advance</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200 text-sm">
              {purchaseOrders.map((po) => (
                <tr key={po.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap text-slate-600">{new Date(po.po_date).toLocaleDateString()}</td>
                  <td className="px-6 py-4 whitespace-nowrap font-medium text-slate-900">{po.po_number}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-slate-600">{po.supplier_name}</td>
                  <td className="px-6 py-4 whitespace-nowrap font-semibold text-slate-800">₹{Number(po.grand_total).toFixed(2)}</td>
                  <td className="px-6 py-4 whitespace-nowrap font-semibold text-indigo-600">₹{Number(po.advance_paid || 0).toFixed(2)}</td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                      po.status === 'pending' ? 'bg-amber-100 text-amber-800' :
                      po.status === 'approved' ? 'bg-blue-100 text-blue-800' :
                      po.status === 'received' ? 'bg-cyan-100 text-cyan-800' :
                      'bg-slate-100 text-slate-800'
                    }`}>
                      {po.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right flex justify-end gap-2">
                     <button onClick={() => openEditModal(po)} className="text-slate-400 hover:text-blue-600 p-2 rounded-lg hover:bg-blue-50 transition-all flex items-center gap-2">
                        <span className="text-xs font-bold uppercase">Edit Qty</span>
                     </button>
                     <button onClick={() => handlePrint(po)} className="text-slate-400 hover:text-cyan-600 p-2 rounded-lg hover:bg-cyan-50 transition-all flex items-center gap-2">
                        <Printer size={16} /> <span className="text-xs font-bold uppercase">Print</span>
                     </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* EDIT PO MODAL */}
      {editingPo && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <h3 className="text-xl font-bold text-slate-800">Amend PO Quantities: {editingPo.po_number}</h3>
              <button onClick={() => setEditingPo(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <div className="p-6">
              <form onSubmit={handleEditPoQty}>
                <table className="min-w-full divide-y divide-slate-200 mb-6">
                  <thead>
                    <tr>
                      <th className="px-2 py-2 text-left text-xs font-bold text-slate-500 uppercase">Item</th>
                      <th className="px-2 py-2 text-left text-xs font-bold text-slate-500 uppercase w-32">Qty</th>
                      <th className="px-2 py-2 text-left text-xs font-bold text-slate-500 uppercase">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {editLineItems.map((item, idx) => (
                      <tr key={idx}>
                        <td className="px-2 py-3 font-medium">{item.item_name}</td>
                        <td className="px-2 py-3">
                          <input type="number" required min={item.unit === 'NOS' ? "1" : "0.01"} step={item.unit === 'NOS' ? '1' : '0.01'} value={item.quantity} onChange={(e) => {
                            const newItems = [...editLineItems];
                            newItems[idx].quantity = Number(e.target.value);
                            setEditLineItems(newItems);
                          }} className="w-full px-2 py-1.5 border border-slate-300 rounded focus:ring-cyan-500 sm:text-sm font-medium" />
                        </td>
                        <td className="px-2 py-3">₹{item.rate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex justify-end gap-4">
                  <button type="button" onClick={() => setEditingPo(null)} className="px-4 py-2 border border-slate-300 rounded text-slate-600 hover:bg-slate-50">Cancel</button>
                  <button type="submit" className="bg-cyan-600 hover:bg-cyan-700 text-white px-6 py-2 rounded font-bold shadow-sm transition-colors">Save Amendment</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
