
import React, { useState, useMemo } from 'react';
import { Expense } from '../types';
import { CATEGORY_COLORS, WEALTH_CATEGORIES } from '../constants';
import { 
  ShoppingBag, Utensils, Car, Home, ReceiptText, HeartPulse, 
  Ticket, BookOpen, TrendingUp, MoreHorizontal, Check, Plus,
  ChevronLeft, ChevronRight, FolderOpen, Baby, Users, PiggyBank, 
  ArrowUpRight, CalendarDays, Filter, Calendar as CalendarIcon, 
  Layers, Clock, Settings2, ListChecks
} from 'lucide-react';

export type FilterMode = 'week' | 'month' | 'quarter' | 'custom';

const getCategoryIcon = (category: string) => {
  const iconProps = { className: `w-4 h-4` };
  switch (category) {
    case 'Food': return <Utensils {...iconProps} />;
    case 'Shopping': return <ShoppingBag {...iconProps} />;
    case 'Transport': return <Car {...iconProps} />;
    case 'Housing': return <Home {...iconProps} />;
    case 'Bills': return <ReceiptText {...iconProps} />;
    case 'Health': return <HeartPulse {...iconProps} />;
    case 'Entertainment': return <Ticket {...iconProps} />;
    case 'Education': return <BookOpen {...iconProps} />;
    case 'Savings': return <PiggyBank {...iconProps} />;
    case 'Investment': return <TrendingUp {...iconProps} />;
    case 'Children': return <Baby {...iconProps} />;
    case 'Family': return <Users {...iconProps} />;
    default: return <MoreHorizontal {...iconProps} />;
  }
};

interface TransactionHistoryProps {
  expenses: Expense[];
  onEdit: (expense: Expense) => void;
  onBulkDelete: (ids: string[]) => void;
  onBulkUpdateCategory: (ids: string[], category: string) => void;
  onNavigateToAdd?: () => void;
  pivotDate: Date;
  onPivotDateChange: (date: Date) => void;
  filterMode: FilterMode;
  onFilterModeChange: (mode: FilterMode) => void;
}

