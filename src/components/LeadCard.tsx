import React, { useState } from "react";
import { motion } from "motion/react";
import { ExternalLink, Check, X, Mail, TrendingUp, Briefcase, User as UserIcon, Trash2, Send, Loader2 } from "lucide-react";
import { Lead } from "../types";

interface LeadCardProps {
  lead: Lead;
  onStatusUpdate: (id: string, status: 'approved' | 'rejected') => void;
  onDelete: (id: string) => void;
}

export function LeadCard({ lead, onStatusUpdate, onDelete }: LeadCardProps) {
  const [isSending, setIsSending] = useState(false);
  const [sendSuccess, setSendSuccess] = useState(false);
  const [email, setEmail] = useState(lead.email || "");

  const scoreColor = lead.lead_score >= 8 ? "text-emerald-400" : lead.lead_score >= 5 ? "text-amber-400" : "text-rose-400";
  const statusColor = {
    pending: "bg-charcoal-700 text-gray-400",
    approved: "bg-emerald-900/30 text-emerald-400 border border-emerald-500/20",
    rejected: "bg-rose-900/30 text-rose-400 border border-rose-500/20"
  };

  const handleSendEmail = async () => {
    if (!email) {
      alert("Please provide an email address first.");
      return;
    }

    setIsSending(true);
    try {
      const res = await fetch("/api/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: email,
          subject: `Partnership Inquiry: ${lead.company_name}`,
          body: lead.custom_outreach_draft
        })
      });

      if (!res.ok) throw new Error("Failed to deliver message.");

      setSendSuccess(true);
      setTimeout(() => setSendSuccess(false), 3000);
    } catch (error) {
      console.error(error);
      alert("Email delivery failed. Check logs.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="bg-charcoal-800 border border-charcoal-700 rounded-xl overflow-hidden shadow-xl"
      id={`lead-${lead.id}`}
    >
      <div className="p-5 border-b border-charcoal-700 flex justify-between items-start">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-lg font-medium text-white truncate max-w-[200px]">{lead.company_name}</h3>
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor[lead.status]}`}>
              {lead.status.toUpperCase()}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <a 
              href={lead.linkedin_url} 
              target="_blank" 
              referrerPolicy="no-referrer"
              className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 transition-colors underline decoration-blue-500/30"
            >
              LinkedIn <ExternalLink size={10} />
            </a>
            {email && (
              <span className="text-[10px] text-gray-500 font-mono">
                {email}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end">
          <div className="flex items-center gap-1 text-sm font-mono font-bold">
            <TrendingUp size={14} className={scoreColor} />
            <span className={scoreColor}>INTENT: {lead.lead_score}/10</span>
          </div>
        </div>
      </div>

      <div className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-gray-500 uppercase tracking-wider font-semibold">
              <UserIcon size={12} /> Contact
            </div>
            <p className="text-sm text-gray-200 truncate">{lead.decision_maker_name || "Unknown"}</p>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-gray-500 uppercase tracking-wider font-semibold">
              <Mail size={12} /> Email
            </div>
            <input 
              type="text" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="bg-transparent border-b border-charcoal-700 text-sm text-blue-300 focus:outline-none focus:border-blue-500 w-full transition-colors"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Trigger Event</div>
          <p className="text-sm text-gray-300 leading-relaxed italic border-l-2 border-charcoal-700 pl-3 line-clamp-3">
            "{lead.trigger_event_summary}"
          </p>
        </div>

        <div className="bg-charcoal-900/50 p-4 rounded-lg space-y-2 border border-charcoal-700 relative overflow-hidden">
          <div className="flex items-center gap-2 text-xs text-gray-500 uppercase tracking-wider font-semibold">
            <Briefcase size={12} /> Outreach Pitch
          </div>
          <p className="text-sm text-gray-300 leading-relaxed font-serif">
            {lead.custom_outreach_draft}
          </p>
          
          <button 
            onClick={handleSendEmail}
            disabled={isSending || !email}
            className={`mt-4 w-full py-2 rounded-lg flex items-center justify-center gap-2 text-sm font-bold transition-all shadow-lg ${
              sendSuccess 
                ? "bg-emerald-600 text-white" 
                : "bg-blue-600 hover:bg-blue-500 text-white disabled:bg-charcoal-700 disabled:text-gray-500"
            }`}
          >
            {isSending ? (
              <Loader2 className="animate-spin" size={16} />
            ) : sendSuccess ? (
              <><Check size={16} /> SENT</>
            ) : (
              <><Send size={16} /> SEND OUTREACH</>
            )}
          </button>
        </div>
      </div>

      <div className="p-3 bg-charcoal-900/30 border-t border-charcoal-700 flex justify-between gap-2">
        <button 
          onClick={() => onDelete(lead.id!)}
          className="p-2 text-gray-600 hover:text-rose-400 transition-colors"
          title="Delete Lead"
        >
          <Trash2 size={18} />
        </button>
        <div className="flex gap-2">
          <button 
            onClick={() => onStatusUpdate(lead.id!, 'rejected')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all border ${
              lead.status === 'rejected' ? "bg-rose-900/20 border-rose-500 text-rose-400" : "border-transparent text-gray-500 hover:text-rose-400"
            }`}
          >
            REJECT
          </button>
          <button 
            onClick={() => onStatusUpdate(lead.id!, 'approved')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all border ${
              lead.status === 'approved' ? "bg-emerald-900/20 border-emerald-500 text-emerald-400" : "border-transparent text-gray-500 hover:text-emerald-400"
            }`}
          >
            APPROVE
          </button>
        </div>
      </div>
    </motion.div>
  );
}
