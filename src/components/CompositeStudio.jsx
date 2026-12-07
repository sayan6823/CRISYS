import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Download,
  RefreshCw,
  SlidersHorizontal,
  Send,
  Search,
  FileSpreadsheet,
  ScanFace,
  ChevronDown,
  ChevronUp,
  Sparkles,
  CheckCircle2,
  Clock,
  Cpu,
  X,
  AlertTriangle,
  Pencil,
  BookmarkPlus
} from 'lucide-react';
import { apiRequest } from '../api.js';

const PRESET_PROMPTS = [
  {
    label: 'Witness Case A (Female · Round Glasses)',
    text: 'Adult woman with an oval face, almond-shaped eyes with long eyelashes, medium-length wavy hair parted to the side, thin arched eyebrows, a small button nose, full lips slightly smiling, and wearing round glasses. Calm and serene expression.'
  },
  {
    label: 'Witness Case B (Male · Fade & Beard)',
    text: 'Man in his early 30s with a well-defined oval face, warm tan skin, and a neatly trimmed medium-length beard that fades on the sides. Dark brown wavy hair in a fade haircut flowing to the right. Confident, thoughtful demeanor.'
  },
  {
    label: 'Witness Case C (Teen · Curly Afro & Glasses)',
    text: 'Teenager, African with a round face and full cheeks, large almond-shaped eyes, broad flat nose, deep rich ebony skin tones, short tightly curled afro, thick black-rimmed glasses slightly askew, startled surprised expression.'
  }
];

const STRUCTURED_FIELDS = [
  { key: 'gender', label: 'Gender', options: ['', 'male', 'female', 'unspecified'] },
  { key: 'ageGroup', label: 'Age Group', options: ['', 'teenager', 'early 20s', 'late 20s', 'early 30s', '30s', 'middle-aged (40s)', '50s', 'senior (60+)'] },
  { key: 'faceType', label: 'Face Contour', options: ['', 'oval', 'round with full cheeks', 'square angular', 'heart-shaped', 'long narrow'] },
  { key: 'eyeType', label: 'Eye Shape', options: ['', 'almond-shaped', 'large round', 'monolid', 'deep-set', 'hooded', 'narrow'] },
  { key: 'eyebrows', label: 'Eyebrows', options: ['', 'natural', 'thin arched', 'thick straight', 'thick bushy', 'raised arched'] },
  { key: 'noseShape', label: 'Nose Shape', options: ['', 'small button', 'medium straight', 'broad flat', 'aquiline', 'broad'] },
  { key: 'mouthType', label: 'Mouth / Lips', options: ['', 'neutral', 'full lips slightly smiling', 'slight smile', 'thin lips', 'stern', 'slightly open'] },
  { key: 'hairStyle', label: 'Hair Style', options: ['', 'short fade', 'fade haircut with wavy top flowing right', 'medium-length wavy parted to the side', 'short tightly curled afro', 'long straight', 'long wavy', 'short receding', 'bald'] },
  { key: 'hairColor', label: 'Hair Color', options: ['', 'black', 'dark brown', 'blonde', 'salt and pepper gray', 'auburn'] },
  { key: 'facialHair', label: 'Facial Hair', options: ['', 'none', 'neatly trimmed medium beard', 'heavy full beard', 'light stubble', 'goatee', 'mustache'] },
  { key: 'glasses', label: 'Eyewear', options: ['', 'none', 'round glasses', 'thick black-rimmed glasses', 'rectangular glasses', 'wireframe glasses', 'sunglasses'] },
  { key: 'skinTone', label: 'Complexion', options: ['', 'fair', 'warm tan', 'olive', 'medium brown', 'deep rich ebony'] },
  { key: 'expression', label: 'Expression', options: ['', 'calm serene', 'confident thoughtful', 'calm neutral', 'serious stern', 'startled surprised'] },
  { key: 'misc', label: 'Marks / Misc', options: ['', 'none', 'facial scar', 'cheek mole', 'freckles', 'long eyelashes'] }
];

