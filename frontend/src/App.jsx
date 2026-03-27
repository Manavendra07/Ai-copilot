import React, { useState, useEffect, useRef } from "react";
import {
  Bot,
  ChevronDown,
  Sparkles,
  Building2,
  GraduationCap,
  Briefcase,
  ArrowRight,
  Star,
  Shield,
  Activity,
  RefreshCw,
} from "lucide-react";
import { CONTEXT_CONFIG, LANDING_DATA } from "./components/landingData.js";
import ChatPanel from "./components/ChatPanel.jsx";

const CONTEXT_ICONS = {
  hospital: Building2,
  school: GraduationCap,
  office: Briefcase,
};

function App() {
  const [companyId, setCompanyId] = useState("hospital");
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const dropdownRef = useRef(null);

  const [chatHistory, setChatHistory] = useState(() => {
    const saved = localStorage.getItem(`chatHistory_${companyId}`);
    return saved
      ? JSON.parse(saved)
      : [
          {
            role: "bot",
            text: "Hi there! I am your AI Support Agent. How can I help you today?",
            suggestions: ["What are the timings?", "Tell me about facilities."],
          },
        ];
  });

  const [pastQuestions, setPastQuestions] = useState(() => {
    const saved = localStorage.getItem(`pastQuestions_${companyId}`);
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem(`chatHistory_${companyId}`, JSON.stringify(chatHistory));
    localStorage.setItem(`pastQuestions_${companyId}`, JSON.stringify(pastQuestions));
  }, [chatHistory, pastQuestions, companyId]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleContextChange = (newCompanyId) => {
    setCompanyId(newCompanyId);
    setDropdownOpen(false);

    const savedChat = localStorage.getItem(`chatHistory_${newCompanyId}`);
    const savedQuestions = localStorage.getItem(`pastQuestions_${newCompanyId}`);
    const config = CONTEXT_CONFIG[newCompanyId];

    setChatHistory(
      savedChat
        ? JSON.parse(savedChat)
        : [
            {
              role: "bot",
              text: `Hi! I'm your **${config?.fullName || newCompanyId}** AI assistant. Ask me anything!`,
              suggestions: ["What are your timings?", "Contact details?"],
            },
          ]
    );
    setPastQuestions(savedQuestions ? JSON.parse(savedQuestions) : []);
  };

  const handleSync = async () => {
    const urls = {
      hospital: "https://www.fortishealthcare.com/location/fortis-hospital-noida",
      school: "https://www.dpsnoida.co.in/",
      office: "https://www.google.com/about/", // Placeholder
    };

    const targetUrl = urls[companyId];
    if (!targetUrl) return;

    setIsSyncing(true);
    try {
      const resp = await fetch("http://localhost:5000/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, url: targetUrl }),
      });
      const data = await resp.json();
      if (data.success) {
        alert(`Successfully synced knowledge for ${config.fullName}!`);
        // Refresh chat history to reflect new knowledge if needed
        handleContextChange(companyId);
      } else {
        alert(`Sync failed: ${data.error}`);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to connect to sync server.");
    } finally {
      setIsSyncing(false);
    }
  };

  const config = CONTEXT_CONFIG[companyId];
  const landing = LANDING_DATA[companyId];
  const ContextIcon = CONTEXT_ICONS[companyId];

  return (
    <div className="relative min-h-screen overflow-x-hidden font-['IBM_Plex_Sans',_sans-serif]"
         style={{
           "--ctx-primary": landing.colors.primary,
           "--ctx-light": landing.colors.primaryLight,
           "--ctx-accent": landing.colors.accentText
         }}>

      {/* Background */}
      <div className="fixed inset-0 z-0 transition-colors duration-500" 
           style={{ background: landing.colors.heroBg }} />

      {/* Navbar */}
      <nav className="sticky top-0 z-40 backdrop-blur-xl bg-[#0a0f1a]/90 border-b border-white/10">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            {/* Logo + Title */}
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center shadow-xl shadow-black/30"
                   style={{ background: landing.colors.gradient }}>
                <Bot size={24} className="text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white tracking-tight">{config.fullName}</h1>
                <p className="text-xs text-slate-500 font-medium -mt-0.5">Enterprise AI Assistant</p>
              </div>
            </div>

            {/* Right Side Controls */}
            <div className="flex items-center gap-4">
              {/* Context Switcher */}
              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setDropdownOpen(!dropdownOpen)}
                  className="flex items-center gap-3 px-5 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl text-sm font-semibold text-slate-200 transition-all active:scale-95"
                >
                  <ContextIcon size={18} style={{ color: landing.colors.accentText }} />
                  <span>{config.name}</span>
                  <ChevronDown size={16} className={`transition-transform ${dropdownOpen ? "rotate-180" : ""}`} />
                </button>

                {dropdownOpen && (
                  <div className="absolute right-0 mt-3 w-72 bg-[#0f1629] border border-white/10 rounded-3xl p-2 shadow-2xl backdrop-blur-2xl z-50">
                    {["hospital", "school", "office"].map((ctx) => {
                      const Icon = CONTEXT_ICONS[ctx];
                      const c = CONTEXT_CONFIG[ctx];
                      const isActive = ctx === companyId;
                      return (
                        <button
                          key={ctx}
                          onClick={() => handleContextChange(ctx)}
                          className={`flex items-center gap-4 w-full p-4 rounded-2xl text-left transition-all ${isActive ? "bg-white/10" : "hover:bg-white/5"}`}
                        >
                          <div className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0"
                               style={{ background: isActive ? `${LANDING_DATA[ctx].colors.primary}25` : "rgba(255,255,255,0.06)" }}>
                            <Icon size={20} style={{ color: isActive ? LANDING_DATA[ctx].colors.accentText : "#94a3b8" }} />
                          </div>
                          <div>
                            <p className="font-semibold text-white">{c.fullName}</p>
                            <p className="text-xs text-slate-400">{c.name}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Smart Sync Button */}
              <button
                onClick={handleSync}
                disabled={isSyncing}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl border transition-all active:scale-95 ${
                  isSyncing 
                    ? "bg-white/5 border-white/5 text-slate-500 cursor-not-allowed" 
                    : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:border-white/20"
                }`}
                title="Sync Knowledge from Website"
              >
                <RefreshCw size={18} className={`${isSyncing ? "animate-spin text-violet-400" : ""}`} />
                <span className="text-sm font-semibold hidden md:block">
                  {isSyncing ? "Syncing..." : "Sync"}
                </span>
              </button>

              {/* Ask with AI Button */}
              <button
                onClick={() => setIsChatOpen(true)}
                className="flex items-center gap-3 px-7 py-3 text-sm font-bold rounded-2xl text-white shadow-lg shadow-black/40 hover:shadow-xl transition-all active:scale-[0.97]"
                style={{ background: landing.colors.gradient }}
              >
                <Sparkles size={18} />
                Ask with AI
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative z-10 pt-12 pb-16 lg:pt-20 lg:pb-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            {/* Left Content */}
            <div className="space-y-6 text-center lg:text-left">
              <span className="inline-flex items-center gap-2 px-5 py-2 border border-white/10 rounded-full text-xs font-semibold tracking-widest uppercase"
                    style={{ color: landing.colors.accentText, borderColor: `${landing.colors.primary}40` }}>
                <Star size={14} />
                {landing.heroTag}
              </span>

              <h1 className="text-5xl lg:text-6xl xl:text-7xl font-black leading-[1.05] tracking-tighter text-white">
                {landing.heroTitle}
                <span className="block mt-3 bg-clip-text text-transparent" 
                      style={{ backgroundImage: landing.colors.gradient }}>
                  {landing.heroTitleAccent}
                </span>
              </h1>

              <p className="text-lg text-slate-300 max-w-lg mx-auto lg:mx-0 leading-relaxed">
                {landing.heroDescription}
              </p>

              <div className="flex flex-col sm:flex-row items-center gap-5 justify-center lg:justify-start pt-2">
                <button
                  onClick={() => setIsChatOpen(true)}
                  className="flex items-center justify-center gap-3 px-9 py-3.5 text-base font-bold rounded-3xl w-full sm:w-auto transition-all hover:scale-105 active:scale-95 shadow-xl"
                  style={{ background: landing.colors.gradient }}
                >
                  <Bot size={22} />
                  {landing.heroCta}
                  <ArrowRight size={20} />
                </button>

                <div className="flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm text-slate-400">
                  {landing.quickInfo.map((info, i) => {
                    const InfoIcon = info.icon;
                    return (
                      <div key={i} className="flex items-center gap-2">
                        <InfoIcon size={18} style={{ color: landing.colors.accentText }} />
                        <span>{info.text}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Hero Image */}
            <div className="relative flex justify-center lg:justify-end">
              <div className="relative w-full max-w-[520px]">
                <div className="absolute inset-0 bg-gradient-to-br from-violet-500/20 to-transparent rounded-[3rem] blur-3xl" />
                <div className="relative rounded-[2.75rem] overflow-hidden border border-white/10 shadow-2xl">
                  <img
                    src={landing.heroBanner}
                    alt={`${config.fullName} banner`}
                    className="w-full h-auto object-cover"
                    key={companyId}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Bar */}
      <section className="relative z-10 py-12 border-t border-white/5">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            {landing.stats.map((stat, i) => (
              <div
                key={i}
                className="bg-white/[0.04] border border-white/10 rounded-3xl p-6 md:p-8 text-center hover:bg-white/[0.06] transition-all"
                style={{ borderColor: landing.colors.cardBorder }}
              >
                <p className="text-4xl font-extrabold text-white tracking-tighter" 
                   style={{ color: landing.colors.accentText }}>
                  {stat.value}
                </p>
                <p className="text-xs uppercase tracking-[2px] text-slate-400 mt-3 font-semibold">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section className="relative z-10 py-16 lg:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <span className="inline-flex items-center gap-2 text-sm font-bold tracking-widest uppercase text-violet-400">
              <Shield size={16} />
              WHAT WE OFFER
            </span>
            <h2 className="text-4xl lg:text-5xl font-black text-white mt-4 tracking-tight">
              Our Services
            </h2>
            <p className="text-slate-400 mt-4 max-w-md mx-auto">
              Everything you need, powered by intelligent support.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {landing.services.map((service, i) => {
              const ServiceIcon = service.icon;
              return (
                <div
                  key={i}
                  className="group bg-white/[0.04] border border-white/10 rounded-3xl p-7 md:p-8 hover:bg-white/[0.07] hover:border-white/20 transition-all duration-300 hover:-translate-y-1"
                  style={{ borderColor: landing.colors.cardBorder }}
                >
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-8 transition-transform group-hover:scale-110"
                       style={{ background: `${landing.colors.primary}15` }}>
                    <ServiceIcon size={28} style={{ color: landing.colors.accentText }} />
                  </div>
                  <h3 className="text-2xl font-bold text-white mb-4">{service.title}</h3>
                  <p className="text-slate-400 leading-relaxed text-[15px]">
                    {service.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="relative z-10 px-4 sm:px-6 lg:px-8 pb-16">
        <div className="max-w-6xl mx-auto">
          <div 
            className="rounded-3xl p-8 md:p-10 lg:p-12 flex flex-col md:flex-row items-center justify-between gap-8 relative overflow-hidden"
            style={{ background: landing.colors.gradient }}
          >
            <div className="absolute inset-0 bg-black/10" />
            
            <div className="relative z-10">
              <h3 className="text-3xl font-bold text-white">Have a question?</h3>
              <p className="text-white/90 mt-3 text-lg">
                Ask our AI Assistant -- Get instant answers about {config.fullName}
              </p>
            </div>

            <button
              onClick={() => setIsChatOpen(true)}
              className="relative z-10 flex items-center gap-3 bg-white text-[#111827] px-10 py-4 rounded-2xl font-bold text-base hover:bg-white/95 transition-all active:scale-95 shadow-xl"
            >
              <Bot size={22} />
              Ask with AI
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 py-8">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-sm">
            <div className="flex items-center gap-3 text-slate-400">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center" 
                   style={{ background: landing.colors.gradient }}>
                <ContextIcon size={16} color="white" />
              </div>
              <span className="font-medium">{config.fullName}</span>
            </div>

            <p className="flex items-center gap-2 text-slate-500 text-xs">
              <Activity size={14} />
              Powered by Gemini AI + Supabase
            </p>
          </div>
        </div>
      </footer>

      {/* Floating Ask AI Button */}
      <button
        onClick={() => setIsChatOpen(!isChatOpen)}
        className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3 rounded-full text-sm font-bold shadow-2xl transition-all hover:scale-105 active:scale-95"
        style={{ background: landing.colors.gradient }}
      >
        <Bot size={20} />
        {isChatOpen ? "Close AI" : "Ask AI"}
      </button>

      {/* Chat Panel */}
      {isChatOpen && (
        <ChatPanel
          companyId={companyId}
          chatHistory={chatHistory}
          setChatHistory={setChatHistory}
          pastQuestions={pastQuestions}
          setPastQuestions={setPastQuestions}
          onClose={() => setIsChatOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
