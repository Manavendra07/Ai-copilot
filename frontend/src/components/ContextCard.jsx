import React from "react";
import { Building2, GraduationCap, Briefcase, Sparkles, Zap, Users } from "lucide-react";

const CONTEXT_CONFIG = {
  hospital: {
    id: "hospital",
    name: "Hospital",
    fullName: "City Care Hospital",
    description: "Medical support, appointments, departments & emergency info",
    icon: Building2,
    color: "cyan",
    gradient: "from-cyan-500 to-teal-400",
    textColor: "text-cyan-400",
    bgAccent: "bg-cyan-500/10",
    borderAccent: "border-cyan-500/20",
    glowClass: "glow-hospital",
    borderGlowClass: "border-glow-hospital",
    chipClass: "bg-cyan-500/12 text-cyan-300 border border-cyan-400/20",
    buttonClass: "from-cyan-500 to-teal-400",
    softTextClass: "text-cyan-100/75",
    features: ["24/7 Emergency", "OPD Timings", "Doctor Directory"],
    featureIcon: Sparkles,
  },
  school: {
    id: "school",
    name: "School",
    fullName: "Greenwood High School",
    description: "Academics, fees, admissions, transport & extracurriculars",
    icon: GraduationCap,
    color: "emerald",
    gradient: "from-emerald-500 to-green-400",
    textColor: "text-emerald-400",
    bgAccent: "bg-emerald-500/10",
    borderAccent: "border-emerald-500/20",
    glowClass: "glow-school",
    borderGlowClass: "border-glow-school",
    chipClass: "bg-emerald-500/12 text-emerald-300 border border-emerald-400/20",
    buttonClass: "from-emerald-500 to-green-400",
    softTextClass: "text-emerald-100/75",
    features: ["Fee Structure", "Class Timings", "Admissions"],
    featureIcon: Users,
  },
  office: {
    id: "office",
    name: "Office",
    fullName: "TechNova Solutions",
    description: "HR policies, IT support, leave management & facilities",
    icon: Briefcase,
    color: "violet",
    gradient: "from-violet-500 to-purple-400",
    textColor: "text-violet-400",
    bgAccent: "bg-violet-500/10",
    borderAccent: "border-violet-500/20",
    glowClass: "glow-office",
    borderGlowClass: "border-glow-office",
    chipClass: "bg-violet-500/12 text-violet-300 border border-violet-400/20",
    buttonClass: "from-violet-500 to-purple-400",
    softTextClass: "text-violet-100/75",
    features: ["Leave Policy", "IT Support", "Work From Home"],
    featureIcon: Zap,
  },
};

function ContextCard({ contextId, isSelected, onClick, staggerIndex }) {
  const config = CONTEXT_CONFIG[contextId];
  if (!config) return null;

  const Icon = config.icon;
  const FeatureIcon = config.featureIcon;

  return (
    <button
      id={`context-card-${contextId}`}
      onClick={() => onClick(contextId)}
      className={`
        group relative w-full cursor-pointer rounded-3xl p-5 text-left transition-all duration-500 ease-out md:p-6
        animate-fade-in-up stagger-${staggerIndex}
        ${isSelected
          ? `glass-strong ${config.borderGlowClass} scale-[1.01]`
          : "glass border border-white/[0.06] hover:translate-y-[-2px] hover:border-white/[0.12]"
        }
      `}
    >
      {isSelected && (
        <div className={`absolute inset-0 rounded-3xl ${config.glowClass} opacity-60 pointer-events-none`} />
      )}

      <div className="relative z-10 flex h-full flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div
            className={`
              rounded-2xl p-3 transition-all duration-300
              ${isSelected
                ? `bg-gradient-to-br ${config.gradient} shadow-lg`
                : `${config.bgAccent} group-hover:scale-110`
              }
            `}
          >
            <Icon size={24} className={isSelected ? "text-white" : config.textColor} />
          </div>

          {isSelected && (
            <span
              className={`rounded-full bg-gradient-to-r px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-white ${config.gradient}`}
            >
              Active
            </span>
          )}
        </div>

        <div className="space-y-2">
          <p className={`text-[11px] font-semibold uppercase tracking-[0.24em] ${config.textColor}`}>
            {config.name} Workspace
          </p>
          <h3
            className={`text-lg font-bold transition-colors ${
              isSelected ? "text-white" : "text-slate-200 group-hover:text-white"
            }`}
          >
            {config.fullName}
          </h3>
        </div>

        <p className="text-sm leading-6 text-slate-400">{config.description}</p>

        <div className="mt-auto flex flex-wrap gap-2">
          {config.features.map((feature, i) => (
            <span
              key={i}
              className={`
                inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium
                ${isSelected ? config.chipClass : "border border-white/[0.06] bg-white/[0.04] text-slate-400"}
              `}
            >
              <FeatureIcon size={11} />
              {feature}
            </span>
          ))}
        </div>
      </div>
    </button>
  );
}

function ContextPreviewStat({ label, value, tone = "text-slate-200" }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-black/20 px-4 py-3">
      <p className="text-[10px] uppercase tracking-[0.24em] text-slate-500">{label}</p>
      <p className={`mt-2 text-sm font-semibold ${tone}`}>{value}</p>
    </div>
  );
}

export default ContextCard;
export { CONTEXT_CONFIG, ContextPreviewStat };
