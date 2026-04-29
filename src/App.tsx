import React, { useState, useEffect } from "react";
import { Search, Loader2, Zap, BarChart3, Users, Filter, RefreshCw, LogIn, LogOut, ShieldAlert, Download } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { onAuthStateChanged, User } from "firebase/auth";
import { Lead, ScrapeResponse } from "./types";
import { auth, signInWithGoogle, logout } from "./lib/firebase";
import { processLeadData } from "./services/ai";
import { addLead, getLeads, updateLeadStatus, deleteLead } from "./services/leadService";
import { LeadCard } from "./components/LeadCard";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [target, setTarget] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");

  const statusFlashes = [
    "Analyzing target domain...",
    "Scanning press releases and news...",
    "Extracting corporate leadership data...",
    "Synthesizing OSINT signals...",
    "Gemini 3.1 is calculating intent score...",
    "Drafting personalized outreach..."
  ];

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
      if (currentUser) {
        loadLeads();
      } else {
        setLeads([]);
      }
    });
    return () => unsubscribe();
  }, []);

  const loadLeads = async () => {
    const data = await getLeads();
    setLeads(data);
  };

  const handleScrapeAndProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;

    setIsProcessing(true);
    let flashIdx = 0;
    const interval = setInterval(() => {
      setStatusMessage(statusFlashes[flashIdx % statusFlashes.length]);
      flashIdx++;
    }, 2000);

    try {
      // Step 1: Backend Scrape
      const scrapeRes = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target.includes(".") ? target : null, query: target.includes(".") ? null : target })
      });
      
      if (!scrapeRes.ok) throw new Error("Scraper failed to acquire data.");
      const scrapeData: ScrapeResponse = await scrapeRes.json();

      // Step 2: AI Processor
      const processedLead = await processLeadData(scrapeData.text, scrapeData.url);
      
      if (!processedLead) throw new Error("AI failed to extract structured leads.");

      // Step 3: Save to Firestore
      await addLead(processedLead);
      
      setTarget("");
      loadLeads();
    } catch (error: any) {
      console.error(error);
      alert(error.message || "Failed to process lead.");
    } finally {
      clearInterval(interval);
      setIsProcessing(false);
      setStatusMessage("");
    }
  };

  const handleUpdateStatus = async (id: string, status: 'approved' | 'rejected') => {
    await updateLeadStatus(id, status);
    loadLeads();
  };

  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to delete this lead?")) {
      await deleteLead(id);
      loadLeads();
    }
  };

  const filteredLeads = leads.filter(l => filter === "all" || l.status === filter);

  const exportToCSV = () => {
    if (filteredLeads.length === 0) return;

    const headers = ["Company", "Contact", "Title", "Email", "LinkedIn", "Score", "Status", "Trigger"];
    const rows = filteredLeads.map(l => [
      l.company_name,
      l.decision_maker_name,
      l.decision_maker_title,
      l.email || "",
      l.linkedin_url,
      l.lead_score,
      l.status,
      `"${(l.trigger_event_summary || "").replace(/"/g, '""')}"`
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map(e => e.join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `aurelius_leads_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-charcoal-900 flex flex-col items-center justify-center gap-4">
        <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center animate-pulse shadow-lg shadow-blue-500/20">
          <Zap size={24} className="text-white" fill="white" />
        </div>
        <p className="text-gray-500 font-mono text-sm tracking-widest animate-pulse">BOOTING AURELIUS CORE...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-charcoal-900 selection:bg-blue-500/30">
      {/* Header */}
      <header className="border-b border-charcoal-800 bg-charcoal-900/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <Zap size={18} className="text-white" fill="white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-white">AURELIUS <span className="text-gray-500 font-light">OSINT</span></h1>
          </div>
          <div className="flex items-center gap-6">
            {user ? (
              <>
                <div className="flex items-center gap-2 text-sm text-gray-400">
                  <Users size={16} /> <span>{leads.length} Active Leads</span>
                </div>
                <div className="h-4 w-px bg-charcoal-700"></div>
                <button 
                  onClick={loadLeads}
                  className="p-2 text-gray-500 hover:text-white transition-colors"
                  title="Refresh Leads"
                >
                  <RefreshCw size={18} />
                </button>
                <button 
                  onClick={exportToCSV}
                  disabled={filteredLeads.length === 0}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs font-bold text-gray-400 hover:text-blue-400 disabled:text-gray-700 transition-colors"
                  title="Export to CSV"
                >
                  <Download size={16} /> EXPORT
                </button>
                <button 
                  onClick={logout}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs font-bold text-gray-500 hover:text-white transition-colors"
                >
                  <LogOut size={16} /> LOGOUT
                </button>
              </>
            ) : (
              <button 
                onClick={signInWithGoogle}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-bold shadow-lg transition-all"
              >
                <LogIn size={16} /> SIGN IN
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 space-y-10">
        {/* Input Section */}
        {user ? (
          <section className="max-w-3xl mx-auto text-center space-y-6">
            <div className="space-y-2">
              <h2 className="text-3xl font-semibold text-white">Target Acquisition</h2>
              <p className="text-gray-500">Enter a company website or search query to trigger the OSINT crawler.</p>
            </div>
            
            <form onSubmit={handleScrapeAndProcess} className="relative group">
              <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                <Search size={20} className="text-gray-500 group-focus-within:text-blue-500 transition-colors" />
              </div>
              <input 
                type="text"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="e.g. stripe.com or 'recent startups in fintech series A'"
                className="w-full bg-charcoal-800 border border-charcoal-700 rounded-2xl py-4 pl-12 pr-32 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all shadow-2xl placeholder:text-gray-600"
                disabled={isProcessing}
                id="target-input"
              />
              <button 
                type="submit"
                disabled={isProcessing || !target}
                className="absolute right-2 top-2 bottom-2 px-6 bg-blue-600 hover:bg-blue-500 disabled:bg-charcoal-700 disabled:text-gray-500 text-white rounded-xl font-medium transition-all flex items-center gap-2 shadow-lg"
                id="scrape-btn"
              >
                {isProcessing ? <Loader2 className="animate-spin" size={18} /> : "ANALYZE"}
              </button>
            </form>

            <AnimatePresence>
              {isProcessing && (
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="flex items-center justify-center gap-3 text-blue-400 font-medium"
                >
                  <Loader2 className="animate-spin" size={18} />
                  <span className="text-sm font-mono tracking-wider">{statusMessage}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        ) : (
          <section className="max-w-xl mx-auto py-20 text-center space-y-8 glass-morphism rounded-3xl p-10 border border-charcoal-700">
            <div className="w-20 h-20 bg-blue-600/20 rounded-full flex items-center justify-center mx-auto border border-blue-500/30">
              <ShieldAlert size={40} className="text-blue-400" />
            </div>
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-white uppercase tracking-tighter">System Access Restricted</h2>
              <p className="text-gray-400 leading-relaxed">
                Aurelius OSINT requires authentication to interface with active lead databases and AI synthesis engines.
              </p>
            </div>
            <button 
              onClick={signInWithGoogle}
              className="px-8 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-xl transition-all flex items-center gap-3 mx-auto"
            >
              <LogIn size={20} /> INITIALIZE SCANNER
            </button>
          </section>
        )}

        {/* Filters */}
        <section className="flex items-center justify-between border-b border-charcoal-800 pb-4">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm text-gray-500 font-semibold uppercase tracking-widest">
              <Filter size={14} /> Perspective
            </div>
            <div className="flex p-1 bg-charcoal-800 rounded-lg">
              {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all uppercase tracking-tighter ${
                    filter === f ? "bg-charcoal-700 text-white shadow-inner" : "text-gray-500 hover:text-gray-300"
                  }`}
                  id={`filter-${f}`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
             <div className="flex items-center gap-2 px-3 py-1 bg-charcoal-800 rounded-full border border-charcoal-700 text-xs font-mono text-gray-400">
               <BarChart3 size={12} />
               <span>SYSTEM: ACTIVE</span>
             </div>
          </div>
        </section>

        {/* Lead Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence mode="popLayout">
            {filteredLeads.map((lead) => (
              <div key={lead.id}>
                <LeadCard 
                  lead={lead} 
                  onStatusUpdate={handleUpdateStatus} 
                  onDelete={handleDelete}
                />
              </div>
            ))}
          </AnimatePresence>
          
          {filteredLeads.length === 0 && !isProcessing && (
            <div className="col-span-full py-20 text-center space-y-4 bg-charcoal-800/20 border border-dashed border-charcoal-700 rounded-3xl">
              <p className="text-gray-500 font-serif italic text-lg">"The engine awaits your command. Input a target to begin data acquisition."</p>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-charcoal-800 py-8 text-center">
        <p className="text-xs text-gray-600 font-mono tracking-widest uppercase">
          Aurelius Automated Lead Engine v1.0.0 // Powered by Gemini 3.1 & Playwright
        </p>
      </footer>
    </div>
  );
}
