import React from "react";
import { Bot } from "lucide-react";
import ReactMarkdown from "react-markdown";
import profileimg from "../assets/ab.jpg";


export default function MessageBubble({ chat, isLast, isLoading, onSuggestionClick, accentColor, userName }) {
  const isUser = chat.role === "user";

  return (
    <div className={`flex gap-2 animate-[slide-up-chat_0.3s_cubic-bezier(0.16,1,0.3,1)_both] ${isUser ? "justify-end" : "justify-start items-start"}`}>
      {/* Bot avatar */}
      {!isUser && (
        <div className="w-7 h-7 min-w-7 rounded-full bg-[#eff6ff] border border-[#dbeafe] flex items-center justify-center mt-0.5">
              <img src={profileimg} className="w-full h-full rounded-full object-cover" alt="" />
        </div>
      )}

      <div className={`flex flex-col max-w-[80%] ${isUser ? "items-end" : "items-start"}`}>
        {/* Message bubble */}
        <div className={`px-4 py-3 text-sm leading-6 break-words ${isUser ? "bg-[linear-gradient(135deg,#2563eb,#1d4ed8)] text-white rounded-[1.125rem_1.125rem_0.375rem_1.125rem] shadow-[0_2px_8px_rgba(37,99,235,0.2)]" : "bg-[#f0f2f5] text-[#1f2937] rounded-[1.125rem_1.125rem_1.125rem_0.375rem]"}`}>
          {isUser ? (
            <span>{chat.text}</span>
          ) : (
            <div className="prose-chat-tail">
              <ReactMarkdown
                components={{
                  strong: ({ children }) => <strong className="text-[#1e40af] font-bold">{children}</strong>,
                  ul: ({ children }) => <ul className="border-l-[3px] border-[#2563eb] bg-[#eff6ff] rounded-[0_0.5rem_0.5rem_0] px-4 py-2 my-2 list-disc">{children}</ul>,
                  li: ({ children }) => <li className="text-[13px] leading-[1.6] text-[#1f2937]">{children}</li>,
                  p: ({ children }) => <p className="mb-1.5 last:mb-0">{children}</p>,
                }}
              >
                {chat.text}
              </ReactMarkdown>
            </div>
          )}
        </div>

        {/* Timestamp */}
        {chat.time && (
          <span className={`text-[10px] text-[#9ca3af] mt-1 px-1 ${isUser ? "text-right" : "text-left"}`}>
            {chat.time}
          </span>
        )}

        {/* Suggestion links */}
        {!isUser && chat.suggestions && isLast && !isLoading && (
          <div className="flex flex-wrap gap-3 mt-2 px-1">
            {chat.suggestions.map((sugg, i) => (
              <button
                key={i}
                onClick={() => onSuggestionClick(sugg)}
                className="bg-none border-none text-[#2563eb] text-[13px] font-semibold cursor-pointer p-0 transition-colors hover:text-[#1d4ed8] hover:underline underline-offset-2"
              >
                {sugg}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>

  );
}
