import React, { useState } from 'react';
import { Save, KeyRound, Cpu, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiRequest } from '../api.js';

export default function SettingsView({ settings, onUpdateSettings }) {
  const [engine, setEngine] = useState(settings?.preferred_engine || 'auto');
  const [pencilFilter, setPencilFilter] = useState(
    settings?.apply_pencil_filter !== undefined ? Boolean(settings.apply_pencil_filter) : true
  );
  const [hfToken, setHfToken] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState({ type: '', text: '' });

  const handleSaveEngine = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    try {
      const payload = {
        preferred_engine: engine,
        apply_pencil_filter: pencilFilter
      };
      if (hfToken.trim()) payload.hf_token = hfToken.trim();
      if (openaiKey.trim()) payload.openai_key = openaiKey.trim();
      if (geminiKey.trim()) payload.gemini_key = geminiKey.trim();

      await onUpdateSettings(payload);
      setHfToken('');
      setOpenaiKey('');
      setGeminiKey('');
      setStatusMsg('Engine configuration & API credentials saved to SQLite database.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwMsg({ type: '', text: '' });
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg({ type: 'ok', text: 'Officer passkey updated successfully.' });
    } catch (err) {
      setPwMsg({ type: 'err', text: err.message });
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-4xl w-full mx-auto space-y-6">
      <form onSubmit={handleSaveEngine} className="bg-white border border-[#CBD5E1] rounded-md overflow-hidden">
        <div className="bg-[#0F1F38] text-white px-5 py-3.5 flex items-center gap-2.5">
          <Cpu className="w-4 h-4 text-[#FBBF24]" />
          <h2 className="text-sm font-semibold">AI Synthesis Engine &amp; Agentic Model Configuration</h2>
        </div>

        <div className="p-5 space-y-4">
          {statusMsg && (
            <div className="flex items-center gap-2 bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] text-xs p-3 rounded">
              <CheckCircle2 className="w-4 h-4" />
              <span>{statusMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                Default Image Synthesis Engine
              </label>
              <select
                value={engine}
                onChange={(e) => setEngine(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded"
              >
                <option value="auto">Agentic Auto (Cloud FLUX + Realistic SD + Keys)</option>
                <option value="aihorde-realistic">Cloud Realistic SD (No Key Needed, Works on Render)</option>
                <option value="hf-space-flux">Cloud FLUX.1-schnell (Free Public AI Space)</option>
                <option value="hf-space-sd35">Cloud SD 3.5 Large Turbo (Free Public AI Space)</option>
                <option value="local-forensic">CRISYS Local Forensic Engine v2 (&lt;100ms, Offline)</option>
                <option value="hf-flux">HuggingFace Router FLUX.1-schnell (Requires HF Token)</option>
                <option value="openai-image">OpenAI DALL-E 3 (Requires OpenAI Key)</option>
              </select>
            </div>

            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2.5 text-xs text-[#1E293B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pencilFilter}
                  onChange={(e) => setPencilFilter(e.target.checked)}
                  className="accent-[#0F1F38] w-4 h-4"
                />
                <span>
                  <strong>OpenCV-Grade Pencil Sketch DSP Filter</strong> (Converts RGB AI outputs into grayscale graphite composites)
                </span>
              </label>
            </div>
          </div>

          <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
            <div className="text-xs font-mono font-semibold text-[#475569]">
              OPTIONAL CLOUD MODEL CREDENTIALS (STORED IN LOCAL SQLITE)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#334155] mb-1">
                  HuggingFace Token {settings?.hasHfToken && <span className="text-[#166534] font-mono">(Configured)</span>}
                </label>
                <input
                  type="password"
                  value={hfToken}
                  onChange={(e) => setHfToken(e.target.value)}
                  placeholder="hf_..."
                  className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#334155] mb-1">
                  OpenAI API Key {settings?.hasOpenaiKey && <span className="text-[#166534] font-mono">(Configured)</span>}
                </label>
                <input
                  type="password"
                  value={openaiKey}
                  onChange={(e) => setOpenaiKey(e.target.value)}
                  placeholder="sk-..."
                  className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#334155] mb-1">
                  Gemini API Key {settings?.hasGeminiKey && <span className="text-[#166534] font-mono">(Configured)</span>}
                </label>
                <input
                  type="password"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="AIza..."
                  className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-[#0F1F38] hover:bg-[#162B4D] text-white text-xs font-semibold rounded flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Engine Preferences'}
            </button>
          </div>
        </div>
      </form>

      {/* Officer Security */}
      <form onSubmit={handleChangePassword} className="bg-white border border-[#CBD5E1] rounded-md overflow-hidden">
        <div className="bg-[#F8FAFC] border-b border-[#CBD5E1] px-5 py-3 flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#0F1F38]" />
          <h2 className="text-sm font-semibold text-[#0F1F38]">Officer Passkey Rotation</h2>
        </div>

        <div className="p-5 space-y-3">
          {pwMsg.text && (
            <div
              className={`flex items-center gap-2 text-xs p-2.5 rounded border ${
                pwMsg.type === 'ok'
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              }`}
            >
              {pwMsg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{pwMsg.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Current Passkey</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">New Passkey (min 6 chars)</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={6}
                className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 bg-[#1E40AF] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded cursor-pointer"
            >
              Update Officer Passkey
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