export default function CompositeStudio({ settings, onUpdateSettings }) {
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  const [promptInput, setPromptInput] = useState('');
  const [showStructured, setShowStructured] = useState(false);
  const [structuredOverrides, setStructuredOverrides] = useState({});
  const [engineOverride, setEngineOverride] = useState(settings?.preferred_engine || 'auto');
  const [usePencilFilter, setUsePencilFilter] = useState(
    settings?.apply_pencil_filter !== undefined ? Boolean(settings.apply_pencil_filter) : true
  );

  const [generating, setGenerating] = useState(false);
  const [retryingImageId, setRetryingImageId] = useState(null);
  const [expandedTraces, setExpandedTraces] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  const [matchModal, setMatchModal] = useState(null);
  const [saveRegistryTarget, setSaveRegistryTarget] = useState(null);
  const [saveRegistryForm, setSaveRegistryForm] = useState({
    full_name: '',
    alias: '',
    age: '30',
    status: 'PERSON OF INTEREST',
    charges: 'Pending Forensic Investigation',
    notes: ''
  });
  const [savingRegistry, setSavingRegistry] = useState(false);
  const [successBanner, setSuccessBanner] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const threadEndRef = useRef(null);

  const openSaveRegistryModal = (img, attributes) => {
    setSaveRegistryTarget({ img, attributes: attributes || {} });
    setSaveRegistryForm({
      full_name: '',
      alias: 'Unidentified Subject',
      age: '30',
      status: 'PERSON OF INTEREST',
      charges: activeChat?.title || 'Composite Intake Investigation',
      notes: img.prompt_used || ''
    });
  };

  const handleSaveToRegistry = async (e) => {
    e.preventDefault();
    if (!saveRegistryTarget || savingRegistry) return;
    setSavingRegistry(true);
    setErrorBanner('');
    setSuccessBanner('');
    try {
      const data = await apiRequest('/api/registry', {
        method: 'POST',
        body: JSON.stringify({
          imageId: saveRegistryTarget.img.id,
          full_name: saveRegistryForm.full_name,
          alias: saveRegistryForm.alias,
          age: Number(saveRegistryForm.age) || 30,
          gender: saveRegistryTarget.attributes.gender || 'unspecified',
          status: saveRegistryForm.status,
          charges: saveRegistryForm.charges,
          notes: saveRegistryForm.notes,
          attributes: saveRegistryTarget.attributes
        })
      });
      setSaveRegistryTarget(null);
      setSuccessBanner(
        `Committed composite to Suspect Registry as ${data.suspect.record_code} (${data.suspect.full_name}).`
      );
    } catch (err) {
      setErrorBanner(err.message);
    } finally {
      setSavingRegistry(false);
    }
  };

  useEffect(() => {
    if (settings?.preferred_engine) setEngineOverride(settings.preferred_engine);
    if (settings?.apply_pencil_filter !== undefined) setUsePencilFilter(Boolean(settings.apply_pencil_filter));
  }, [settings]);

  const loadChats = async (selectId = null) => {
    const data = await apiRequest('/api/chats');
    const list = data.chats || [];
    setChats(list);

    if (selectId) {
      setActiveChatId(selectId);
    }
  };

  const loadChatDetails = async (chatId) => {
    if (!chatId) return;
    try {
      const data = await apiRequest(`/api/chats/${chatId}`);
      setActiveChat(data.chat);
      setMessages(data.messages || []);
      setTitleDraft(data.chat.title);
      setStructuredOverrides({});
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  useEffect(() => {
    loadChats().catch((err) => setErrorBanner(err.message));
  }, []);

  useEffect(() => {
    if (activeChatId) {
      loadChatDetails(activeChatId);
    }
  }, [activeChatId]);

  const handleNewChat = () => {
    // Opens a fresh unsaved draft dossier without creating empty rows in DB until something is generated
    setErrorBanner('');
    setSuccessBanner('');
    setActiveChatId(null);
    setActiveChat(null);
    setMessages([]);
    setStructuredOverrides({});
    setPromptInput('');
    setEditingTitle(false);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/chats/${deleteTarget.id}`, { method: 'DELETE' });
      const remaining = chats.filter((c) => c.id !== deleteTarget.id);
      setChats(remaining);
      setDeleteTarget(null);
      if (activeChatId === deleteTarget.id) {
        setActiveChatId(null);
        setActiveChat(null);
        setMessages([]);
        setStructuredOverrides({});
      }
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleSaveTitle = async () => {
    if (!activeChat || !titleDraft.trim()) {
      setEditingTitle(false);
      return;
    }
    try {
      await apiRequest(`/api/chats/${activeChat.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: titleDraft.trim() })
      });
      setActiveChat((prev) => ({ ...prev, title: titleDraft.trim() }));
      setChats((prev) => prev.map((c) => (c.id === activeChat.id ? { ...c, title: titleDraft.trim() } : c)));
    } catch (err) {
      setErrorBanner(err.message);
    } finally {
      setEditingTitle(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    if (!activeChat) return;
    try {
      await apiRequest(`/api/chats/${activeChat.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus })
      });
      setActiveChat((prev) => ({ ...prev, status: newStatus }));
      setChats((prev) => prev.map((c) => (c.id === activeChat.id ? { ...c, status: newStatus } : c)));
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleGenerate = async (e) => {
    if (e) e.preventDefault();
    if (generating) return;
    const hasText = promptInput.trim().length > 0;
    const hasStruct = Object.values(structuredOverrides).some((v) => String(v || '').trim() !== '');
    if (!hasText && !hasStruct) return;

    setErrorBanner('');
    setSuccessBanner('');
    setGenerating(true);
    try {
      const targetId = activeChatId || 'draft';
      const data = await apiRequest(`/api/chats/${targetId}/generate`, {
        method: 'POST',
        body: JSON.stringify({
          prompt: promptInput,
          structuredOverrides: showStructured ? structuredOverrides : {},
          engineOverride,
          applyPencilFilter: usePencilFilter
        })
      });

      setMessages((prev) => [...prev, data.userMessage, data.assistantMessage]);
      setStructuredOverrides({});
      setPromptInput('');
      if (data.chat) {
        setActiveChat(data.chat);
        setActiveChatId(data.chat.id);
        setTitleDraft(data.chat.title);
      } else {
        setActiveChat((prev) => (prev ? { ...prev, title: data.chatTitle, active_attributes: data.active_attributes } : prev));
      }
      await loadChats(data.chat?.id || activeChatId);
      setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    } catch (err) {
      setErrorBanner(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleRetryImage = async (messageId, image, altEngine = null) => {
    if (retryingImageId) return;
    setErrorBanner('');
    setRetryingImageId(image.id);
    try {
      const targetEngine = altEngine || engineOverride;

      const data = await apiRequest(`/api/images/${image.id}/retry`, {
        method: 'POST',
        body: JSON.stringify({
          engineOverride: targetEngine,
          applyPencilFilter: usePencilFilter
        })
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, images: [...(m.images || []), data.image] }
            : m
        )
      );
      await loadChats(activeChatId);
    } catch (err) {
      setErrorBanner(err.message);
    } finally {
      setRetryingImageId(null);
    }
  };

  const handleCrossMatch = async (attributes) => {
    try {
      const data = await apiRequest('/api/registry/match', {
        method: 'POST',
        body: JSON.stringify({ attributes })
      });
      setMatchModal({ attributes, matches: data.matches || [] });
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const filteredChats = chats.filter(
    (c) =>
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.case_code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex-1 flex min-h-0 bg-[#F4F6F9]">
      {/* Left Sidebar: Persistent Case Dossiers */}
      <aside className="w-72 xl:w-80 bg-white border-r border-[#CBD5E1] flex flex-col shrink-0">
        <div className="p-3.5 border-b border-[#E2E8F0] space-y-2.5">
          <button
            type="button"
            onClick={handleNewChat}
            className="w-full py-2 px-3 bg-[#0F1F38] hover:bg-[#162B4D] text-white text-xs font-semibold rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Case Dossier
          </button>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter cases by ID or title..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-[11px] font-mono text-[#475569]">
          <span>CASE ARCHIVE ({filteredChats.length})</span>
          <span className="text-[#166534]">DB SYNCED</span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
          {filteredChats.length === 0 && (
            <div className="p-4 text-xs text-[#64748B] leading-relaxed">
              No saved case dossiers yet. Generate a composite sketch to save a case automatically.
            </div>
          )}
          {filteredChats.map((chat) => {
            const isActive = chat.id === activeChatId;
            return (
              <div
                key={chat.id}
                onClick={() => setActiveChatId(chat.id)}
                className={`group px-3.5 py-3 cursor-pointer transition-colors ${
                  isActive ? 'bg-[#EFF6FF] border-l-4 border-l-[#0F1F38]' : 'hover:bg-[#F8FAFC] border-l-4 border-l-transparent'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#E2E8F0] text-[#1E293B]">
                        {chat.case_code}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                          chat.status === 'ACTIVE'
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : chat.status === 'CLOSED'
                            ? 'bg-[#DCFCE7] text-[#166534]'
                            : 'bg-[#E0E7FF] text-[#1E3A8A]'
                        }`}
                      >
                        {chat.status}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#0F172A] truncate">{chat.title}</div>
                    <div className="text-[11px] font-mono text-[#64748B] mt-1 flex items-center gap-2">
                      <span>{chat.image_count || 0} sketches</span>
                      <span>·</span>
                      <span>{chat.message_count || 0} logs</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    title="Delete case dossier & stored outputs"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(chat);
                    }}
                    className="p-1 text-[#94A3B8] hover:text-[#991B1B] hover:bg-[#FEF2F2] rounded opacity-70 group-hover:opacity-100 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Main Composite Studio */}
      <section className="flex-1 flex flex-col min-w-0">
        {/* Case Top Control Bar (shown in both Draft Intake and Active Saved Case) */}
        <div className="bg-white border-b border-[#CBD5E1] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          {activeChat ? (
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-mono font-semibold px-2 py-1 rounded bg-[#0F1F38] text-white">
                {activeChat.case_code}
              </span>
              {editingTitle ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveTitle()}
                    onBlur={handleSaveTitle}
                    autoFocus
                    className="px-2 py-1 text-sm font-semibold border border-[#1D4ED8] rounded focus:outline-none"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingTitle(true)}
                  className="flex items-center gap-1.5 text-sm font-semibold text-[#0F1F38] hover:text-[#1D4ED8] truncate cursor-pointer"
                >
                  <span className="truncate">{activeChat.title}</span>
                  <Pencil className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                </button>
              )}

              <select
                value={activeChat.status}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="text-[11px] font-mono bg-[#F8FAFC] border border-[#CBD5E1] rounded px-2 py-1 text-[#334155]"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="REVIEW">REVIEW</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-xs font-mono font-semibold px-2 py-1 rounded bg-[#1E40AF] text-white">
                NEW DRAFT DOSSIER
              </span>
              <span className="text-xs text-[#64748B] truncate">
                Unsaved until first composite is generated
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-1.5 text-xs text-[#334155] bg-[#F8FAFC] border border-[#CBD5E1] rounded px-2.5 py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={usePencilFilter}
                onChange={(e) => {
                  setUsePencilFilter(e.target.checked);
                  onUpdateSettings?.({ apply_pencil_filter: e.target.checked });
                }}
                className="accent-[#0F1F38]"
              />
              <span className="font-mono text-[11px]">OpenCV Pencil DSP</span>
            </label>

            <div className="flex items-center gap-1.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded px-2.5 py-1">
              <Cpu className="w-3.5 h-3.5 text-[#475569]" />
              <select
                value={engineOverride}
                onChange={(e) => {
                  setEngineOverride(e.target.value);
                  onUpdateSettings?.({ preferred_engine: e.target.value });
                }}
                className="text-xs font-mono bg-transparent text-[#0F1F38] focus:outline-none"
              >
                <option value="auto">Engine: Agentic Auto (FLUX + Realistic SD)</option>
                <option value="aihorde-realistic">Engine: Cloud Realistic SD (No Key Needed)</option>
                <option value="hf-space-flux">Engine: Cloud FLUX.1-schnell (Free)</option>
                <option value="hf-space-sd35">Engine: Cloud SD 3.5 Turbo (Free)</option>
                <option value="local-forensic">Engine: Local Forensic (&lt;100ms)</option>
                <option value="hf-flux">Engine: HF Router FLUX (Token)</option>
                <option value="openai-image">Engine: OpenAI DALL-E 3</option>
              </select>
            </div>
          </div>
        </div>

        {errorBanner && (
          <div className="mx-5 mt-3 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs px-4 py-2.5 rounded flex items-center justify-between">
            <span>{errorBanner}</span>
            <button type="button" onClick={() => setErrorBanner('')} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {successBanner && (
          <div className="mx-5 mt-3 bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] text-xs px-4 py-2.5 rounded flex items-center justify-between">
            <span>{successBanner}</span>
            <button type="button" onClick={() => setSuccessBanner('')} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Thread Scroll Area */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {messages.length === 0 ? (
            <div className="max-w-3xl mx-auto bg-white border border-[#CBD5E1] rounded-md p-6 space-y-5">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#1E40AF] font-semibold">
                  Case Intake Ready · {activeChat?.case_code || 'NEW DRAFT'}
                </div>
                <h2 className="text-lg font-semibold text-[#0F1F38] mt-1">
                  Enter Witness Description or Select a Forensic Preset
                </h2>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                  All prompts, extracted facial attributes, and generated composite sketches are automatically persisted to the SQLite case archive until you explicitly delete this case dossier.
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="text-[11px] font-mono text-[#64748B] uppercase">
                  Sample Witness Testimonies (From CRISYS Research Corpus)
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                  {PRESET_PROMPTS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setPromptInput(preset.text)}
                      className="text-left p-3 bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD5E1] hover:border-[#93C5FD] rounded transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-[#0F1F38] mb-0.5">{preset.label}</div>
                      <div className="text-xs text-[#475569] line-clamp-2">{preset.text}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="max-w-4xl mx-auto flex justify-end">
                    <div className="bg-[#0F1F38] text-white rounded-md px-4 py-3 max-w-2xl shadow-xs">
                      <div className="text-[10px] font-mono text-[#94A3B8] uppercase mb-1 flex items-center justify-between gap-4">
                        <span>INVESTIGATOR INPUT</span>
                        <span>
                          {new Date(
                            String(msg.created_at || '').endsWith('Z') ? msg.created_at : `${msg.created_at}Z`
                          ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed">{msg.content}</p>
                    </div>
                  </div>
                );
              }

              const isExpanded = Boolean(expandedTraces[msg.id]);
              return (
                <div key={msg.id} className="max-w-5xl mx-auto">
                  <div className="bg-white border border-[#CBD5E1] rounded-md shadow-xs overflow-hidden">
                    <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#166534]" />
                        <span className="text-xs font-mono font-semibold text-[#0F1F38]">
                          FORENSIC COMPOSITE OUTPUT
                        </span>
                        <span className="text-[11px] font-mono text-[#64748B]">
                          · {(msg.images || []).length} candidate(s) stored
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCrossMatch(msg.attributes)}
                          className="text-xs font-medium px-2.5 py-1 bg-white hover:bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE] rounded flex items-center gap-1.5 cursor-pointer"
                        >
                          <ScanFace className="w-3.5 h-3.5" />
                          Cross-Match Registry
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTraces((p) => ({ ...p, [msg.id]: !p[msg.id] }))
                          }
                          className="text-xs font-mono px-2.5 py-1 bg-white hover:bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] rounded flex items-center gap-1 cursor-pointer"
                        >
                          <span>Agent Telemetry</span>
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* Summary & Extracted Attribute Chips */}
                    <div className="px-4 pt-3 pb-2 space-y-2 border-b border-[#F1F5F9]">
                      <p className="text-xs text-[#334155] leading-relaxed">{msg.content}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(msg.attributes || {})
                          .filter(([k, v]) => k !== 'sketchType' && v && v !== 'none' && v !== 'unspecified')
                          .map(([k, v]) => (
                            <span
                              key={k}
                              className="text-[11px] font-mono px-2 py-0.5 bg-[#F8FAFC] border border-[#CBD5E1] text-[#334155] rounded"
                            >
                              <strong className="text-[#0F1F38]">{k}:</strong> {v}
                            </span>
                          ))}
                      </div>
                    </div>

                    {/* Expandable Agentic Pipeline Trace */}
                    {isExpanded && (
                      <div className="bg-[#F8FAFC] border-b border-[#CBD5E1] px-4 py-3 space-y-2">
                        <div className="text-[11px] font-mono font-semibold text-[#475569]">
                          AGENTIC ORCHESTRATION TRACE
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                          {(msg.agent_trace || []).map((t) => (
                            <div key={t.step} className="bg-white border border-[#CBD5E1] rounded p-2.5 text-xs">
                              <div className="flex items-center justify-between font-mono text-[10px] text-[#1E40AF] mb-1">
                                <span>{t.step}</span>
                                <span>{t.durationMs}ms</span>
                              </div>
                              <div className="font-semibold text-[#0F1F38] text-xs">{t.agent}</div>
                              <div className="text-[11px] text-[#475569] mt-0.5">{t.summary}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Generated Images Grid (supports original + multiple retry candidates) */}
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {(msg.images || []).map((img, idx) => {
                        const isRetryingThis = retryingImageId === img.id;
                        const altEngine =
                          img.engine === 'aihorde-realistic' ? 'hf-space-flux' : 'aihorde-realistic';
                        const altLabel =
                          img.engine === 'aihorde-realistic' ? 'Try FLUX.1 Cloud' : 'Try Realistic SD';

                        return (
                          <div
                            key={img.id}
                            className="border border-[#CBD5E1] rounded-md bg-[#F8FAFC] overflow-hidden flex flex-col"
                          >
                            <div className="px-3 py-2 bg-white border-b border-[#E2E8F0] flex items-center justify-between text-[11px] font-mono">
                              <span className="font-semibold text-[#0F1F38]">
                                {idx === 0 ? 'PRIMARY COMPOSITE' : `CANDIDATE #${idx + 1}`}
                              </span>
                              <span className="text-[#64748B] flex items-center gap-1">
                                <Clock className="w-3 h-3" /> {img.latency_ms}ms
                              </span>
                            </div>

                            <div className="aspect-[6/7] bg-white flex items-center justify-center p-2">
                              <img
                                src={img.url}
                                alt={`Composite ${img.seed}`}
                                className="w-full h-full object-contain border border-[#E2E8F0]"
                              />
                            </div>

                            <div className="p-2.5 bg-white border-t border-[#E2E8F0] space-y-2">
                              <div className="flex items-center justify-between text-[10px] font-mono text-[#64748B]">
                                <span className="truncate">{img.model_label}</span>
                                <span>SEED {img.seed}</span>
                              </div>
                              {String(img.model_label || '').includes('Fallback') && (
                                <div className="text-[10px] text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B] rounded px-2 py-1 leading-snug">
                                  Public cloud AI quota temporarily busy — add a free HuggingFace token in <strong>Engines &amp; Keys</strong> for unlimited fast FLUX.1 portraits.
                                </div>
                              )}

                              <div className="grid grid-cols-2 gap-1.5">
                                <a
                                  href={`/api/images/${img.id}/download?format=raw`}
                                  className="py-1.5 px-2 bg-[#0F1F38] hover:bg-[#162B4D] text-white text-[11px] font-medium rounded flex items-center justify-center gap-1 transition-colors"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Download PNG
                                </a>
                                <a
                                  href={`/api/images/${img.id}/download?format=evidence`}
                                  className="py-1.5 px-2 bg-white hover:bg-[#F1F5F9] text-[#0F1F38] border border-[#CBD5E1] text-[11px] font-medium rounded flex items-center justify-center gap-1 transition-colors"
                                >
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                  Evidence Sheet
                                </a>
                              </div>

                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  disabled={Boolean(retryingImageId)}
                                  onClick={() => handleRetryImage(msg.id, img)}
                                  className="py-1.5 px-2 bg-[#EFF6FF] hover:bg-[#DBEAFE] disabled:opacity-50 text-[#1E40AF] border border-[#BFDBFE] text-[11px] font-medium rounded flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                >
                                  <RefreshCw className={`w-3.5 h-3.5 ${isRetryingThis ? 'animate-spin' : ''}`} />
                                  Retry / Another
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(retryingImageId)}
                                  onClick={() => handleRetryImage(msg.id, img, altEngine)}
                                  className="py-1.5 px-2 bg-[#F8FAFC] hover:bg-[#F1F5F9] disabled:opacity-50 text-[#334155] border border-[#CBD5E1] text-[11px] font-medium rounded flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  {altLabel}
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => openSaveRegistryModal(img, msg.attributes)}
                                className="w-full py-1.5 px-2 bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border border-[#F59E0B] text-[11px] font-semibold rounded flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <BookmarkPlus className="w-3.5 h-3.5" />
                                Save to Suspect Registry
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={threadEndRef} />
        </div>

        {/* Bottom Witness Statement & Structured Attribute Composer */}
        <div className="bg-white border-t border-[#CBD5E1] p-4 space-y-3">
          {showStructured && (
            <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-md p-3.5">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-mono font-semibold text-[#0F1F38]">
                  STRUCTURED FORENSIC ATTRIBUTE OVERRIDES (CONDENSE_PROMPT)
                </span>
                <button
                  type="button"
                  onClick={() => setStructuredOverrides({})}
                  className="text-[11px] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  Reset Fields
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7 gap-2.5">
                {STRUCTURED_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="block text-[10px] font-mono text-[#475569] mb-0.5">
                      {field.label}
                    </label>
                    <select
                      value={structuredOverrides[field.key] || ''}
                      onChange={(e) =>
                        setStructuredOverrides((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full px-2 py-1 text-xs bg-white border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8]"
                    >
                      {field.options.map((opt) => (
                        <option key={opt || 'auto'} value={opt}>
                          {opt || '— Auto —'}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleGenerate} className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
            <button
              type="button"
              onClick={() => setShowStructured((s) => !s)}
              className={`px-3 py-2.5 rounded border text-xs font-medium flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                showStructured
                  ? 'bg-[#0F1F38] text-white border-[#0F1F38]'
                  : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Attributes</span>
            </button>

            <div className="flex-1">
              <textarea
                rows={2}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleGenerate();
                  }
                }}
                placeholder={
                  messages.length > 0
                    ? 'Enter a new suspect description or refine previous sketch (e.g. "Add rectangular glasses and make the beard heavier")...'
                    : 'Describe suspect facial features (e.g. "Male in early 30s, oval face, warm tan skin, neatly trimmed beard, wavy fade haircut")...'
                }
                className="w-full px-3.5 py-2 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded focus:outline-none focus:bg-white focus:border-[#1D4ED8] resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={generating}
              className="px-5 py-2.5 bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold rounded flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>{generating ? 'Synthesizing...' : 'Synthesize Sketch'}</span>
            </button>
          </form>
        </div>
      </section>

      {/* Delete Chat Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-[#091426]/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#CBD5E1] rounded-md max-w-md w-full p-5 space-y-4 shadow-lg">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-[#FEF2F2] border border-[#FECACA] rounded text-[#991B1B]">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#0F1F38]">Delete Case Dossier?</h3>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                  Deleting <strong className="font-mono">{deleteTarget.case_code}</strong> ({deleteTarget.title}) will permanently purge all chat logs and its {deleteTarget.image_count || 0} stored composite image(s) from the database and disk.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded hover:bg-[#F8FAFC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-1.5 text-xs font-semibold bg-[#991B1B] hover:bg-[#7F1D1D] text-white rounded cursor-pointer"
              >
                Permanently Delete Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Registry Cross-Match Modal */}
      {matchModal && (
        <div className="fixed inset-0 bg-[#091426]/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#CBD5E1] rounded-md max-w-3xl w-full max-h-[85vh] flex flex-col shadow-lg overflow-hidden">
            <div className="bg-[#0F1F38] text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono text-[#FBBF24]">CRIMINAL IDENTIFICATION MODULE</div>
                <h3 className="text-base font-semibold">Suspect Registry Attribute Cross-Match</h3>
              </div>
              <button
                type="button"
                onClick={() => setMatchModal(null)}
                className="p-1 hover:bg-[#162B4D] rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {matchModal.matches.map((m) => (
                <div
                  key={m.id}
                  className="border border-[#CBD5E1] rounded p-3 flex flex-col sm:flex-row gap-4 items-center bg-[#F8FAFC]"
                >
                  <img
                    src={m.sketch_url}
                    alt={m.full_name}
                    className="w-24 h-28 object-contain bg-white border border-[#CBD5E1] rounded shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono font-semibold text-[#1E40AF] mr-2">
                          {m.record_code}
                        </span>
                        <span className="text-sm font-semibold text-[#0F1F38]">{m.full_name}</span>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded ${
                          m.confidence >= 65
                            ? 'bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]'
                            : 'bg-[#E2E8F0] text-[#334155]'
                        }`}
                      >
                        {m.confidence}% MATCH
                      </span>
                    </div>
                    <div className="text-xs text-[#475569]">
                      <strong>Status:</strong> {m.status} · <strong>Charges:</strong> {m.charges}
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {m.matchedFeatures.map((feat) => (
                        <span
                          key={feat}
                          className="text-[10px] font-mono px-1.5 py-0.5 bg-white border border-[#CBD5E1] rounded text-[#334155]"
                        >
                          {feat}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Save to Suspect Registry Modal */}
      {saveRegistryTarget && (
        <div className="fixed inset-0 bg-[#091426]/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#CBD5E1] rounded-md max-w-lg w-full shadow-lg overflow-hidden">
            <div className="bg-[#0F1F38] text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono text-[#FBBF24]">SUSPECT REGISTRY COMMIT</div>
                <h3 className="text-base font-semibold">Save Composite Output to Registry</h3>
              </div>
              <button
                type="button"
                onClick={() => setSaveRegistryTarget(null)}
                className="p-1 hover:bg-[#162B4D] rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveToRegistry} className="p-5 space-y-3">
              <div className="flex items-center gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded p-2.5">
                <img
                  src={saveRegistryTarget.img.url}
                  alt="Composite preview"
                  className="w-14 h-16 object-contain bg-white border border-[#CBD5E1] rounded shrink-0"
                />
                <div className="text-[11px] font-mono text-[#475569] space-y-0.5">
                  <div className="font-semibold text-[#0F1F38]">SEED {saveRegistryTarget.img.seed}</div>
                  <div>{saveRegistryTarget.img.model_label}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                    Suspect Full Name / Case Label *
                  </label>
                  <input
                    type="text"
                    required
                    value={saveRegistryForm.full_name}
                    onChange={(e) => setSaveRegistryForm((p) => ({ ...p, full_name: e.target.value }))}
                    placeholder="e.g. John Doe / Witness Subject #4"
                    className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                    Alias / Tag
                  </label>
                  <input
                    type="text"
                    value={saveRegistryForm.alias}
                    onChange={(e) => setSaveRegistryForm((p) => ({ ...p, alias: e.target.value }))}
                    className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                    Estimated Age
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="100"
                    value={saveRegistryForm.age}
                    onChange={(e) => setSaveRegistryForm((p) => ({ ...p, age: e.target.value }))}
                    className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                    Dossier Status
                  </label>
                  <select
                    value={saveRegistryForm.status}
                    onChange={(e) => setSaveRegistryForm((p) => ({ ...p, status: e.target.value }))}
                    className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="PERSON OF INTEREST">PERSON OF INTEREST</option>
                    <option value="ACTIVE ALERT">ACTIVE ALERT</option>
                    <option value="WITNESS COMPOSITE MATCH">WITNESS COMPOSITE MATCH</option>
                    <option value="ARCHIVED CASE">ARCHIVED CASE</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                  Investigation / Charges Reference
                </label>
                <input
                  type="text"
                  value={saveRegistryForm.charges}
                  onChange={(e) => setSaveRegistryForm((p) => ({ ...p, charges: e.target.value }))}
                  className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                  Forensic Notes
                </label>
                <textarea
                  rows={2}
                  value={saveRegistryForm.notes}
                  onChange={(e) => setSaveRegistryForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8] resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setSaveRegistryTarget(null)}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRegistry}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#0F1F38] hover:bg-[#162B4D] text-white rounded cursor-pointer disabled:opacity-60"
                >
                  {savingRegistry ? 'Saving...' : 'Commit to Suspect Registry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
