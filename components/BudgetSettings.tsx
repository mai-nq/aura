
import React, { useState, useMemo } from 'react';
import { CATEGORIES, CATEGORY_COLORS } from '../constants';
import { Budget, Category, Expense } from '../types';
import { 
  Plus, 
  Target, 
  X, 
  Utensils, 
  ShoppingBag, 
  Car, 
  Home, 
  ReceiptText, 
  HeartPulse, 
  Ticket, 
  BookOpen, 
  TrendingUp, 
  MoreHorizontal,
  Baby,
  Users,
  PiggyBank,
  AlertCircle,
  Check,
  CalendarDays,
  ArrowRight,
  Wallet,
  ArrowUpRight,
  Trash2
} from 'lucide-react';

const getCategoryIcon = (category: string) => {
  switch (category) {
    case 'Food': return <Utensils className="w-5 h-5" />;
    case 'Shopping': return <ShoppingBag className="w-5 h-5" />;
    case 'Transport': return <Car className="w-5 h-5" />;
    case 'Housing': return <Home className="w-5 h-5" />;
    case 'Bills': return <ReceiptText className="w-5 h-5" />;
    case 'Health': return <HeartPulse className="w-5 h-5" />;
    case 'Entertainment': return <Ticket className="w-5 h-5" />;
    case 'Education': return <BookOpen className="w-5 h-5" />;
    case 'Savings': return <PiggyBank className="w-5 h-5" />;
    case 'Investment': return <TrendingUp className="w-5 h-5" />;
    case 'Children': return <Baby className="w-5 h-5" />;
    case 'Family': return <Users className="w-5 h-5" />;
    default: return <MoreHorizontal className="w-5 h-5" />;
  }
};

interface BudgetSettingsProps {
  budgets: Budget[];
  expenses: Expense[];
  onSetBudget: (amount: number, category: string) => void;
  onDeleteBudget: (category: string) => void;
}

