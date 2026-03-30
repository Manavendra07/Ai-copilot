import React, { useState, useRef, useEffect } from "react";
import axios from "axios";
import profileimg from "../assets/ab.jpg";
import {
  Bot,
  FileText,
  Mail,
  BarChart3,
  CalendarSync,
  SendHorizontal,
  X,
  Paperclip,
} from "lucide-react";
import MessageBubble from "./MessageBubble.jsx";
import { CONTEXT_CONFIG } from "./landingData.js";

const SUGGESTED_TASKS = [
  { icon: FileText, label: "Summarize\nMeeting", color: "#2563eb" },
  { icon: Mail, label: "Draft Email", color: "#2563eb" },
  { icon: BarChart3, label: "Analyze Data", color: "#2563eb" },
  { icon: CalendarSync, label: "Schedule Sync", color: "#2563eb" },
];

export default function ChatPanel({
  companyId,
  chatHistory,
  setChatHistory,
  pastQuestions,
  setPastQuestions,
  onClose,
}) {
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const chatEndRef = useRef(null);

  const config = CONTEXT_CONFIG[companyId] || CONTEXT_CONFIG.hospital;

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory]);

  const sendMessage = async (customMessage = null) => {
    const userMsg = customMessage || message;
    if (!userMsg.trim()) return;

    setMessage("");
    const userTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const newChatHistory = [
      ...chatHistory,
      { role: "user", text: userMsg, time: userTime },
    ];
    setChatHistory(newChatHistory);

    if (!pastQuestions.includes(userMsg)) {
      setPastQuestions((prev) => [userMsg, ...prev]);
    }

    setIsLoading(true);

    // Add a placeholder bot message for streaming
    const botTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setChatHistory((prev) => [
      ...prev,
      { role: "bot", text: "", time: botTime, suggestions: [], isStreaming: true },
    ]);

    const API_BASE = import.meta.env.VITE_API_BASE || ""; // Use relative in prod, or env var
    try {
      const response = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          message: userMsg,
          history: newChatHistory
            .slice(-6)                                          // Only send last 6 msgs
            .map((c) => ({ role: c.role, text: c.text })),
        }),
      });

      if (!response.ok) throw new Error("Failed to connect to server");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let accumulatedText = "";
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop(); // Keep the last incomplete line in the buffer

        for (const line of lines) {
          if (line.trim() === "") continue;
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (data.chunk) {
                accumulatedText += data.chunk;
                // Don't show the suggestions separator in the stream
                const displayBody = accumulatedText.split('---SUGGESTIONS---')[0];
                
                setChatHistory((prev) => {
                  const updated = [...prev];
                  const lastIdx = updated.length - 1;
                  if (updated[lastIdx]?.role === "bot") {
                    updated[lastIdx] = { ...updated[lastIdx], text: displayBody };
                  }
                  return updated;
                });
              } else if (data.final) {
                setChatHistory((prev) => {
                  const updated = [...prev];
                  const lastIdx = updated.length - 1;
                  if (updated[lastIdx]?.role === "bot") {
                    updated[lastIdx] = { 
                      ...updated[lastIdx], 
                      text: data.reply, 
                      suggestions: data.suggestions,
                      isStreaming: false 
                    };
                  }
                  return updated;
                });
              } else if (data.error) {
                throw new Error(data.error);
              }
            } catch (e) {
              // Ignore partial JSON parse errors
              console.warn("JSON parse error for SSE data chunk:", e);
            }
          }
        }
      }
    } catch (error) {
      console.error("Chat Error:", error);
      setChatHistory((prev) => {
        const updated = [...prev];
        const lastIdx = updated.length - 1;
        updated[lastIdx] = {
          ...updated[lastIdx],
          text: `**Error:** ${error.message || "Something went wrong."}`,
          isStreaming: false,
        };
        return updated;
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Extract first name from greeting or use "there"
  const userName = "there";

  return (
    <div className="fixed inset-0 sm:inset-auto sm:bottom-20 sm:right-5 z-50 flex h-full sm:h-[80%] sm:max-h-[640px] w-full sm:w-[400px] sm:rounded-[1.25rem] overflow-hidden shadow-2xl animate-[slide-up-chat_0.35s_cubic-bezier(0.16,1,0.3,1)_both]">
      <div className="flex-1 flex flex-col bg-white overflow-hidden">
        {/* Header */}
        <header className="flex items-center justify-between px-4 py-3.5 border-b border-[#e5e7eb] bg-white">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 shadow-[0_2px_8px_rgba(37,99,235,0.25)]" style={{ background: "linear-gradient(135deg, #2563eb, #3b82f6)" }}>
              <img src={profileimg} className="w-full h-full rounded-full object-cover" alt="" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#111827] leading-[1.3] m-0">{config.fullName || "Office Assistant"}</h2>
              <span className="flex items-center gap-1.5 text-[10px] font-bold text-[#22c55e] tracking-widest uppercase">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-[glow-pulse_2s_ease-in-out_infinite]" />
                ACTIVE SESSION
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all active:scale-90"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 bg-[#fafbfc] scroll-smooth custom-scrollbar">
          <div className="flex flex-col gap-4">
            {chatHistory.map((chat, index) => (
              <MessageBubble
                key={index}
                chat={chat}
                isLast={index === chatHistory.length - 1}
                isLoading={isLoading}
                onSuggestionClick={(s) => sendMessage(s)}
                accentColor={config.color}
                userName={userName}
              />
            ))}

            {isLoading && (
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 min-w-[28px] rounded-full bg-[#eff6ff] border border-[#dbeafe] flex items-center justify-center">
                  <Bot size={14} color="#2563eb" />
                </div>
                <div className="flex items-center gap-1 px-3 py-2 bg-[#f0f2f5] rounded-2xl">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#9ca3af] animate-[bounce-dot_1.2s_infinite_ease-in-out]" style={{ animationDelay: "0s" }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#9ca3af] animate-[bounce-dot_1.2s_infinite_ease-in-out]" style={{ animationDelay: "0.15s" }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#9ca3af] animate-[bounce-dot_1.2s_infinite_ease-in-out]" style={{ animationDelay: "0.3s" }} />
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        </div>

        {/* Suggested Tasks */}
        {chatHistory.length <= 2 && !isLoading && (
          <div className="p-3 bg-white border-t border-[#f0f1f3]">
            <p className="text-[10px] font-bold text-[#9ca3af] tracking-widest uppercase mb-2">SUGGESTED TASKS</p>
            <div className="grid grid-cols-2 gap-2">
              {SUGGESTED_TASKS.map((task, i) => {
                const Icon = task.icon;
                return (
                  <button
                    key={i}
                    className="flex items-center gap-2 px-3 py-2.5 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl text-[13px] font-medium text-[#374151] cursor-pointer transition-all hover:bg-[#eff6ff] hover:border-[#bfdbfe] hover:text-[#1d4ed8] hover:-translate-y-0.5 hover:shadow-[0_2px_8px_rgba(37,99,235,0.08)] text-left"
                    onClick={() => sendMessage(task.label.replace("\n", " "))}
                  >
                    <Icon size={16} color={task.color} />
                    <span>{task.label.replace("\n", " ")}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Input Area */}
        <div className="px-4 py-3 bg-white border-t border-[#e5e7eb]">
          <div className="flex items-center gap-2 bg-[#f3f4f6] rounded-full py-1.5 px-1.5 pl-3.5 border border-[#e5e7eb] transition-all focus-within:border-[#93c5fd] focus-within:shadow-[0_0_0_3px_rgba(59,130,246,0.1)] focus-within:bg-white">
            <Paperclip size={16} className="text-[#9ca3af] flex-shrink-0 cursor-pointer hover:text-[#6b7280] transition-colors" />
            <input
              id="chat-input"
              type="text"
              className="flex-1 border-none bg-transparent outline-none text-sm text-[#111827] placeholder:text-[#9ca3af]"
              placeholder="Ask a question..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              disabled={isLoading}
            />
            <button
              id="send-btn"
              onClick={() => sendMessage(message)}
              disabled={isLoading || !message.trim()}
              className={`w-[34px] h-[34px] min-w-[34px] rounded-full border-none flex items-center justify-center transition-all ${message.trim() && !isLoading ? "bg-[linear-gradient(135deg,#2563eb,#1d4ed8)] cursor-pointer shadow-[0_2px_8px_rgba(37,99,235,0.3)] hover:scale-[1.06] hover:shadow-[0_4px_12px_rgba(37,99,235,0.4)] text-white" : "bg-[#d1d5db] cursor-not-allowed text-white"}`}
            >
              <SendHorizontal size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>

  );
}
