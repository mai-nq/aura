
import React, { useState, useEffect, useRef } from 'react';
import { CATEGORIES, CATEGORY_COLORS } from '../constants';
import { Category, Expense } from '../types';
import { 
  Plus, Calendar, FileText, ChevronRight, Utensils, ShoppingBag, Car, Home, ReceiptText, 
  HeartPulse, Ticket, BookOpen, TrendingUp, MoreHorizontal, X, Check, Save, Trash2, 
  Baby, Users, PiggyBank, Search, ChevronLeft
} from 'lucide-react';

interface TransactionFormProps {
  onAddExpense: (amount: number, category: string, description: string, date?: string) => void;
  onUpdateExpense?: (expense: Expense) => void;
  onDeleteExpense?: (id: string) => void;
  initialData?: Expense | null;
  onSuccess?: () => void;
}

const getCategoryIcon = (category: string, className: string = "w-5 h-5") => {
  switch (category) {
    case 'Food': return <Utensils className={className} />;
    case 'Shopping': return <ShoppingBag className={className} />;
    case 'Transport': return <Car className={className} />;
    case 'Housing': return <Home className={className} />;
    case 'Bills': return <ReceiptText className={className} />;
    case 'Health': return <HeartPulse className={className} />;
    case 'Entertainment': return <Ticket className={className} />;
    case 'Education': return <BookOpen className={className} />;
    case 'Savings': return <PiggyBank className={className} />;
    case 'Investment': return <TrendingUp className={className} />;
    case 'Children': return <Baby className={className} />;
    case 'Family': return <Users className={className} />;
    default: return <MoreHorizontal className={className} />;
  }
};

const TransactionForm: React.FC<TransactionFormProps> = ({ onAddExpense, onUpdateExpense, onDeleteExpense, initialData, onSuccess }) => {
  const [displayAmount, setDisplayAmount] = useState('');
  const [rawAmount, setRawAmount] = useState<number>(0);
  const [category, setCategory] = useState<Category>('Food');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  
  const dateInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialData) {
      setRawAmount(initialData.amount);
      setDisplayAmount(initialData.amount.toLocaleString('en-US'));
      setCategory(initialData.category as Category);
      setDescription(initialData.description);
      setDate(new Date(initialData.date).toISOString().split('T')[0]);
    }
  }, [initialData]);

  const handleAmountChange = (val: string) => {
    const numericValue = val.replace(/\D/g, '');
    const num = parseInt(numericValue) || 0;
    setRawAmount(num);
    setDisplayAmount(num > 0 ? num.toLocaleString('en-US') : '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (rawAmount <= 0) return;
    const finalDescription = description.trim() || `Expense for ${category}`;
    if (initialData && onUpdateExpense) {
      onUpdateExpense({ ...initialData, amount: rawAmount, category, description: finalDescription, date: new Date(date).toISOString() });
    } else {
      onAddExpense(rawAmount, category, finalDescription, date);
    }
    onSuccess?.();
  };

  const handleDelete = () => {
    if (initialData && onDeleteExpense) {
      if (window.confirm('Are you sure you want to delete this transaction?')) {
        onDeleteExpense(initialData.id);
        onSuccess?.();
      }
    }
  };

  const isEditMode = !!initialData;
  const dateObj = new Date(date);

  return (
    <div className="space-y-8 pb-10">
      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Flat Amount Block */}
        <div className="bg-white border-2 border-slate-100 rounded-[2.5rem] p-8 text-center">
          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-4">Amount (VND)</label>
          <input
            type="text"
            inputMode="numeric"
            value={displayAmount}
            onChange={(e) => handleAmountChange(e.target.value)}
            placeholder="0"
            className="w-full bg-transparent border-0 text-center text-6xl font-black text-slate-900 focus:ring-0 placeholder:text-slate-100 outline-none tracking-tighter"
            required
          />
        </div>

        {/* Flat Category Selector */}
        <div className="space-y-3">
          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Choose Category</label>
          <button 
            type="button"
            onClick={() => setIsCategoryModalOpen(true)}
            className="w-full flex items-center justify-between p-5 bg-white border-2 border-slate-100 rounded-3xl group"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white" style={{ backgroundColor: CATEGORY_COLORS[category] }}>
                {getCategoryIcon(category, "w-6 h-6")}
              </div>
              <span className="text-sm font-black text-slate-800">{category}</span>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-300" />
          </button>
        </div>

        {/* Flat Date Picker */}
        <div className="space-y-3">
          <label className="text-xs font-black text-slate-400 uppercase tracking-widest px-1">Transaction Date</label>
          <button
            type="button"
            onClick={() => dateInputRef.current?.showPicker()}
            className="w-full flex items-center justify-between p-5 bg-white border-2 border-slate-100 rounded-3xl active:bg-slate-50 transition-colors relative"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-slate-50 border border-slate-100 rounded-xl flex items-center justify-center text-slate-400">
                <Calendar className="w-6 h-6" />
              </div>
              <div className="text-left">
                <p className="text-sm font-black text-slate-800">{dateObj.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">{dateObj.toLocaleDateString('en-US', { weekday: 'long' })}</p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-300" />
          </button>
          <input
            ref={dateInputRef}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="sr-only"
          />
        </div>

        {/* Flat Note Input */}
        <div className="space-y-3">
          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Optional Note</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What did you buy?"
            className="w-full bg-white border-2 border-slate-100 rounded-3xl py-5 px-6 text-sm font-bold text-slate-800 outline-none focus:border-indigo-600 transition-colors"
          />
        </div>

        <div className="space-y-3">
          <button
            type="submit"
            className={`w-full py-6 rounded-3xl text-white font-black text-sm uppercase tracking-widest transition-all active:scale-95 ${isEditMode ? 'bg-indigo-600' : 'bg-slate-900'}`}
          >
            {isEditMode ? 'Save Update' : 'Add Transaction'}
          </button>

          {isEditMode && (
            <button
              type="button"
              onClick={handleDelete}
              className="w-full py-4 rounded-3xl text-rose-500 font-black text-[10px] uppercase tracking-[0.2em] transition-all active:scale-95 flex items-center justify-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              Remove Record
            </button>
          )}
        </div>
      </form>

      {/* Flat Modal */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg overflow-hidden border-4 border-slate-900 shadow-none flex flex-col max-h-[80vh]">
            <div className="p-6 border-b-2 border-slate-100 flex justify-between items-center bg-slate-50">
              <span className="text-xs font-black uppercase tracking-widest text-slate-900">Select Category</span>
              <button onClick={() => setIsCategoryModalOpen(false)} className="p-2 hover:bg-slate-200 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-2 gap-3 scrollbar-hide">
              {CATEGORIES.map(cat => (
                <button
                  key={cat}
                  onClick={() => { setCategory(cat); setIsCategoryModalOpen(false); }}
                  className={`flex items-center gap-3 p-4 rounded-2xl border-2 transition-all ${category === cat ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-100 bg-slate-50 text-slate-600'}`}
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${category === cat ? 'bg-white/20' : ''}`} style={{ color: category === cat ? '#FFF' : CATEGORY_COLORS[cat] }}>
                    {getCategoryIcon(cat, "w-5 h-5")}
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest">{cat}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TransactionForm;
