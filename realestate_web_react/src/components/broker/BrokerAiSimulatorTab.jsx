import React, { useState } from 'react';

function extractEntities(text) {
  const lower = (text || '').toLowerCase();
  let budget = 'Not Detected';
  const crMatch = lower.match(/(\d+(?:\.\d+)?)\s*(cr|crore|करोड़)/);
  const lakhMatch = lower.match(/(\d+(?:\.\d+)?)\s*(lakh|lakhs|l|लाख)/);
  if (crMatch) budget = `₹${crMatch[1]} Cr`;
  else if (lakhMatch) budget = `₹${lakhMatch[1]} Lakh`;

  let unitType = '3BHK';
  if (lower.includes('4bhk') || lower.includes('4 bhk')) unitType = '4BHK';
  else if (lower.includes('2bhk') || lower.includes('2 bhk')) unitType = '2BHK';
  else if (lower.includes('villa')) unitType = 'Villa';
  else if (lower.includes('plot')) unitType = 'PLOT';

  let locality = 'Noida / NCR';
  const secMatch = text.match(/(Sector\s*\d+|Greater\s*Noida[^\s,]*|Yamuna\s*Expressway|ATS\s*Pristine|Paras\s*Tierea|Gaur\s*City)/i);
  if (secMatch) locality = secMatch[0];

  const token = lower.includes('token') || lower.includes('biana') || lower.includes('बयाना') ? 'Token Ready' : 'Inquiry';
  const loan = lower.includes('sbi') ? 'SBI Home Loan' : lower.includes('loan') ? 'Bank Loan Needed' : 'Self / Cash';

  return { budget, unitType, locality, token, loan };
}

export default function BrokerAiSimulatorTab({ onConvertToLead }) {
  const [callerName, setCallerName] = useState('');
  const [callerPhone, setCallerPhone] = useState('');
  const [transcript, setTranscript] = useState('');

  const parsed = extractEntities(transcript);

  function loadPreset(name, phone, text) {
    setCallerName(name);
    setCallerPhone(phone);
    setTranscript(text);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">On-Device NLP Entity Extraction</h3>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            onClick={() => loadPreset('Vikram Singhal', '+919811987654', 'Namaste bhaiya, mujhe ATS Pristine Sector 150 me 4BHK luxury flat dekhna hai. Budget 2.10 Cr tak ready hai. 5 lakh token biana cheque kal de dunga.')}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
          >
            4BHK Luxury Scenario
          </button>
          <button
            onClick={() => loadPreset('Neha Sharma', '+919876543210', 'Paras Tierea Sector 137 me 3BHK flat chahiye. Budget 85 Lakh hai, SBI home loan approved hai.')}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
          >
            3BHK Loan Scenario
          </button>
          <button
            onClick={() => loadPreset('Anand Kumar', '+919833445566', 'Yamuna Expressway Sector 18 me 150 gaj ka residential plot dekhna hai. Budget 58 Lakh self finance hai.')}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
          >
            Yamuna Plot Scenario
          </button>
          <button
            onClick={() => loadPreset('Kavita Sharma', '+919822334455', 'Gaur City 2 Greater Noida West me 2BHK ready to move flat chahiye. Budget 52 Lakh tak hai.')}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
          >
            Gaur City 2BHK Scenario
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Caller / Client Name</label>
          <input type="text" placeholder="" value={callerName} onChange={(e) => setCallerName(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white" />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
          <input type="text" placeholder="" value={callerPhone} onChange={(e) => setCallerPhone(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" />
        </div>
      </div>

      <div className="text-xs">
        <label className="block font-semibold text-slate-700 mb-1.5">Spoken Hindi / Hinglish Conversation Transcript:</label>
        <textarea
          rows="3"
          placeholder=""
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-amber-50/20"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
          <div className="text-[10px] font-bold text-emerald-700 uppercase">Budget</div>
          <div className="font-black text-emerald-950 mt-1">{parsed.budget}</div>
        </div>
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
          <div className="text-[10px] font-bold text-blue-700 uppercase">Unit Type</div>
          <div className="font-black text-blue-950 mt-1">{parsed.unitType}</div>
        </div>
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
          <div className="text-[10px] font-bold text-amber-700 uppercase">Locality</div>
          <div className="font-black text-amber-950 mt-1">{parsed.locality}</div>
        </div>
        <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
          <div className="text-[10px] font-bold text-purple-700 uppercase">Token Status</div>
          <div className="font-black text-purple-950 mt-1">{parsed.token}</div>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div className="text-[10px] font-bold text-slate-600 uppercase">Financing</div>
          <div className="font-black text-slate-900 mt-1">{parsed.loan}</div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={() => {
            onConvertToLead({
              name: callerName.trim() || 'New AI Lead',
              phone: callerPhone.trim() || '+919800000000',
              budget: parsed.budget === 'Not Detected' ? '₹75 Lakh' : parsed.budget,
              location: parsed.locality,
              type: parsed.unitType,
              stage: parsed.token === 'Token Ready' ? 'TOKEN' : 'NEW',
              notes: transcript.trim(),
            });
          }}
          className="px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs shadow-sm transition"
        >
          Convert to CRM Lead & Add to Kanban
        </button>
      </div>
    </div>
  );
}
