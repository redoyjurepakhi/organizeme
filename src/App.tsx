/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo, useRef, FormEvent } from 'react';
import { 
  LayoutDashboard, 
  MessageSquare, 
  PlusCircle, 
  ListTodo, 
  Search, 
  Calendar, 
  Tag, 
  Trash2, 
  CheckCircle2, 
  Clock, 
  TrendingUp, 
  TrendingDown, 
  AlertCircle,
  X,
  Send,
  Loader2,
  ChevronRight,
  Filter,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  Bell,
  Wallet,
  Settings as SettingsIcon,
  CircleDollarSign,
  Edit2,
  Mic,
  MicOff
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, isToday, isSameDay, parseISO, startOfMonth, endOfMonth, isAfter } from 'date-fns';
import { cn } from './lib/utils';
import { Entry, EntryType, Category, ChatMessage, Settings, CurrencyCode } from './types';
import { processChatMessage } from './lib/gemini';

const INITIAL_CATEGORIES: Category[] = [
  { id: '1', name: 'Work', color: '#6366f1' },
  { id: '2', name: 'Personal', color: '#ec4899' },
  { id: '3', name: 'Finance', color: '#22c55e' },
  { id: '4', name: 'Health', color: '#f43f5e' },
  { id: '5', name: 'Emergency', color: '#ef4444' },
  { id: '6', name: 'Customers', color: '#8b5cf6' },
];

const CURRENCIES: { code: CurrencyCode; symbol: string; name: string }[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'USDT', symbol: '₮', name: 'Tether' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real' },
];

