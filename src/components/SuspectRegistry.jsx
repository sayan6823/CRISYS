import React, { useEffect, useState } from 'react';
import { ScanFace, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { apiRequest } from '../api.js';

export default function SuspectRegistry() {
  const [suspects, setSuspects] = useState([]);
  const [query, setQuery] = useState('');
  const [matchQuery, setMatchQuery] = useState({
    gender: '',
    faceType: '',
    eyeType: '',
    glasses: '',
    facialHair: ''
  });
  const [matchResults, setMatchResults] = useState(null);

  const loadSuspects = () => {
    apiRequest('/api/registry')
      .then((data) => setSuspects(data.suspects || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadSuspects();
  }, []);

  const handleDeleteCustom = async (id) => {
    await apiRequest(`/api/registry/${id}`, { method: 'DELETE' });
    setSuspects((prev) => prev.filter((s) => s.id !== id));
    if (matchResults) {
      setMatchResults((prev) => prev.filter((s) => s.id !== id));
    }
  };

  const runMatch = async (e) => {
    e.preventDefault();
    const data = await apiRequest('/api/registry/match', {
      method: 'POST',
      body: JSON.stringify({ attributes: matchQuery })
    });
    setMatchResults(data.matches || []);
  };

  const displayed = (matchResults || suspects).filter(
    (s) =>
      s.full_name.toLowerCase().includes(query.toLowerCase()) ||
      s.record_code.toLowerCase().includes(query.toLowerCase()) ||
      s.charges.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-7xl w-full mx-auto space-y-6">
      <div className="bg-white border border-[#CBD5E1] rounded-md p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#1E40AF] font-semibold">
            Optional Criminal Identification Module
          </div>
          <h2 className="text-lg font-semibold text-[#0F1F38]">
            Suspect Reference Registry &amp; Forensic Cross-Match
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Synthetic research records used for demonstrating attribute-weighted facial composite matching.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by record code or name..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      {/* Quick Attribute Matcher Bar */}
      <form
        onSubmit={runMatch}
        className="bg-white border border-[#CBD5E1] rounded-md p-4 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end"
      >
        <div>
          <label className="block text-[10px] font-mono text-[#475569] mb-1">GENDER</label>
          <select
            value={matchQuery.gender}
            onChange={(e) => setMatchQuery((p) => ({ ...p, gender: e.target.value }))}
            className="w-full px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded"
          >
            <option value="">Any</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-mono text-[#475569] mb-1">FACE TYPE</label>
          <select
            value={matchQuery.faceType}
            onChange={(e) => setMatchQuery((p) => ({ ...p, faceType: e.target.value }))}
            className="w-full px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded"
          >
            <option value="">Any</option>
            <option value="oval">Oval</option>
            <option value="round">Round</option>
            <option value="square">Square</option>
            <option value="heart">Heart</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-mono text-[#475569] mb-1">EYE TYPE</label>
          <select
            value={matchQuery.eyeType}
            onChange={(e) => setMatchQuery((p) => ({ ...p, eyeType: e.target.value }))}
            className="w-full px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded"
          >
            <option value="">Any</option>
            <option value="almond-shaped">Almond</option>
            <option value="monolid">Monolid</option>
            <option value="deep-set">Deep-set</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-mono text-[#475569] mb-1">EYEWEAR</label>
          <select
            value={matchQuery.glasses}
            onChange={(e) => setMatchQuery((p) => ({ ...p, glasses: e.target.value }))}
            className="w-full px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded"
          >
            <option value="">Any</option>
            <option value="round glasses">Round Glasses</option>
            <option value="rectangular glasses">Rectangular Glasses</option>
            <option value="thick black-rimmed glasses">Thick Black-Rimmed</option>
            <option value="none">None</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-mono text-[#475569] mb-1">FACIAL HAIR</label>
          <select
            value={matchQuery.facialHair}
            onChange={(e) => setMatchQuery((p) => ({ ...p, facialHair: e.target.value }))}
            className="w-full px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded"
          >
            <option value="">Any</option>
            <option value="neatly trimmed beard">Trimmed Beard</option>
            <option value="mustache">Mustache</option>
            <option value="none">Clean-Shaven</option>
          </select>
        </div>
        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 py-1.5 px-3 bg-[#0F1F38] hover:bg-[#162B4D] text-white text-xs font-semibold rounded flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ScanFace className="w-3.5 h-3.5" />
            Rank Match
          </button>
          {matchResults && (
            <button
              type="button"
              onClick={() => {
                setMatchResults(null);
                setMatchQuery({ gender: '', faceType: '', eyeType: '', glasses: '', facialHair: '' });
              }}
              className="py-1.5 px-2.5 bg-white border border-[#CBD5E1] text-xs rounded hover:bg-[#F8FAFC] cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </form>

      {/* Dossier Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayed.map((s) => (
          <div key={s.id} className="bg-white border border-[#CBD5E1] rounded-md overflow-hidden flex flex-col">
            <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-4 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-bold text-[#0F1F38]">{s.record_code}</span>
              <div className="flex items-center gap-1.5">
                {s.confidence !== undefined && s.confidence !== null ? (
                  <span
                    className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${
                      s.confidence >= 65
                        ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]'
                        : s.confidence >= 40
                        ? 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]'
                        : 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]'
                    }`}
                  >
                    {s.confidence}% MATCH
                  </span>
                ) : (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#E2E8F0] text-[#334155]">
                    {s.status}
                  </span>
                )}
                {!['sus-001', 'sus-002', 'sus-003', 'sus-004', 'sus-005'].includes(s.id) && (
                  <button
                    type="button"
                    title="Delete custom registry record"
                    onClick={() => handleDeleteCustom(s.id)}
                    className="p-1 text-[#94A3B8] hover:text-[#991B1B] rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 flex gap-4">
              <img
                src={s.sketch_url}
                alt={s.full_name}
                className="w-28 h-32 object-contain bg-[#F8FAFC] border border-[#CBD5E1] rounded shrink-0"
              />
              <div className="space-y-1.5 min-w-0">
                <h3 className="text-sm font-semibold text-[#0F1F38] truncate">{s.full_name}</h3>
                <div className="text-[11px] font-mono text-[#64748B]">
                  Alias: {s.alias} · Age {s.age} · {s.gender}
                </div>
                <div className="text-xs text-[#334155] flex items-start gap-1">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#92400E] shrink-0 mt-0.5" />
                  <span>{s.charges}</span>
                </div>
                <p className="text-[11px] text-[#475569] leading-snug">{s.notes}</p>
                {s.matchedFeatures && s.matchedFeatures.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {s.matchedFeatures.map((feat) => (
                      <span
                        key={feat}
                        className="text-[10px] font-mono px-1.5 py-0.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded text-[#334155]"
                      >
                        {feat}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