const BudgetSettings: React.FC<BudgetSettingsProps> = ({ budgets, expenses, onSetBudget, onDeleteBudget }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category>(CATEGORIES[0]);
  const [amount, setAmount] = useState('');

  // Calculate month context
  const monthContext = useMemo(() => {
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const dayOfMonth = now.getDate();
    return {
      daysLeft: daysInMonth - dayOfMonth,
      totalDays: daysInMonth,
      currentDay: dayOfMonth,
      monthName: now.toLocaleString('default', { month: 'long' }),
      progressPercent: Math.round((dayOfMonth / daysInMonth) * 100)
    };
  }, []);

  // Calculate current month's spending per category
  const spendingData = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    const totals: Record<string, number> = {};
    expenses.forEach(e => {
      const d = new Date(e.date);
      if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
        totals[e.category] = (totals[e.category] || 0) + e.amount;
      }
    });
    return totals;
  }, [expenses]);

  const totalBudgeted = useMemo(() => budgets.reduce((acc, b) => acc + b.limit, 0), [budgets]);
  const totalSpent = useMemo(() => {
    const categoriesInBudget = budgets.map(b => b.category);
    // Explicitly cast entry value to fix: Operator '+' cannot be applied to types 'number' and 'unknown'
    return Object.entries(spendingData)
      .filter(([cat]) => categoriesInBudget.includes(cat))
      .reduce((acc, [_, val]) => acc + (val as number), 0);
  }, [spendingData, budgets]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseInt(amount);
    if (!isNaN(val) && val > 0) {
      onSetBudget(val, selectedCategory);
      setAmount('');
      setIsModalOpen(false);
    }
  };

  const handleDelete = () => {
    if (window.confirm(`Xoá hạn mức chi tiêu cho danh mục ${selectedCategory}?`)) {
      onDeleteBudget(selectedCategory);
      setIsModalOpen(false);
    }
  };

  const isExistingBudget = budgets.some(b => b.category === selectedCategory);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-24">
      {/* Dynamic Header */}
      <div className="flex flex-col gap-6 px-1">
        <div className="flex justify-between items-end">
          <div>
            <h3 className="text-3xl font-[1000] text-slate-900 tracking-tighter">Budget Limits</h3>
            <p className="text-xs text-slate-400 font-bold uppercase tracking-[0.2em] mt-1">Status for {monthContext.monthName}</p>
          </div>
          <button 
            onClick={() => {
              setSelectedCategory(CATEGORIES[0]);
              setAmount('');
              setIsModalOpen(true);
            }}
            className="bg-indigo-600 text-white w-14 h-14 rounded-3xl font-bold shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center justify-center group active:scale-90"
          >
            <Plus className="w-7 h-7 group-hover:rotate-90 transition-transform" />
          </button>
        </div>

        {/* Global Summary Card */}
        {budgets.length > 0 && (
          <div className="relative overflow-hidden bg-slate-900 rounded-[2.5rem] p-8 text-white shadow-2xl shadow-slate-200">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <Wallet className="w-24 h-24 rotate-12" />
            </div>
            
            <div className="relative z-10 space-y-6">
              <div className="flex justify-between items-center">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mb-1">Total Budget Capacity</p>
                  <p className="text-3xl font-[1000] tracking-tighter">
                    {totalBudgeted.toLocaleString()} <span className="text-sm font-bold opacity-40">đ</span>
                  </p>
                </div>
                <div className="text-right">
                  <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${totalSpent > totalBudgeted ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                    <ArrowUpRight className="w-3 h-3" />
                    {Math.round((totalSpent / (totalBudgeted || 1)) * 100)}% Used
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-indigo-500 rounded-full transition-all duration-1000 ease-out"
                    style={{ width: `${Math.min((totalSpent / (totalBudgeted || 1)) * 100, 100)}%` }}
                  />
                </div>
                <div className="flex justify-between items-center px-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{totalSpent.toLocaleString()} đ spent</span>
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                    {(totalBudgeted - totalSpent).toLocaleString()} đ left
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5">
        {budgets.map(b => {
          const spent = spendingData[b.category] || 0;
          const remaining = b.limit - spent;
          const percent = Math.min(Math.round((spent / b.limit) * 100), 100);
          const isOver = spent > b.limit;
          const dailyAllowance = remaining > 0 ? Math.floor(remaining / Math.max(monthContext.daysLeft, 1)) : 0;
          
          return (
            <div 
              key={b.category} 
              onClick={() => {
                setSelectedCategory(b.category as Category);
                setAmount(b.limit.toString());
                setIsModalOpen(true);
              }}
              className="bg-white p-6 rounded-[2.5rem] shadow-sm border border-slate-50 flex flex-col gap-6 group hover:shadow-md hover:border-indigo-100 transition-all cursor-pointer relative overflow-hidden"
            >
              <div className="flex items-center justify-between relative z-10">
                <div className="flex items-center gap-4">
                  <div 
                    className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-black/5 transition-transform group-hover:scale-105"
                    style={{ backgroundColor: CATEGORY_COLORS[b.category] }}
                  >
                    {getCategoryIcon(b.category)}
                  </div>
                  <div>
                    <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-0.5">{b.category}</p>
                    <p className="text-xl font-[1000] text-slate-800 tracking-tighter">
                      {b.limit.toLocaleString()} <span className="text-xs text-slate-300 font-bold ml-0.5">đ</span>
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className={`text-sm font-black ${isOver ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {isOver ? `-${Math.abs(remaining).toLocaleString()}` : remaining.toLocaleString()} <span className="text-[10px]">đ</span>
                  </p>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{isOver ? 'Exceeded' : 'Remaining'}</p>
                </div>
              </div>

              {/* Advanced Progress Bar */}
              <div className="space-y-4">
                <div className="h-4 w-full bg-slate-50 rounded-full overflow-hidden border border-slate-100 relative shadow-inner">
                  <div 
                    className={`h-full rounded-full transition-all duration-1000 ease-out ${isOver ? 'opacity-90' : ''}`}
                    style={{ 
                      width: `${percent}%`, 
                      backgroundColor: CATEGORY_COLORS[b.category],
                      boxShadow: isOver ? `0 0 15px ${CATEGORY_COLORS[b.category]}66` : 'none'
                    }}
                  />
                  {/* Pace Marker: Where you should be in the month */}
                  <div 
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-900/10 z-10"
                    style={{ left: `${monthContext.progressPercent}%` }}
                    title="Current day in month"
                  />
                </div>

                <div className="flex justify-between items-center px-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black text-slate-800 uppercase tracking-widest">
                      {percent}% Consumed
                    </span>
                    {percent > monthContext.progressPercent && !isOver && (
                      <span className="text-[9px] font-black text-amber-500 uppercase bg-amber-50 px-2 py-0.5 rounded-full">Spending Fast</span>
                    )}
                  </div>
                  
                  {!isOver && remaining > 0 ? (
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <CalendarDays className="w-3 h-3" />
                      <span className="text-[10px] font-bold uppercase tracking-widest">
                        {dailyAllowance.toLocaleString()} đ <span className="opacity-50">/ day left</span>
                      </span>
                    </div>
                  ) : isOver && (
                    <div className="flex items-center gap-1 text-rose-500">
                       <AlertCircle className="w-3 h-3" />
                       <span className="text-[10px] font-black uppercase tracking-widest">Stop Spending</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {budgets.length === 0 && (
          <div className="col-span-full bg-white p-16 rounded-[3rem] border-2 border-dashed border-slate-100 text-center animate-in zoom-in-95">
            <div className="w-24 h-24 bg-indigo-50 rounded-[2rem] flex items-center justify-center mx-auto mb-8 transform -rotate-6 shadow-sm">
              <Target className="w-12 h-12 text-indigo-200" />
            </div>
            <h4 className="text-slate-900 font-[1000] text-2xl mb-3 tracking-tighter">Financial Discipline</h4>
            <p className="text-slate-400 text-sm max-w-[260px] mx-auto leading-relaxed font-medium">Set monthly boundaries to watch your savings grow automatically.</p>
            <button 
              onClick={() => setIsModalOpen(true)}
              className="mt-10 bg-slate-900 text-white px-12 py-5 rounded-[2rem] font-black shadow-2xl shadow-slate-200 hover:bg-black transition-all active:scale-95 flex items-center gap-3 mx-auto"
            >
              Configure Budget
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white rounded-t-[3.5rem] sm:rounded-[3rem] w-full max-w-md overflow-hidden shadow-2xl animate-in slide-in-from-bottom-10 sm:zoom-in-95 duration-500">
            <div className="p-10 border-b border-slate-50 flex justify-between items-center bg-indigo-50/20">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-indigo-600 shadow-sm">
                  <Target className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-[1000] text-slate-800 tracking-tight">Set Limit</h3>
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-[0.2em] mt-0.5">Define your boundaries</p>
                </div>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="w-12 h-12 bg-white hover:bg-slate-100 rounded-full flex items-center justify-center transition-colors shadow-sm"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-10 space-y-10">
              <div className="space-y-4">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-[0.3em] block ml-1">Select Category</label>
                <div className="grid grid-cols-2 gap-3 max-h-48 overflow-y-auto pr-2 scrollbar-hide">
                  {CATEGORIES.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSelectedCategory(c)}
                      className={`flex items-center gap-3 p-4 rounded-2xl border-2 transition-all text-sm font-bold ${
                        selectedCategory === c 
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 shadow-sm scale-[0.98]' 
                          : 'border-slate-50 hover:border-slate-200 text-slate-600 bg-slate-50/30'
                      }`}
                    >
                      <div className="shrink-0 transition-colors" style={{ color: selectedCategory === c ? CATEGORY_COLORS[c] : '#94a3b8' }}>
                        {getCategoryIcon(c)}
                      </div>
                      <span className="truncate">{c}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-[0.3em] block ml-1">Monthly Budget (đ)</label>
                <div className="relative group">
                  <input 
                    type="number"
                    autoFocus
                    placeholder="e.g. 5,000,000"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    className="w-full bg-slate-50 border-0 rounded-[2rem] py-6 px-8 text-2xl font-[1000] text-slate-900 focus:ring-4 focus:ring-indigo-50 focus:bg-white placeholder:text-slate-100 transition-all shadow-inner font-numeric"
                  />
                  <div className="absolute right-8 top-1/2 -translate-y-1/2 text-xs font-black text-indigo-200 uppercase tracking-[0.2em]">VND</div>
                </div>
              </div>

              <div className="space-y-4">
                <button 
                  type="submit" 
                  className="w-full bg-indigo-600 text-white font-black py-6 rounded-[2.5rem] shadow-2xl shadow-indigo-200 hover:bg-indigo-700 active:scale-95 transition-all flex items-center justify-center gap-3 group"
                >
                  <span className="text-base uppercase tracking-wider">Save Setting</span>
                  <Check className="w-5 h-5 opacity-50 group-hover:opacity-100 transition-all" />
                </button>

                {isExistingBudget && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="w-full text-rose-500 font-black py-4 rounded-[2rem] transition-all flex items-center justify-center gap-2 hover:bg-rose-50 group"
                  >
                    <Trash2 className="w-4 h-4 opacity-50 group-hover:opacity-100 transition-all" />
                    <span className="text-xs uppercase tracking-widest">Delete Budget</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default BudgetSettings;
