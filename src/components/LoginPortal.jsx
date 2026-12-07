import React, { useEffect, useState } from 'react';
import {
  Shield,
  Lock,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  FileText,
  Cpu,
  Database,
  ScanFace,
  ArrowRight,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { apiRequest } from '../api.js';

const ARCHITECTURE_BLOCKS = [
  {
    code: 'MODULE 01',
    icon: FileText,
    title: 'Witness Statement & NLP Condensation',
    desc: 'Parses unstructured witness testimony or structured facial parameters into normalized forensic descriptors while mitigating demographic prompt bias.'
  },
  {
    code: 'MODULE 02',
    icon: Cpu,
    title: 'Hybrid Agentic Sketch Synthesis',
    desc: 'Orchestrates cloud diffusion models with an OpenCV-grade graphite sketch filter and an instant local anatomical composite fallback.'
  },
  {
    code: 'MODULE 03',
    icon: Database,
    title: 'Persistent Case Dossier Storage',
    desc: 'Every witness prompt, iterative refinement, seed, and generated composite is committed to SQLite storage until explicitly deleted.'
  },
  {
    code: 'MODULE 04',
    icon: ScanFace,
    title: 'Registry Cross-Match & Evidence Export',
    desc: 'Cross-references extracted suspect attributes against indexed dossier records and exports raw PNGs or official Crime Branch evidence sheets.'
  }
];

export default function LoginPortal({ onAuthenticated }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [askStaySignedIn, setAskStaySignedIn] = useState(false);
  const isDefaultCreds = username.trim() === 'admin' && (password === '' || password === 'password');

  const [samples, setSamples] = useState([]);
  const [slideIdx, setSlideIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);

  useEffect(() => {
    apiRequest('/api/public/showcase')
      .then((data) => setSamples(data.samples || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!autoPlay || samples.length <= 1) return;
    const id = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % samples.length);
    }, 5500);
    return () => clearInterval(id);
  }, [autoPlay, samples.length]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password, verifyOnly: true })
      });
      setAskStaySignedIn(true);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const completeLogin = async (rememberMe) => {
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password, rememberMe })
      });
      sessionStorage.setItem('crisys_tab_active', '1');
      setPassword('');
      setAskStaySignedIn(false);
      onAuthenticated(data.user);
    } catch (err) {
      setAskStaySignedIn(false);
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const activeSample = samples[slideIdx];

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F9] text-[#0F172A]">
      {/* Official Government Top Classification Strip */}
      <div className="bg-[#091426] text-[#CBD5E1] text-[11px] font-mono tracking-wider px-4 sm:px-8 py-1.5 flex flex-wrap items-center justify-between border-b border-[#1E293B]">
        <div className="flex items-center gap-3">
          <span className="text-[#FBBF24] font-semibold">OFFICIAL USE ONLY // FORENSIC COMPOSITE DIVISION</span>
          <span className="hidden md:inline text-[#64748B]">|</span>
          <span className="hidden md:inline">NATIONAL CRIMINAL RECOGNITION &amp; IDENTIFICATION SYSTEM</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-[#22C55E]" />
          <span>SYSTEM ONLINE · SQLITE PERSISTENCE ACTIVE</span>
        </div>
      </div>

      {/* Institutional Header */}
      <header className="bg-[#0F1F38] text-white border-b-2 border-[#B45309]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded bg-[#162B4D] border border-[#334155] flex items-center justify-center">
              <Shield className="w-6 h-6 text-[#FBBF24]" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-bold tracking-tight">CRISYS</h1>
                <span className="text-[11px] font-mono px-2 py-0.5 bg-[#162B4D] border border-[#334155] text-[#E2E8F0] rounded">
                  v2.4 WORKSTATION
                </span>
              </div>
              <p className="text-xs text-[#CBD5E1] tracking-wide">
                Criminal Recognition &amp; Identification System — Crime Branch Forensic Portal
              </p>
            </div>
          </div>
          <div className="text-right hidden sm:block">
            <div className="text-[11px] font-mono text-[#94A3B8]">AUTHORIZED PERSONNEL ACCESS</div>
            <div className="text-xs text-[#E2E8F0] font-medium">Forensic Sketching &amp; Suspect Synthesis Unit</div>
          </div>
        </div>
      </header>

      {/* Main Split Portal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left 8 Columns: Interactive Sample Walkthrough Carousel + Minimalistic Block Descriptions */}
        <div className="lg:col-span-8 space-y-6">
          {/* Interactive Sample Input -> Output Carousel */}
          <section className="bg-white border border-[#CBD5E1] rounded-md shadow-xs overflow-hidden">
            <div className="bg-[#F8FAFC] border-b border-[#CBD5E1] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#475569]">
                  Operational Workflow Preview
                </div>
                <h2 className="text-base font-semibold text-[#0F1F38]">
                  How CRISYS Converts Witness Testimony into Forensic Composites
                </h2>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAutoPlay((p) => !p)}
                  title={autoPlay ? 'Pause carousel' : 'Resume carousel'}
                  className="p-1.5 border border-[#CBD5E1] rounded bg-white hover:bg-[#F1F5F9] text-[#334155]"
                >
                  {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  aria-label="Previous sample"
                  onClick={() => setSlideIdx((p) => (samples.length ? (p - 1 + samples.length) % samples.length : 0))}
                  className="p-1.5 border border-[#CBD5E1] rounded bg-white hover:bg-[#F1F5F9] text-[#334155]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono px-2 text-[#475569]">
                  {samples.length ? `${slideIdx + 1} / ${samples.length}` : '—'}
                </span>
                <button
                  type="button"
                  aria-label="Next sample"
                  onClick={() => setSlideIdx((p) => (samples.length ? (p + 1) % samples.length : 0))}
                  className="p-1.5 border border-[#CBD5E1] rounded bg-white hover:bg-[#F1F5F9] text-[#334155]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {activeSample ? (
              <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                {/* Sample Input & Agentic Extraction */}
                <div className="md:col-span-7 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-[11px] font-mono font-semibold">
                      {activeSample.badge}
                    </div>
                    <h3 className="text-lg font-semibold text-[#0F1F38]">{activeSample.title}</h3>

                    <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded p-3.5">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[#64748B] mb-1.5">
                        1. Sample Investigator / Witness Input
                      </div>
                      <p className="text-sm text-[#1E293B] leading-relaxed">
                        &ldquo;{activeSample.inputPrompt}&rdquo;
                      </p>
                    </div>

                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[#64748B] mb-1.5">
                        2. Agentic NLP Extracted Forensic Descriptors
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeSample.extractedTags.map((tag) => (
                          <span
                            key={tag}
                            className="text-xs font-mono px-2 py-0.5 bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] rounded"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#475569]">
                    <span className="font-mono">{activeSample.engineLabel}</span>
                    <span className="inline-flex items-center gap-1 text-[#166534] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Stored in Case DB
                    </span>
                  </div>
                </div>

                {/* Sample Output Composite */}
                <div className="md:col-span-5 bg-[#F8FAFC] border border-[#CBD5E1] rounded p-3 flex flex-col items-center justify-between">
                  <div className="w-full flex items-center justify-between text-[11px] font-mono text-[#475569] mb-2">
                    <span>3. GENERATED COMPOSITE</span>
                    <span>PNG · 768×896</span>
                  </div>
                  <div className="w-full aspect-[6/7] bg-white border border-[#CBD5E1] rounded overflow-hidden flex items-center justify-center">
                    <img
                      src={activeSample.imageUrl}
                      alt={activeSample.title}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="w-full mt-2 flex items-center justify-between text-[11px] font-mono text-[#64748B]">
                    <span>DOWNLOADABLE EVIDENCE</span>
                    <span>RETRY READY</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-sm text-[#64748B] font-mono">Loading operational preview...</div>
            )}

            {/* Slide Selector Bar */}
            <div className="bg-[#F8FAFC] border-t border-[#E2E8F0] px-5 py-2.5 flex items-center gap-2">
              {samples.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  className={`text-xs font-mono px-3 py-1 rounded border transition-colors ${
                    idx === slideIdx
                      ? 'bg-[#0F1F38] text-white border-[#0F1F38]'
                      : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                  }`}
                >
                  Sample 0{idx + 1}
                </button>
              ))}
            </div>
          </section>

          {/* Minimalistic Block-Wise Architecture Descriptions */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-mono uppercase tracking-wider text-[#334155] font-semibold">
                System Architecture &amp; Functional Modules
              </h2>
              <span className="text-xs font-mono text-[#64748B]">CRIME BRANCH STANDARD PROTOCOL</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {ARCHITECTURE_BLOCKS.map((block) => {
                const Icon = block.icon;
                return (
                  <div
                    key={block.code}
                    className="bg-white border border-[#CBD5E1] rounded-md p-4 hover:border-[#94A3B8] transition-colors"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-mono font-semibold text-[#1E40AF] bg-[#EFF6FF] border border-[#DBEAFE] px-2 py-0.5 rounded">
                        {block.code}
                      </span>
                      <Icon className="w-4 h-4 text-[#475569]" />
                    </div>
                    <h3 className="text-sm font-semibold text-[#0F1F38] mb-1">{block.title}</h3>
                    <p className="text-xs text-[#475569] leading-relaxed">{block.desc}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right 4 Columns: Official Officer Login Panel */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6">
          <div className="bg-white border border-[#CBD5E1] rounded-md shadow-xs overflow-hidden">
            <div className="bg-[#0F1F38] px-5 py-4 text-white border-b border-[#1E293B]">
              <div className="flex items-center gap-2 text-[#FBBF24] text-[11px] font-mono uppercase tracking-wider mb-1">
                <Lock className="w-3.5 h-3.5" />
                Secure Officer Authentication
              </div>
              <h2 className="text-lg font-semibold">Workstation Sign-In</h2>
              <p className="text-xs text-[#CBD5E1] mt-0.5">
                Access persistent case dossiers, composite synthesis, and suspect registry matching.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              autoComplete={isDefaultCreds ? 'off' : 'on'}
              data-lpignore={isDefaultCreds ? 'true' : undefined}
              data-1p-ignore={isDefaultCreds ? 'true' : undefined}
              className="p-5 space-y-4"
            >
              {error && (
                <div className="flex items-start gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs p-3 rounded">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#1E293B] mb-1" htmlFor="username">
                  Officer Username / ID
                </label>
                <input
                  id="username"
                  name={isDefaultCreds ? 'default_officer_id' : 'username'}
                  type="text"
                  autoComplete={isDefaultCreds ? 'off' : 'username'}
                  data-lpignore={isDefaultCreds ? 'true' : undefined}
                  data-1p-ignore={isDefaultCreds ? 'true' : undefined}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8] focus:ring-1 focus:ring-[#1D4ED8]"
                  placeholder="admin"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1E293B] mb-1" htmlFor="password">
                  Access Passkey
                </label>
                <input
                  id="password"
                  name={isDefaultCreds ? 'default_officer_passkey' : 'password'}
                  type="password"
                  autoComplete={isDefaultCreds ? 'new-password' : 'current-password'}
                  data-lpignore={isDefaultCreds ? 'true' : undefined}
                  data-1p-ignore={isDefaultCreds ? 'true' : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8] focus:ring-1 focus:ring-[#1D4ED8]"
                  placeholder="password"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-[#0F1F38] hover:bg-[#162B4D] disabled:opacity-60 text-white text-sm font-semibold rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>{loading ? 'Verifying Credentials...' : 'Authenticate & Enter Portal'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {/* Default Credentials Reference Box */}
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded p-3 text-xs space-y-1.5">
                <div className="font-mono text-[11px] font-semibold text-[#334155]">
                  DEFAULT EVALUATION CREDENTIALS
                </div>
                <div className="flex items-center justify-between font-mono text-[11px] text-[#475569]">
                  <span>Username: <strong className="text-[#0F172A]">admin</strong></span>
                  <span>Password: <strong className="text-[#0F172A]">password</strong></span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUsername('admin');
                    setPassword('password');
                  }}
                  className="text-[11px] font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  Fill default officer credentials
                </button>
              </div>
            </form>

            <div className="bg-[#F8FAFC] border-t border-[#E2E8F0] px-5 py-3 text-[11px] text-[#64748B] leading-relaxed">
              Academic &amp; Law Enforcement Research Workstation. All composite generations and case deletions are logged in the local SQLite database.
            </div>
          </div>
        </aside>
      </main>
      {/* Session Persistence Prompt Modal ("Remain Signed In or Not") */}
      {askStaySignedIn && (
        <div className="fixed inset-0 bg-[#091426]/65 flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#CBD5E1] rounded-md max-w-md w-full shadow-lg overflow-hidden">
            <div className="bg-[#0F1F38] text-white px-5 py-3.5 border-b border-[#1E293B]">
              <div className="text-[11px] font-mono text-[#FBBF24] uppercase tracking-wider">
                SESSION PERSISTENCE PROMPT
              </div>
              <h3 className="text-base font-semibold mt-0.5">Remain Signed In on This Browser?</h3>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-[#334155] leading-relaxed">
                Choose whether to keep your CRISYS session signed in when you reopen the website next time, or sign out automatically when you close this tab/browser (default).
              </p>
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => completeLogin(false)}
                  className="w-full py-2.5 px-4 bg-[#0F1F38] hover:bg-[#162B4D] text-white text-xs font-semibold rounded cursor-pointer disabled:opacity-60"
                >
                  No — Sign Out Automatically When Closed (Default)
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => completeLogin(true)}
                  className="w-full py-2.5 px-4 bg-white hover:bg-[#F8FAFC] text-[#0F1F38] border border-[#CBD5E1] text-xs font-semibold rounded cursor-pointer disabled:opacity-60"
                >
                  Yes — Keep Me Signed In Next Time
                </button>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => setAskStaySignedIn(false)}
                className="w-full text-[11px] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