const TransactionHistory: React.FC<TransactionHistoryProps> = ({ 
  expenses, onEdit, onBulkDelete, onBulkUpdateCategory, onNavigateToAdd,
  pivotDate, onPivotDateChange, filterMode, onFilterModeChange
}) => {
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [customRange, setCustomRange] = useState({ 
    start: new Date(new Date().setDate(new Date().getDate() - 7)).toISOString().split('T')[0], 
    end: new Date().toISOString().split('T')[0] 
  });

  // Calculate range boundaries based on pivotDate and mode
  const rangeInfo = useMemo(() => {
    const start = new Date(pivotDate);
    const end = new Date(pivotDate);

    if (filterMode === 'week') {
      const day = start.getDay();
      start.setDate(start.getDate() - day);
      start.setHours(0, 0, 0, 0);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      
      const label = `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
      return { start, end, label };
    } 
    
    if (filterMode === 'month') {
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      end.setMonth(start.getMonth() + 1, 0);
      end.setHours(23, 59, 59, 999);
      
      const label = start.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      return { start, end, label };
    }

    if (filterMode === 'quarter') {
      const quarter = Math.floor(start.getMonth() / 3);
      start.setMonth(quarter * 3, 1);
      start.setHours(0, 0, 0, 0);
      end.setMonth(start.getMonth() + 3, 0);
      end.setHours(23, 59, 59, 999);
      
      const label = `Q${quarter + 1} ${start.getFullYear()} (${start.toLocaleDateString('en-US', { month: 'short' })} - ${end.toLocaleDateString('en-US', { month: 'short' })})`;
      return { start, end, label };
    }

    // Custom
    const s = new Date(customRange.start);
    s.setHours(0, 0, 0, 0);
    const e = new Date(customRange.end);
    e.setHours(23, 59, 59, 999);
    return { 
      start: s, 
      end: e, 
      label: `${s.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} → ${e.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` 
    };
  }, [pivotDate, filterMode, customRange]);

  const navigateRange = (direction: number) => {
    const next = new Date(pivotDate);
    if (filterMode === 'week') next.setDate(next.getDate() + (direction * 7));
    else if (filterMode === 'month') next.setMonth(next.getMonth() + direction);
    else if (filterMode === 'quarter') next.setMonth(next.getMonth() + (direction * 3));
    onPivotDateChange(next);
  };

  const groupedByDay = useMemo(() => {
    const { start, end } = rangeInfo;

    const filtered = expenses.filter(e => {
      const d = new Date(e.date);
      return d >= start && d <= end;
    });

    const dayGroups = filtered.reduce((acc: Record<string, { totalSpend: number, totalGrowth: number, items: Expense[] }>, expense) => {
      const date = new Date(expense.date);
      const dayKey = date.toISOString().split('T')[0];
      if (!acc[dayKey]) acc[dayKey] = { totalSpend: 0, totalGrowth: 0, items: [] };
      acc[dayKey].items.push(expense);
      
      if (WEALTH_CATEGORIES.includes(expense.category as any)) {
        acc[dayKey].totalGrowth += expense.amount;
      } else {
        acc[dayKey].totalSpend += expense.amount;
      }
      return acc;
    }, {});

    const sortedGroups = Object.keys(dayGroups)
      .sort((a, b) => b.localeCompare(a))
      .map(dateStr => {
        const date = new Date(dateStr);
        const today = new Date().toISOString().split('T')[0];
        const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
        
        let weekday = date.toLocaleDateString('en-US', { weekday: 'short' });
        if (dateStr === today) weekday = "Today";
        else if (dateStr === yesterday) weekday = "Yesterday";

        return {
          dateStr,
          day: date.getDate(),
          weekday,
          totalSpend: dayGroups[dateStr].totalSpend,
          totalGrowth: dayGroups[dateStr].totalGrowth,
          items: dayGroups[dateStr].items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        };
      });

    const rangeTotalSpend = sortedGroups.reduce((acc, g) => acc + g.totalSpend, 0);
    const rangeTotalGrowth = sortedGroups.reduce((acc, g) => acc + g.totalGrowth, 0);

    return { groups: sortedGroups, totalSpend: rangeTotalSpend, totalGrowth: rangeTotalGrowth };
  }, [expenses, rangeInfo]);

  const toggleSelection = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  return (
    <div className="space-y-6 pb-32 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="text-2xl font-[1000] text-slate-900 tracking-tighter">Activity</h2>
          <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Financial Timeline</p>
        </div>
        <button 
          onClick={onNavigateToAdd}
          className="w-12 h-12 bg-slate-900 text-white rounded-2xl flex items-center justify-center hover:bg-black transition-all shadow-xl shadow-slate-200 active:scale-90"
        >
          <Plus className="w-6 h-6" />
        </button>
      </div>

      {/* Modern Filter Switcher */}
      <div className="bg-slate-50 p-1 rounded-2xl flex items-center gap-1">
        {(['week', 'month', 'quarter', 'custom'] as FilterMode[]).map((mode) => (
          <button
            key={mode}
            onClick={() => onFilterModeChange(mode)}
            className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all ${
              filterMode === mode 
                ? 'bg-white text-indigo-600 shadow-sm border border-slate-100' 
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            {mode}
          </button>
        ))}
      </div>

      {/* Range Navigation */}
      <div className="space-y-4">
        <div className="flex items-center justify-between bg-white px-5 py-4 rounded-[1.8rem] border border-slate-100 shadow-sm">
          {filterMode !== 'custom' ? (
            <>
              <button onClick={() => navigateRange(-1)} className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-50 rounded-full transition-all active:scale-90">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="flex flex-col items-center">
                <span className="text-[11px] font-black text-slate-800 uppercase tracking-widest">{rangeInfo.label}</span>
                <div className="flex gap-2 mt-1">
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                    <span className="text-[8px] font-bold text-slate-400">-{groupedByDay.totalSpend.toLocaleString()} đ</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                    <span className="text-[8px] font-bold text-slate-400">+{groupedByDay.totalGrowth.toLocaleString()} đ</span>
                  </div>
                </div>
              </div>
              <button onClick={() => navigateRange(1)} className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-50 rounded-full transition-all active:scale-90">
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          ) : (
            <div className="w-full flex items-center gap-3">
              <div className="flex-1 flex flex-col gap-1">
                <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">Start Date</label>
                <input 
                  type="date" 
                  value={customRange.start}
                  onChange={e => setCustomRange(prev => ({ ...prev, start: e.target.value }))}
                  className="bg-slate-50 border-0 rounded-xl px-3 py-2 text-[10px] font-bold text-slate-800 focus:ring-1 focus:ring-indigo-100" 
                />
              </div>
              <ChevronRight className="w-4 h-4 text-slate-200 mt-4" />
              <div className="flex-1 flex flex-col gap-1">
                <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">End Date</label>
                <input 
                  type="date" 
                  value={customRange.end}
                  onChange={e => setCustomRange(prev => ({ ...prev, end: e.target.value }))}
                  className="bg-slate-50 border-0 rounded-xl px-3 py-2 text-[10px] font-bold text-slate-800 focus:ring-1 focus:ring-indigo-100" 
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {groupedByDay.groups.length === 0 ? (
        <div className="py-24 flex flex-col items-center justify-center opacity-30 text-center animate-in zoom-in-95 duration-700">
          <div className="bg-slate-50 p-8 rounded-[2.5rem] mb-6 shadow-inner">
            <FolderOpen className="w-16 h-16 text-slate-200" />
          </div>
          <p className="text-xs font-[1000] text-slate-400 uppercase tracking-[0.2em] max-w-[200px] leading-relaxed">
            No transactions found for this period
          </p>
          <button 
            onClick={() => onPivotDateChange(new Date())}
            className="mt-6 text-[10px] font-black text-indigo-500 uppercase tracking-widest border-b border-indigo-200"
          >
            Jump to Today
          </button>
        </div>
      ) : (
        <div className="space-y-12">
          {groupedByDay.groups.map((group) => (
            <div key={group.dateStr} className="space-y-4">
              <div className="flex items-center justify-between px-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-[1000] text-slate-900 leading-none tracking-tighter">{group.day}</span>
                  <div className="flex flex-col">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-0.5">{group.weekday}</span>
                    {filterMode === 'quarter' && (
                      <span className="text-[8px] font-bold text-slate-300 uppercase tracking-widest">
                        {new Date(group.dateStr).toLocaleDateString('en-US', { month: 'short' })}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right flex flex-col items-end gap-1">
                   {group.totalSpend > 0 && (
                     <div className="bg-rose-50 px-2 py-0.5 rounded-lg border border-rose-100/30">
                       <span className="text-[9px] font-black text-rose-500 uppercase tracking-tighter font-numeric">
                          -{group.totalSpend.toLocaleString()} đ
                       </span>
                     </div>
                   )}
                   {group.totalGrowth > 0 && (
                     <div className="bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-100/30">
                       <span className="text-[9px] font-black text-indigo-500 uppercase tracking-tighter font-numeric">
                          +{group.totalGrowth.toLocaleString()} đ
                       </span>
                     </div>
                   )}
                </div>
              </div>

              <div className="space-y-3">
                {group.items.map((item) => {
                  const isWealth = WEALTH_CATEGORIES.includes(item.category as any);
                  return (
                    <div 
                      key={item.id}
                      onClick={() => isSelectionMode ? toggleSelection(item.id) : onEdit(item)}
                      className={`group flex items-center justify-between p-5 bg-white border rounded-[2.2rem] transition-all cursor-pointer relative overflow-hidden shadow-sm hover:shadow-md ${
                        selectedIds.has(item.id) 
                          ? 'border-indigo-600 bg-indigo-50/30 ring-2 ring-indigo-50' 
                          : isWealth ? 'border-indigo-50 hover:border-indigo-100' : 'border-slate-50 hover:border-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-4 flex-1 min-w-0">
                        <div 
                          className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-lg shadow-black/5"
                          style={{ backgroundColor: CATEGORY_COLORS[item.category] }}
                        >
                          {getCategoryIcon(item.category)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-black text-slate-900 leading-tight">
                            {item.category}
                          </p>
                          <p className="text-[10px] font-bold text-slate-400 mt-1 truncate uppercase tracking-widest italic opacity-70">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <p className={`text-[15px] font-[1000] tracking-tighter ${isWealth ? 'text-indigo-600' : 'text-slate-900'}`}>
                            {isWealth ? '+' : '-'}{item.amount.toLocaleString()} <span className="text-[10px] font-black opacity-30">đ</span>
                          </p>
                          {isWealth && (
                            <span className="text-[8px] font-black text-indigo-400 uppercase tracking-[0.2em] flex items-center justify-end gap-1 mt-0.5">
                              Wealth <ArrowUpRight className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>

                        {isSelectionMode && (
                          <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${
                            selectedIds.has(item.id) ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg' : 'border-slate-200 bg-slate-50'
                          }`}>
                            {selectedIds.has(item.id) && <Check className="w-3 h-3" strokeWidth={3} />}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {isSelectionMode && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-10 py-5 rounded-[2.5rem] shadow-2xl flex items-center gap-6 z-[60] animate-in slide-in-from-bottom-10 border border-white/10">
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-400">{selectedIds.size} Items Selected</span>
          <div className="w-px h-5 bg-white/10" />
          <button 
            onClick={() => {
              if (window.confirm('Confirm permanent deletion?')) {
                onBulkDelete(Array.from(selectedIds));
                setIsSelectionMode(false);
                setSelectedIds(new Set());
              }
            }}
            className="text-[10px] font-black text-rose-400 hover:text-rose-300 transition-colors uppercase tracking-[0.2em]"
          >
            Delete
          </button>
          <button onClick={() => { setIsSelectionMode(false); setSelectedIds(new Set()); }} className="text-[10px] font-black text-white/30 hover:text-white transition-colors uppercase tracking-[0.2em]">Cancel</button>
        </div>
      )}
      
      {!isSelectionMode && expenses.length > 0 && (
        <button 
          onClick={() => setIsSelectionMode(true)}
          className="fixed bottom-24 right-6 w-14 h-14 bg-white border border-slate-100 text-slate-400 rounded-[2rem] flex items-center justify-center shadow-2xl hover:text-indigo-600 hover:border-indigo-600 transition-all active:scale-95 z-40"
        >
          <ListChecks className="w-6 h-6" />
        </button>
      )}
    </div>
  );
};

export default TransactionHistory;