export default function App() {
  // --- State ---
  const [entries, setEntries] = useState<Entry[]>(() => {
    const saved = localStorage.getItem('entries');
    return saved ? JSON.parse(saved) : [];
  });
  const [settings, setSettings] = useState<Settings>(() => {
    const saved = localStorage.getItem('settings');
    return saved ? JSON.parse(saved) : { currency: 'USD', notificationsEnabled: true, contacts: [] };
  });
  const [categories, setCategories] = useState<Category[]>(() => {
    const saved = localStorage.getItem('categories');
    return saved ? JSON.parse(saved) : INITIAL_CATEGORIES;
  });
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem('chatHistory');
    return saved ? JSON.parse(saved) : [
      { role: 'assistant', content: 'Hi! I am OrganizeMe. How can I help you organize your life today? You can tell me things like "Spent $15 on lunch" or "John owes me $50 for pizza".', timestamp: new Date().toISOString() }
    ];
  });
  
  const [activeTab, setActiveTab] = useState<'dashboard' | 'chat' | 'list' | 'add' | 'profile'>('dashboard');
  const [editingEntry, setEditingEntry] = useState<Entry | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | 'all'>('all');
  const [selectedDate, setSelectedDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<any>(null);

  // --- Effects ---
  useEffect(() => {
    localStorage.setItem('entries', JSON.stringify(entries));
  }, [entries]);

  useEffect(() => {
    localStorage.setItem('settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem('categories', JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    localStorage.setItem('chatHistory', JSON.stringify(chatMessages));
  }, [chatMessages]);

  useEffect(() => {
    if ('Notification' in window && Notification.permission !== 'granted') {
      Notification.requestPermission();
    }
  }, []);

  // Reminder Checker
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      entries.forEach(entry => {
        if (entry.reminderAt && !entry.hasNotified && isAfter(now, parseISO(entry.reminderAt))) {
          // Trigger notification
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(`OrganizeMe Reminder: ${entry.title}`, {
              body: entry.content,
              icon: '/vite.svg'
            });
          }
          // Mark as notified
          setEntries(prev => prev.map(e => e.id === entry.id ? { ...e, hasNotified: true } : e));
        }
      });
    }, 30000); // Check every 30s
    return () => clearInterval(interval);
  }, [entries]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chatMessages]);

  // --- Helpers ---
  const currencySymbol = useMemo(() => {
    return CURRENCIES.find(c => c.code === settings.currency)?.symbol || '$';
  }, [settings.currency]);

  const addEntry = (newEntry: Omit<Entry, 'id' | 'createdAt'>) => {
    const entry: Entry = {
      ...newEntry,
      id: Math.random().toString(36).substring(2, 9),
      createdAt: new Date().toISOString(),
    };
    setEntries(prev => [entry, ...prev]);
    return entry;
  };

  const updateEntry = (updatedEntry: Entry) => {
    setEntries(prev => prev.map(e => e.id === updatedEntry.id ? updatedEntry : e));
    setEditingEntry(null);
    setActiveTab('list');
  };

  const deleteEntry = (id: string) => {
    setEntries(prev => prev.filter(e => e.id !== id));
  };

  const toggleTodo = (id: string) => {
    setEntries(prev => prev.map(e => e.id === id ? { ...e, status: e.status === 'completed' ? 'pending' : 'completed' } : e));
  };

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || isAiLoading) return;

    const userMsg: ChatMessage = { 
      role: 'user', 
      content: inputMessage, 
      timestamp: new Date().toISOString() 
    };
    setChatMessages(prev => [...prev, userMsg]);
    setInputMessage('');
    setIsAiLoading(true);

    // Focus back to input immediately to keep keyboard open
    chatInputRef.current?.focus();

    try {
      const result = await processChatMessage(inputMessage, chatMessages, entries);
      
      // If the AI extracted data (and it's not just a query), add it as an entry
      if (result.type && result.type !== 'query') {
        addEntry({
          type: result.type as EntryType,
          title: result.title,
          content: result.content,
          amount: result.amount,
          category: result.category,
          date: result.date || new Date().toISOString(),
          status: result.type === 'todo' ? 'pending' : undefined,
          isEmergency: result.type === 'emergency',
          dueType: result.dueType
        });
      }

      const assistantMsg: ChatMessage = {
        role: 'assistant',
        content: result.response,
        timestamp: new Date().toISOString()
      };
      setChatMessages(prev => [...prev, assistantMsg]);
    } catch (error) {
      setChatMessages(prev => [...prev, { 
        role: 'assistant', 
        content: "I'm sorry, I encountered an error. Please try again.", 
        timestamp: new Date().toISOString() 
      }]);
    } finally {
      setIsAiLoading(false);
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.error("Voice recognition not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = () => setIsRecording(true);
    recognition.onend = () => setIsRecording(false);
    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      setIsRecording(false);
    };

    recognition.onresult = (event: any) => {
      const transcript = Array.from(event.results)
        .map((result: any) => result[0])
        .map((result: any) => result.transcript)
        .join('');
      
      setInputMessage(transcript);
      
      // If it's a final result, we'll keep it there for the user to confirm or send
      if (event.results[0].isFinal) {
        // Optional: auto-send? User asked for "give command to entry things"
        // Let's not auto-send to avoid accidental entries, but let the user decide.
      }
    };

    recognition.start();
    recognitionRef.current = recognition;
  };

  // --- Computations ---
  const filteredEntries = useMemo(() => {
    return entries.filter(e => {
      const matchesSearch = e.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                           e.content.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === 'all' || e.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [entries, searchQuery, selectedCategory]);

  const stats = useMemo(() => {
    const currentMonth = new Date().getMonth();
    const monthly = entries.filter(e => parseISO(e.date).getMonth() === currentMonth);
    
    const earnings = monthly.filter(e => e.type === 'earning').reduce((acc, curr) => acc + (curr.amount || 0), 0);
    const expenses = monthly.filter(e => e.type === 'expense').reduce((acc, curr) => acc + (curr.amount || 0), 0);
    
    // Separate dues
    const receivableDue = entries
      .filter(e => e.type === 'due' && (e.dueType === 'receivable' || (e.amount || 0) > 0))
      .reduce((acc, curr) => acc + Math.abs(curr.amount || 0), 0);
      
    const payableDue = entries
      .filter(e => e.type === 'due' && (e.dueType === 'payable' || (e.amount || 0) < 0))
      .reduce((acc, curr) => acc + Math.abs(curr.amount || 0), 0);
      
    const pendingTodos = entries.filter(e => e.type === 'todo' && e.status === 'pending').length;
    const emergencyCount = entries.filter(e => e.type === 'emergency').length;

    return { 
      earnings, 
      expenses, 
      pendingTodos, 
      emergencyCount, 
      receivableDue, 
      payableDue, 
      balance: earnings - expenses 
    };
  }, [entries]);

  // --- Components ---

  const Navbar = () => (
    <div className="fixed bottom-0 left-0 right-0 glass border-t border-slate-800/50 z-50 flex justify-around items-center px-4 py-4 sm:max-w-md sm:mx-auto rounded-t-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.5)]">
      <button onClick={() => setActiveTab('dashboard')} className={cn("card-nav", activeTab === 'dashboard' ? 'card-nav-active' : 'card-nav-inactive')}>
        <LayoutDashboard size={22} />
      </button>
      <button onClick={() => setActiveTab('list')} className={cn("card-nav", activeTab === 'list' ? 'card-nav-active' : 'card-nav-inactive')}>
        <ListTodo size={22} />
      </button>
      <button onClick={() => setActiveTab('add')} className={cn("card-nav group", activeTab === 'add' ? 'card-nav-active' : 'card-nav-inactive')}>
        <div className="relative">
          <div className="absolute -inset-1 bg-indigo-500 rounded-full blur-[4px] opacity-0 group-hover:opacity-40 transition-opacity"></div>
          <PlusCircle size={28} className="relative z-10" />
        </div>
      </button>
      <button onClick={() => setActiveTab('chat')} className={cn("card-nav", activeTab === 'chat' ? 'card-nav-active' : 'card-nav-inactive')}>
        <MessageSquare size={22} />
      </button>
      <button onClick={() => setIsFilterOpen(true)} className="card-nav card-nav-inactive">
        <Search size={22} />
      </button>
    </div>
  );

  const DashboardView = () => (
    <div className="space-y-6 pb-24 relative">
      <header className="flex justify-between items-center px-2">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">OrganizeMe</h1>
          <p className="text-xs text-slate-500 font-medium">{format(new Date(), 'EEEE, MMMM do')}</p>
        </div>
        <button 
          onClick={() => setActiveTab('profile')}
          className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold shadow-lg shadow-indigo-500/20 relative"
        >
          {stats.emergencyCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-red-500 text-[10px] items-center justify-center text-white">{stats.emergencyCount}</span>
            </span>
          )}
          OM
        </button>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gradient-to-br from-indigo-600 to-indigo-700 p-5 rounded-[32px] text-white shadow-xl shadow-indigo-500/10 col-span-2 border border-white/10">
          <p className="text-[10px] opacity-70 uppercase font-black tracking-[0.2em]">Total Balance</p>
          <div className="flex items-center justify-between mt-2">
            <h2 className="text-3xl font-bold tracking-tight">{currencySymbol}{stats.balance.toFixed(2)}</h2>
            <div className="p-2 bg-white/10 rounded-xl backdrop-blur-md">
              <TrendingUp size={20} className="text-white" />
            </div>
          </div>
        </div>
        <div className="immersive-card p-5">
          <div className="flex items-center space-x-2 text-emerald-400 mb-2">
            <ArrowUpRight size={14} />
            <span className="text-[10px] font-black uppercase tracking-wider">Earnings</span>
          </div>
          <h3 className="text-xl font-bold text-slate-100">{currencySymbol}{stats.earnings.toFixed(2)}</h3>
        </div>
        <div className="immersive-card p-5">
          <div className="flex items-center space-x-2 text-rose-400 mb-2">
            <ArrowDownRight size={14} />
            <span className="text-[10px] font-black uppercase tracking-wider">Expenses</span>
          </div>
          <h3 className="text-xl font-bold text-slate-100">{currencySymbol}{stats.expenses.toFixed(2)}</h3>
        </div>
        <div className="immersive-card p-5">
          <div className="flex items-center space-x-2 text-emerald-400 mb-2">
            <ArrowUpRight size={14} />
            <span className="text-[10px] font-black uppercase tracking-wider">To Receive</span>
          </div>
          <h3 className="text-xl font-bold text-slate-100">{currencySymbol}{stats.receivableDue.toFixed(2)}</h3>
        </div>
        <div className="immersive-card p-5">
          <div className="flex items-center space-x-2 text-amber-400 mb-2">
            <ArrowDownRight size={14} />
            <span className="text-[10px] font-black uppercase tracking-wider">To Pay</span>
          </div>
          <h3 className="text-xl font-bold text-slate-100">{currencySymbol}{stats.payableDue.toFixed(2)}</h3>
        </div>
      </div>

      {/* Emergency Section */}
      {entries.some(e => e.type === 'emergency') && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-neutral-500 uppercase px-2 tracking-wide flex items-center gap-2">
            <AlertCircle size={14} className="text-red-500" /> Emergency Alerts
          </h3>
          <div className="space-y-2">
            {entries.filter(e => e.type === 'emergency').slice(0, 2).map(e => (
              <div key={e.id} className="bg-red-50 border-l-4 border-red-500 p-3 rounded-r-2xl flex justify-between items-center">
                <div>
                  <h4 className="font-bold text-red-900 text-sm">{e.title}</h4>
                  <p className="text-xs text-red-700 mt-1">{e.content}</p>
                </div>
                <button onClick={() => deleteEntry(e.id)} className="text-red-300 hover:text-red-500 p-1">
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Access */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-2">
          <h3 className="text-sm font-bold text-neutral-500 uppercase tracking-wide">Recent Activity</h3>
          <button onClick={() => setActiveTab('list')} className="text-indigo-600 text-xs font-bold uppercase tracking-wide">View All</button>
        </div>
        <div className="space-y-3">
          {entries.slice(0, 5).map(e => (
            <div key={e.id} className="immersive-card p-4 flex items-start gap-4 transition-transform active:scale-[0.98] group relative overflow-hidden">
              <div className={cn(
                "p-3 rounded-2xl relative z-10",
                e.type === 'todo' ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' :
                e.type === 'note' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                e.type === 'earning' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                e.type === 'expense' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' :
                e.type === 'due' ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20' :
                'bg-slate-800/50 text-slate-400 border border-slate-700/50'
              )}>
                {e.type === 'todo' && <ListTodo size={20} />}
                {e.type === 'note' && <Tag size={20} />}
                {e.type === 'earning' && <TrendingUp size={20} />}
                {e.type === 'expense' && <TrendingDown size={20} />}
                {e.type === 'emergency' && <AlertCircle size={20} />}
                {e.type === 'due' && <CircleDollarSign size={20} />}
              </div>
              <div className="flex-1 min-w-0 relative z-10">
                <div className="flex justify-between items-start pt-1">
                  <h4 className={cn("font-bold text-slate-100 truncate text-sm", (e.type === 'todo' && e.status === 'completed') && "line-through opacity-40")}>{e.title}</h4>
                  {e.amount && <span className={cn("text-sm font-mono font-bold", (e.type === 'earning' || (e.type === 'due' && (e.dueType === 'receivable' || (e.amount || 0) > 0))) ? 'text-emerald-400' : 'text-rose-400')}>
                    {(e.type === 'earning' || (e.type === 'due' && (e.dueType === 'receivable' || (e.amount || 0) > 0))) ? '+' : '-'}{currencySymbol}{Math.abs(e.amount).toFixed(2)}
                  </span>}
                </div>
                <p className="text-xs text-slate-500 truncate mt-1 leading-relaxed">{e.content}</p>
                <div className="flex items-center gap-3 mt-3">
                  <span className="text-[9px] bg-slate-800/80 border border-slate-700/50 px-2 py-0.5 rounded-full font-black uppercase tracking-widest text-slate-400">{e.category}</span>
                  <span className="text-[9px] text-slate-600 font-bold uppercase tracking-widest">{format(parseISO(e.date), 'MMM d')}</span>
                  {e.reminderAt && <Bell size={10} className={cn("text-indigo-400", e.hasNotified && "opacity-30")} />}
                </div>
              </div>
              <div className="flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-all absolute right-4 top-4">
                <button onClick={() => { setEditingEntry(e); setActiveTab('add'); }} className="p-2 bg-slate-800/80 rounded-xl text-slate-400 hover:text-indigo-400 border border-slate-700 shadow-sm transition-all active:scale-90">
                  <Edit2 size={16} />
                </button>
                {e.type === 'todo' && (
                  <button onClick={() => toggleTodo(e.id)} className="p-2 bg-slate-800/80 rounded-xl text-slate-400 hover:text-emerald-400 border border-slate-700 shadow-sm transition-all active:scale-90">
                    <CheckCircle2 size={16} />
                  </button>
                )}
                <button onClick={() => deleteEntry(e.id)} className="p-2 bg-slate-800/80 rounded-xl text-slate-400 hover:text-rose-500 border border-slate-700 shadow-sm transition-all active:scale-90">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
          {entries.length === 0 && (
            <div className="text-center py-12 px-4 space-y-4">
              <div className="w-20 h-20 bg-neutral-100 rounded-full flex items-center justify-center mx-auto">
                <Clock className="text-neutral-400" size={32} />
              </div>
              <p className="text-neutral-500 text-sm">No recent activity. Start by adding notes or using the chatbot!</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const ChatView = () => (
    <div className="flex flex-col h-[calc(100vh-120px)]">
      <header className="flex items-center gap-4 py-4 border-b border-slate-800/50 sticky top-0 bg-[#050608]/80 backdrop-blur-md z-10 px-2">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 relative">
          <div className="absolute -inset-0.5 bg-indigo-500 rounded-2xl blur-sm opacity-20"></div>
          <MessageSquare size={22} className="relative z-10" />
        </div>
        <div>
          <h2 className="font-bold text-white tracking-tight">Gemini Assistant</h2>
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></span>
            <span className="text-[9px] text-slate-500 font-black uppercase tracking-[0.1em]">Engine Active</span>
          </div>
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto py-8 space-y-8 px-2 scrollbar-none">
        {chatMessages.map((msg, i) => (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            key={i} 
            className={cn("flex", msg.role === 'user' ? 'justify-end' : 'justify-start')}
          >
            <div className={cn(
              "max-w-[85%] px-5 py-3.5 rounded-[24px] shadow-gl backdrop-blur-sm transition-all",
              msg.role === 'user' 
                ? 'bg-indigo-600 text-white rounded-br-none shadow-lg shadow-indigo-500/10 border border-white/10' 
                : 'bg-slate-900/60 text-slate-200 rounded-bl-none border border-slate-700/50'
            )}>
              <p className="text-sm leading-relaxed antialiased">{msg.content}</p>
              <p className={cn("text-[9px] mt-2 opacity-40 font-black tracking-wider uppercase", msg.role === 'user' ? 'text-right' : 'text-left')}>
                {format(parseISO(msg.timestamp), 'h:mm a')}
              </p>
            </div>
          </motion.div>
        ))}
        {isAiLoading && (
          <div className="flex justify-start">
            <div className="bg-slate-900/60 px-5 py-4 rounded-[24px] rounded-bl-none border border-slate-700/50 flex items-center gap-3">
              <div className="relative">
                <Loader2 size={16} className="animate-spin text-indigo-400" />
              </div>
              <span className="text-xs text-slate-400 font-bold uppercase tracking-widest italic animate-pulse">Analyzing...</span>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 bg-transparent mt-auto">
        <div className="relative group">
          <div className="absolute -inset-0.5 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-[28px] blur opacity-10 group-focus-within:opacity-30 transition-all"></div>
          <form 
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="relative flex items-center gap-2 bg-slate-900 border border-slate-800 p-2 rounded-[28px]"
          >
            <input 
              ref={chatInputRef}
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder="Ask me to track something..." 
              className="flex-1 bg-transparent px-4 py-2 outline-none text-sm placeholder:text-slate-600 text-slate-100"
            />
            <button 
              type="button"
              onClick={toggleRecording}
              className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-90",
                isRecording 
                  ? "bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/20" 
                  : "bg-slate-800 text-slate-400 hover:text-indigo-400"
              )}
            >
              {isRecording ? <MicOff size={18} /> : <Mic size={18} />}
            </button>
            <button 
              type="submit"
              disabled={!inputMessage.trim() || isAiLoading}
              onPointerDown={(e) => e.preventDefault()} // Prevent button click from stealing focus
              className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center text-white disabled:opacity-50 transition-all active:scale-90 shadow-lg shadow-indigo-500/20"
            >
              <Send size={18} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  const ListView = () => (
    <div className="space-y-6 pb-24">
      <header className="flex justify-between items-center px-2">
        <h2 className="text-2xl font-bold text-white tracking-tight uppercase tracking-wider">Historical Logs</h2>
        <div className="flex gap-2">
          <input 
            type="date" 
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="text-[10px] bg-slate-900/80 border border-slate-800 rounded-xl px-3 py-2 font-black uppercase tracking-widest text-slate-400 focus:border-indigo-500/50 outline-none"
          />
        </div>
      </header>

      <div className="flex gap-2 overflow-x-auto pb-4 -mx-2 px-2 scrollbar-none">
        <button 
          onClick={() => setSelectedCategory('all')}
          className={cn(
            "flex-shrink-0 px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all",
            selectedCategory === 'all' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20 border border-white/10' : 'bg-slate-900 border border-slate-800 text-slate-500'
          )}
        >
          Universal
        </button>
        {categories.map(cat => (
          <button 
            key={cat.id}
            onClick={() => setSelectedCategory(cat.name)}
            className={cn(
              "flex-shrink-0 px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap",
              selectedCategory === cat.name ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20 border border-white/10' : 'bg-slate-900 border border-slate-800 text-slate-500'
            )}
          >
            {cat.name}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filteredEntries.length > 0 ? (
          filteredEntries.map(e => (
            <div key={e.id} className="immersive-card p-5 space-y-4 group">
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-4">
                  <div className={cn(
                    "w-10 h-10 rounded-xl flex items-center justify-center border",
                    e.type === 'todo' ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' :
                    e.type === 'note' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                    e.type === 'earning' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                    e.type === 'expense' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                    e.type === 'due' ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' :
                    'bg-slate-800/50 text-slate-400 border-slate-700/50'
                  )}>
                    {e.type === 'todo' && <ListTodo size={18} />}
                    {e.type === 'note' && <Tag size={18} />}
                    {e.type === 'earning' && <TrendingUp size={18} />}
                    {e.type === 'expense' && <TrendingDown size={18} />}
                    {e.type === 'emergency' && <AlertCircle size={18} />}
                    {e.type === 'due' && <CircleDollarSign size={18} />}
                  </div>
                  <div>
                    <h4 className={cn("font-bold text-slate-100 text-sm tracking-tight", (e.type === 'todo' && e.status === 'completed') && "line-through opacity-40")}>{e.title}</h4>
                    <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest mt-0.5">{e.category}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                  <button onClick={() => { setEditingEntry(e); setActiveTab('add'); }} className="p-2 text-slate-500 hover:text-indigo-400 transition-colors">
                    <Edit2 size={16} />
                  </button>
                  <button onClick={() => deleteEntry(e.id)} className="p-2 text-slate-500 hover:text-rose-500 transition-colors">
                    <Trash2 size={16} />
                  </button>
                  {e.type === 'todo' && (
                    <button onClick={() => toggleTodo(e.id)} className={cn("p-2 transition-colors", e.status === 'completed' ? 'text-indigo-400' : 'text-slate-500')}>
                      <CheckCircle2 size={18} />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed font-medium">{e.content}</p>
              <div className="flex items-center justify-between pt-4 border-t border-slate-800/30">
                <div className="flex items-center gap-4">
                  <span className="text-[10px] text-slate-500 font-black uppercase tracking-[0.1em] flex items-center gap-2">
                    <Calendar size={12} className="text-indigo-500/50" /> {format(parseISO(e.date), 'MMMM d, yyyy')}
                  </span>
                  {e.reminderAt && <Bell size={12} className={cn("text-indigo-400", e.hasNotified && "opacity-30")} />}
                </div>
                {e.amount && (
                  <span className={cn("text-sm font-mono font-black", (e.type === 'earning' || (e.type === 'due' && e.amount > 0)) ? 'text-emerald-400' : 'text-rose-400')}>
                    {(e.type === 'earning' || (e.type === 'due' && e.amount > 0)) ? '+' : '-'}{currencySymbol}{Math.abs(e.amount).toFixed(2)}
                  </span>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="text-center py-24 px-8 immersive-card">
            <div className="w-20 h-20 bg-slate-900 border border-slate-800 rounded-[32px] flex items-center justify-center mx-auto mb-6 opacity-50 relative">
              <div className="absolute inset-0 bg-indigo-500/5 rounded-[32px] blur-xl"></div>
              <Search size={32} className="text-slate-600 relative z-10" />
            </div>
            <h3 className="text-slate-300 font-bold uppercase tracking-widest text-xs">Void State Detected</h3>
            <p className="text-slate-600 text-[10px] uppercase font-black tracking-widest mt-2 px-6 leading-relaxed">No matching logs found in this chronological sector.</p>
          </div>
        )}
      </div>
    </div>
  );

  const ProfileView = () => {
    const [contactName, setContactName] = useState('');
    const [contactPhone, setContactPhone] = useState('');
    const [contactType, setContactType] = useState<'customer' | 'supplier'>('customer');

    const addContact = () => {
      if (!contactName.trim()) return;
      const newContact = {
        id: Math.random().toString(36).substring(2, 9),
        name: contactName,
        phoneNumber: contactPhone,
        type: contactType,
        totalDue: 0
      };
      setSettings(prev => ({
        ...prev,
        contacts: [...(prev.contacts || []), newContact]
      }));
      setContactName('');
      setContactPhone('');
    };

    const deleteContact = (id: string) => {
      setSettings(prev => ({
        ...prev,
        contacts: prev.contacts.filter(c => c.id !== id)
      }));
    };

    const totalEntries = entries.length;
    const totalReceivable = entries.filter(e => e.type === 'due' && (e.dueType === 'receivable' || (e.amount || 0) > 0)).length;
    const totalPayable = entries.filter(e => e.type === 'due' && (e.dueType === 'payable' || (e.amount || 0) < 0)).length;

    return (
      <div className="space-y-6 pb-24">
        <header className="px-2 flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">Profile & Core</h2>
            <p className="text-[10px] text-slate-500 font-black uppercase tracking-[0.2em] mt-1">Manage infrastructure</p>
          </div>
          <button onClick={() => setActiveTab('dashboard')} className="p-3 bg-slate-900 rounded-2xl text-slate-400">
            <X size={18} />
          </button>
        </header>

        {/* Stats Summary */}
        <div className="grid grid-cols-2 gap-4">
          <div className="immersive-card p-5 border-l-4 border-indigo-500">
            <p className="text-[10px] text-slate-500 font-black uppercase tracking-wider mb-1">Total Entries</p>
            <h3 className="text-2xl font-bold text-slate-100">{totalEntries}</h3>
          </div>
          <div className="immersive-card p-5 border-l-4 border-emerald-500">
            <p className="text-[10px] text-slate-500 font-black uppercase tracking-wider mb-1">Receivables</p>
            <h3 className="text-2xl font-bold text-emerald-400">{totalReceivable}</h3>
          </div>
          <div className="immersive-card p-5 border-l-4 border-amber-500 col-span-2">
            <p className="text-[10px] text-slate-500 font-black uppercase tracking-wider mb-1">Payables</p>
            <h3 className="text-2xl font-bold text-amber-400">{totalPayable}</h3>
          </div>
        </div>

        {/* Contact Management */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-neutral-500 uppercase px-2 tracking-wide flex items-center gap-2">
            <CircleDollarSign size={14} className="text-indigo-400" /> Stakeholders (Customers/Suppliers)
          </h3>
          
          <div className="immersive-card p-6 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button 
                onClick={() => setContactType('customer')}
                className={cn("py-2 rounded-xl text-[10px] font-black uppercase border transition-all", contactType === 'customer' ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-slate-900 border-slate-800 text-slate-500')}
              >Customer</button>
              <button 
                onClick={() => setContactType('supplier')}
                className={cn("py-2 rounded-xl text-[10px] font-black uppercase border transition-all", contactType === 'supplier' ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-slate-900 border-slate-800 text-slate-500')}
              >Supplier</button>
            </div>
            <input 
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Name"
              className="w-full bg-slate-900/50 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white"
            />
            <input 
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="w-full bg-slate-900/50 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white"
            />
            <button 
              onClick={addContact}
              className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold text-xs uppercase tracking-widest shadow-lg shadow-indigo-500/20"
            >Add {contactType === 'customer' ? 'Customer' : 'Supplier'}</button>
          </div>

          <div className="space-y-2">
            {settings.contacts?.map(contact => (
              <div key={contact.id} className="immersive-card p-4 flex justify-between items-center group">
                <div className="flex items-center gap-3">
                  <div className={cn("w-2 h-2 rounded-full", contact.type === 'customer' ? 'bg-emerald-500' : 'bg-amber-500')} />
                  <div>
                    <h4 className="text-sm font-bold text-slate-200">{contact.name}</h4>
                    <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest">
                      {contact.type} • {contact.phoneNumber || 'No Phone'}
                    </p>
                  </div>
                </div>
                <button onClick={() => deleteContact(contact.id)} className="p-2 opacity-0 group-hover:opacity-100 text-slate-600 hover:text-rose-500">
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Global Financial Summary */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-neutral-500 uppercase px-2 tracking-wide">Economic Ledger</h3>
          <div className="immersive-card p-6 space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Gross Earnings</span>
              <span className="text-sm font-mono font-black text-emerald-400">{currencySymbol}{entries.filter(e => e.type === 'earning').reduce((a, b) => a + (b.amount || 0), 0).toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Total Burn (Expenses)</span>
              <span className="text-sm font-mono font-black text-rose-400">{currencySymbol}{entries.filter(e => e.type === 'expense').reduce((a, b) => a + (b.amount || 0), 0).toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center pt-4 border-t border-slate-800">
              <span className="text-xs font-black uppercase text-indigo-400 tracking-widest">Net Surplus</span>
              <span className="text-lg font-mono font-black text-white">{currencySymbol}{stats.balance.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const AddEntryView = () => {
    const [type, setType] = useState<EntryType>(editingEntry?.type || 'note');
    const [dueType, setDueType] = useState<'payable' | 'receivable'>(editingEntry?.dueType || 'receivable');
    const [title, setTitle] = useState(editingEntry?.title || '');
    const [content, setContent] = useState(editingEntry?.content || '');
    const [amount, setAmount] = useState(editingEntry?.amount?.toString() || '');
    const [category, setCategory] = useState(editingEntry?.category || categories[0].name);
    const [date, setDate] = useState(editingEntry?.date ? format(parseISO(editingEntry.date), 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd'));
    const [reminderAt, setReminderAt] = useState(editingEntry?.reminderAt ? format(parseISO(editingEntry.reminderAt), "yyyy-MM-dd'T'HH:mm") : '');

    const contactOptions = useMemo(() => {
      return settings.contacts || [];
    }, [settings.contacts]);

    const handleSelectContact = (name: string, cType?: string) => {
      setTitle(`Due: ${name}`);
      setContent(`Payment outstanding for ${name}`);
      if (cType) {
        setDueType(cType === 'customer' ? 'receivable' : 'payable');
      }
    };

    const handleSubmit = (e: FormEvent) => {
      e.preventDefault();
      if (!title.trim()) return;

      const entryData = {
        type, 
        title, 
        content, 
        amount: amount ? parseFloat(amount) : undefined, 
        category, 
        date: new Date(date).toISOString(),
        status: type === 'todo' ? (editingEntry?.status || 'pending') : undefined,
        isEmergency: type === 'emergency',
        dueType: type === 'due' ? dueType : undefined,
        reminderAt: reminderAt ? new Date(reminderAt).toISOString() : undefined,
        hasNotified: editingEntry ? editingEntry.hasNotified : false
      };

      if (editingEntry) {
        updateEntry({ ...editingEntry, ...entryData });
      } else {
        addEntry(entryData);
        setActiveTab('dashboard');
      }
    };

    return (
      <div className="space-y-6 pb-24">
        <header className="px-2 flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">{editingEntry ? 'Refine Record' : 'Manual Entry'}</h2>
            <p className="text-[10px] text-slate-500 font-black uppercase tracking-[0.2em] mt-1">{editingEntry ? 'Updating metadata' : 'Capture insights manually'}</p>
          </div>
          {editingEntry && (
            <button onClick={() => { setEditingEntry(null); setType('note'); setTitle(''); setContent(''); setAmount(''); }} className="p-3 bg-slate-900 rounded-2xl text-slate-400">
              <X size={18} />
            </button>
          )}
        </header>

        <form onSubmit={handleSubmit} className="immersive-card p-6 space-y-6">
          <div className="space-y-3">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-1">Entry Class</label>
            <div className="grid grid-cols-3 gap-2">
              {(['note', 'todo', 'earning', 'expense', 'emergency', 'due'] as EntryType[]).map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={cn(
                    "py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest border transition-all",
                    type === t ? 'bg-indigo-500 text-white border-indigo-400 shadow-lg shadow-indigo-500/20' : 'bg-slate-800/30 text-slate-500 border-slate-800'
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-1">Concept Title</label>
            <input 
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What identifies this record?" 
              className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl px-5 py-4 outline-none focus:border-indigo-500/50 text-sm placeholder:text-slate-700 transition-all font-medium text-white"
            />
            {type === 'due' && contactOptions.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {contactOptions.map(c => (
                  <button 
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectContact(c.name, c.type)}
                    className="text-[9px] font-black uppercase tracking-widest bg-slate-800 border border-slate-700 text-slate-400 px-3 py-1.5 rounded-full hover:bg-indigo-500/20 hover:text-indigo-400 transition-all"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-1">Elaboration</label>
            <textarea 
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Deep dive into details..." 
              className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl px-5 py-4 outline-none focus:border-indigo-500/50 text-sm min-h-[120px] placeholder:text-slate-700 transition-all resize-none text-white"
            />
          </div>

          {(type === 'earning' || type === 'expense' || type === 'due') && (
            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-1">Quantum Value ({currencySymbol})</label>
              <input 
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00" 
                className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl px-5 py-4 outline-none focus:border-indigo-500/50 text-sm font-mono font-bold text-indigo-400"
              />
              {type === 'due' && (
                <div className="space-y-3 mt-4">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-1">Due Type</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button 
                      type="button"
                      onClick={() => setDueType('receivable')}
                      className={cn("py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest border transition-all", dueType === 'receivable' ? 'bg-emerald-600 text-white border-emerald-500 shadow-lg shadow-emerald-500/10' : 'bg-slate-800/30 text-slate-500 border-slate-800')}
                    >Recievable</button>
                    <button 
                      type="button"
                      onClick={() => setDueType('payable')}
                      className={cn("py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest border transition-all", dueType === 'payable' ? 'bg-amber-600 text-white border-amber-500 shadow-lg shadow-amber-500/10' : 'bg-slate-800/30 text-slate-500 border-slate-800')}
                    >Payable</button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-1">Metadata Group</label>
              <div className="relative">
                <select 
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl px-5 py-4 outline-none focus:border-indigo-500/50 text-sm appearance-none cursor-pointer text-white"
                >
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.name} className="bg-slate-900">{cat.name}</option>
                  ))}
                </select>
                <ChevronRight className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-600 rotate-90" size={14} />
              </div>
            </div>
            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-1">Chronology</label>
              <input 
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl px-5 py-4 outline-none focus:border-indigo-500/50 text-sm text-slate-300"
              />
            </div>
          </div>

          <div className="space-y-3">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-1 flex items-center gap-2">
              <Bell size={12} className="text-indigo-400" /> Neural Wakeup (Reminder)
            </label>
            <input 
              type="datetime-local"
              value={reminderAt}
              onChange={(e) => setReminderAt(e.target.value)}
              className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl px-5 py-4 outline-none focus:border-indigo-500/50 text-sm text-slate-300"
            />
          </div>

          <button 
            type="submit"
            className="w-full bg-gradient-to-r from-indigo-600 to-indigo-500 text-white font-black uppercase tracking-[0.2em] py-5 rounded-2xl shadow-xl shadow-indigo-500/20 active:scale-[0.98] transition-all flex items-center justify-center gap-3 mt-6 border border-white/10"
          >
            <Plus size={18} /> {editingEntry ? 'Update Transaction' : 'Commit Log'}
          </button>
        </form>
      </div>
    );
  };

  const FilterOverlay = () => {
    const [newCatName, setNewCatName] = useState('');

    const addCategory = () => {
      if (!newCatName.trim()) return;
      const newCat: Category = {
        id: Math.random().toString(36).substring(2, 9),
        name: newCatName,
        color: '#6366f1'
      };
      setCategories(prev => [...prev, newCat]);
      setNewCatName('');
    };

    return (
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-xl z-[60] flex items-end justify-center"
        onClick={() => setIsFilterOpen(false)}
      >
        <motion.div 
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          className="bg-[#050608] w-full sm:max-w-md rounded-t-[48px] p-8 space-y-8 h-[85vh] overflow-y-auto border-t border-white/10 shadow-2xl relative"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex justify-between items-center -mx-8 -mt-8 p-8 px-8 border-b border-white/5 sticky top-0 bg-[#050608] z-20">
            <div>
              <h3 className="text-2xl font-bold text-white tracking-tight">Parameters</h3>
              <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mt-1">Configure Environment</p>
            </div>
            <button onClick={() => setIsFilterOpen(false)} className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 shadow-sm flex items-center justify-center text-slate-400 hover:text-rose-500 transition-all active:scale-90">
              <X size={22} />
            </button>
          </div>

          {/* Search */}
          <div className="space-y-4 pt-4">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em] px-1 flex items-center gap-2">
              <Search size={12} className="text-indigo-400" /> Neural Search
            </label>
            <div className="relative group">
              <div className="absolute -inset-0.5 bg-indigo-500 rounded-3xl blur opacity-10 group-focus-within:opacity-30 transition-all"></div>
              <input 
                placeholder="Query database records..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-900/80 border border-slate-800 rounded-3xl py-5 pl-14 pr-6 outline-none focus:border-indigo-500/50 text-sm font-medium transition-all text-slate-100"
              />
              <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-600" size={20} />
            </div>
          </div>

          {/* Currency Selection */}
          <div className="space-y-4">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em] px-1 flex items-center gap-2">
              <CircleDollarSign size={12} className="text-indigo-400" /> Currency Quantization
            </label>
            <div className="grid grid-cols-3 gap-2">
              {CURRENCIES.map(curr => (
                <button
                  key={curr.code}
                  onClick={() => setSettings(prev => ({ ...prev, currency: curr.code }))}
                  className={cn(
                    "py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest border transition-all flex flex-col items-center gap-1",
                    settings.currency === curr.code ? 'bg-indigo-500 text-white border-indigo-400 shadow-lg shadow-indigo-500/20' : 'bg-slate-900 border border-slate-800 text-slate-500'
                  )}
                >
                  <span className="text-sm">{curr.symbol}</span>
                  <span>{curr.code}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Categories */}
          <div className="space-y-4">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em] px-1 flex items-center gap-2">
              <Tag size={12} className="text-indigo-400" /> Entropy Categories
            </label>
            <div className="flex flex-wrap gap-2.5">
              {categories.map(cat => (
                <div key={cat.id} className="group flex items-center gap-3 bg-slate-900 border border-slate-800 pl-4 pr-3 py-2.5 rounded-2xl transition-all hover:bg-slate-800/50 hover:border-slate-700">
                  <span className="w-2 h-2 rounded-full shadow-[0_0_8px_rgba(255,255,255,0.1)]" style={{ backgroundColor: cat.color }}></span>
                  <span className="text-xs font-bold text-slate-300">{cat.name}</span>
                  <button 
                    onClick={() => setCategories(prev => prev.filter(c => c.id !== cat.id))}
                    className="p-1 opacity-0 group-hover:opacity-100 transition-all text-slate-600 hover:text-rose-500"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2 bg-slate-900/40 p-2 rounded-[24px] border border-slate-800 transition-all group focus-within:border-indigo-500/30">
              <input 
                placeholder="Define new category..." 
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="flex-1 bg-transparent px-4 text-xs font-bold uppercase tracking-widest outline-none text-slate-400"
              />
              <button 
                onClick={addCategory}
                className="bg-indigo-600 text-white px-6 h-11 rounded-[18px] text-[10px] font-black uppercase tracking-widest flex items-center justify-center shadow-lg shadow-indigo-500/20 active:scale-95 transition-all"
              >
                Inject
              </button>
            </div>
          </div>

          {/* Danger Zone */}
          <div className="space-y-4 pt-4">
            <label className="text-[10px] font-black uppercase text-rose-500/70 tracking-[0.2em] px-1 flex items-center gap-2">
              <Trash2 size={12} /> System Overwrite
            </label>
            <button 
              onClick={() => {
                if (window.confirm('IRREVERSIBLE: Execute global record purge?')) {
                  setEntries([]);
                  setIsFilterOpen(false);
                }
              }}
              className="w-full bg-rose-500/5 text-rose-500 font-black uppercase tracking-[0.2em] py-5 rounded-2xl border border-rose-500/20 hover:bg-rose-500/10 transition-all flex items-center justify-center gap-3 text-xs"
            >
              <AlertCircle size={16} /> Purge Records
            </button>
          </div>
          
          <div className="text-center pb-12">
            <p className="text-[9px] text-slate-700 font-black uppercase tracking-[0.3em]">Hardware ID: {Math.random().toString(16).slice(2, 10).toUpperCase()}</p>
          </div>
        </motion.div>
      </motion.div>
    );
  };

  return (
    <div className="min-h-screen bg-[#050608] text-slate-100 flex justify-center overflow-x-hidden selection:bg-indigo-500/30">
      {/* Background Atmosphere */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[300px] h-[300px] bg-blue-600/10 rounded-full blur-[100px]"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[300px] h-[300px] bg-purple-600/10 rounded-full blur-[100px]"></div>
      </div>

      <div className="w-full max-w-md bg-[#050608]/50 backdrop-blur-sm px-4 pt-8 min-h-screen relative z-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2 }}
            className="h-full"
          >
            {activeTab === 'dashboard' && <DashboardView />}
            {activeTab === 'chat' && <ChatView />}
            {activeTab === 'list' && <ListView />}
            {activeTab === 'add' && <AddEntryView />}
            {activeTab === 'profile' && <ProfileView />}
          </motion.div>
        </AnimatePresence>

        <Navbar />

        <AnimatePresence>
          {isFilterOpen && <FilterOverlay />}
        </AnimatePresence>
      </div>
    </div>
  );
}
