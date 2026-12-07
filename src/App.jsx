import React, { useEffect, useState } from 'react';
import { Shield, Layers, ScanFace, Settings, LogOut, UserCheck } from 'lucide-react';
import { apiRequest } from './api.js';
import LoginPortal from './components/LoginPortal.jsx';
import CompositeStudio from './components/CompositeStudio.jsx';
import SuspectRegistry from './components/SuspectRegistry.jsx';
import SettingsView from './components/SettingsView.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [storageInfo, setStorageInfo] = useState({ label: 'Local SQLite', isCloud: false });
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState('studio');

  const fetchSession = async () => {
    try {
      const data = await apiRequest('/api/auth/me');
      const tabActive = sessionStorage.getItem('crisys_tab_active') === '1';

      // If user chose NOT to remain signed in and opened a new tab/reopened browser, show signed-out homepage by default
      if (!data.rememberMe && !tabActive) {
        await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
        setUser(null);
        setSettings(null);
        return;
      }

      sessionStorage.setItem('crisys_tab_active', '1');
      setUser(data.user);
      setSettings(data.settings);
      if (data.storageMode) {
        setStorageInfo({ label: data.storageMode, isCloud: Boolean(data.isPersistentCloud) });
      }
    } catch {
      setUser(null);
      setSettings(null);
    } finally {
      setBooting(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, []);

  const handleAuthenticated = async (loggedInUser) => {
    setUser(loggedInUser);
    await fetchSession();
  };

  const handleLogout = async () => {
    sessionStorage.removeItem('crisys_tab_active');
    await apiRequest('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setSettings(null);
    setActiveTab('studio');
  };

  const handleUpdateSettings = async (patch) => {
    const updated = await apiRequest('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch)
    });
    setSettings(updated);
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center">
        <div className="text-xs font-mono text-[#334155] flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#0F1F38]" />
          INITIALIZING CRISYS FORENSIC WORKSTATION...
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPortal onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="h-screen flex flex-col bg-[#F4F6F9] text-[#0F172A] overflow-hidden">
      {/* Official Classification Strip */}
      <div className="bg-[#091426] text-[#CBD5E1] text-[10px] font-mono tracking-wider px-4 py-1 flex items-center justify-between border-b border-[#1E293B] shrink-0">
        <span className="text-[#FBBF24]">
          CRIME BRANCH FORENSIC PORTAL // {storageInfo.label.toUpperCase()}
        </span>
        <span className="hidden sm:inline text-[#94A3B8]">
          {storageInfo.isCloud
            ? 'CLOUD POSTGRES + BINARY BLOB STORAGE ACTIVE'
            : 'LOCAL SQLITE ARCHIVE (SET DATABASE_URL FOR CLOUD PERSISTENCE)'}
        </span>
      </div>

      {/* Main Institutional Top Bar */}
      <header className="bg-[#0F1F38] text-white border-b-2 border-[#B45309] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-[#162B4D] border border-[#334155] flex items-center justify-center">
              <Shield className="w-4 h-4 text-[#FBBF24]" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-wide leading-tight">CRISYS</div>
              <div className="text-[10px] font-mono text-[#94A3B8]">FORENSIC COMPOSITE UNIT</div>
            </div>
          </div>

          <nav className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('studio')}
              className={`px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'studio'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-[#CBD5E1] hover:bg-[#162B4D] hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Composite Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('registry')}
              className={`px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'registry'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-[#CBD5E1] hover:bg-[#162B4D] hover:text-white'
              }`}
            >
              <ScanFace className="w-3.5 h-3.5" />
              Suspect Registry
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'settings'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-[#CBD5E1] hover:bg-[#162B4D] hover:text-white'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Engines &amp; Keys
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2 px-2.5 py-1 bg-[#162B4D] border border-[#334155] rounded text-xs">
            <UserCheck className="w-3.5 h-3.5 text-[#22C55E]" />
            <span className="font-medium">{user.full_name}</span>
            <span className="font-mono text-[10px] text-[#94A3B8]">({user.badge_id})</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="px-3 py-1.5 bg-[#162B4D] hover:bg-[#991B1B] border border-[#334155] rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      {/* Active Workspace View */}
      {activeTab === 'studio' && (
        <CompositeStudio settings={settings} onUpdateSettings={handleUpdateSettings} />
      )}
      {activeTab === 'registry' && <SuspectRegistry />}
      {activeTab === 'settings' && (
        <SettingsView settings={settings} onUpdateSettings={handleUpdateSettings} />
      )}
    </div>
  );
}
