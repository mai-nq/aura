
import React, { useState, useEffect } from 'react';
import { Expense, Budget } from './types';
import Header from './components/Header';
import Dashboard from './components/Dashboard';
import TransactionHistory, { FilterMode } from './components/TransactionHistory';
import VoiceAssistant from './components/VoiceAssistant';
import BudgetSettings from './components/BudgetSettings';
import TransactionForm from './components/TransactionForm';
import WealthTracker from './components/WealthTracker';
import { LayoutDashboard, History, Target, Sparkles, ChevronLeft, LineChart } from 'lucide-react';

const generateMockData = (): Expense[] => {
  const categories = ['Food', 'Shopping', 'Transport', 'Housing', 'Bills', 'Health', 'Entertainment', 'Education', 'Savings', 'Investment', 'Children', 'Family', 'Other'];
  const descriptions: Record<string, string[]> = {
    'Food': ['Lunch at Joe\'s', 'Morning Coffee', 'Dinner with Family', 'Breakfast Sandwich', 'Bubble Tea'],
    'Shopping': ['T-shirt from Uniqlo', 'Kitchenware', 'Online Marketplace Order', 'Seasonal Sale Items'],
    'Savings': ['Emergency Fund', 'Monthly Save', 'Vacation Savings'],
    'Investment': ['S&P 500 ETF', 'Crypto Portfolio', 'Real Estate Fund'],
  };

  const data: Expense[] = [];
  const now = new Date();
  
  for (let i = 0; i < 40; i++) {
    const date = new Date();
    date.setDate(now.getDate() - Math.floor(Math.random() * 90));
    const cat = categories[Math.floor(Math.random() * categories.length)];
    const descArr = descriptions[cat] || ['Personal Expense', 'Miscellaneous Payment'];
    
    data.push({
      id: crypto.randomUUID(),
      amount: Math.floor(Math.random() * 350 + 30) * 1000,
      category: cat,
      description: descArr[Math.floor(Math.random() * descArr.length)],
      date: date.toISOString()
    });
  }
  return data.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
};

const MOCK_BUDGETS: Budget[] = [
  { category: 'Food', limit: 4000000 },
  { category: 'Shopping', limit: 2500000 },
  { category: 'Transport', limit: 1200000 },
];

const App: React.FC = () => {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'history' | 'new' | 'budgets' | 'ai' | 'wealth'>('ai');
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  
  // Lifted state for History filtering
  const [historyPivotDate, setHistoryPivotDate] = useState(new Date());
  const [historyFilterMode, setHistoryFilterMode] = useState<FilterMode>('month');

  useEffect(() => {
    const savedExp = localStorage.getItem('smart_expenses');
    const savedBud = localStorage.getItem('smart_budgets');
    
    if (savedExp && JSON.parse(savedExp).length > 0) {
      setExpenses(JSON.parse(savedExp));
    } else {
      setExpenses(generateMockData());
    }
    
    if (savedBud && JSON.parse(savedBud).length > 0) {
      setBudgets(JSON.parse(savedBud));
    } else {
      setBudgets(MOCK_BUDGETS);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('smart_expenses', JSON.stringify(expenses));
    localStorage.setItem('smart_budgets', JSON.stringify(budgets));
  }, [expenses, budgets]);

  const handleAddExpense = (amount: number, category: string, description: string, date?: string) => {
    const newExpense: Expense = {
      id: crypto.randomUUID(),
      amount,
      category,
      description,
      date: date ? new Date(date).toISOString() : new Date().toISOString()
    };
    setExpenses(prev => [newExpense, ...prev]);
    return newExpense;
  };

  const handleUpdateExpense = (updatedExpense: Expense) => {
    setExpenses(prev => prev.map(e => e.id === updatedExpense.id ? updatedExpense : e));
    setEditingExpense(null);
  };

  const handleEditClick = (expense: Expense) => {
    setEditingExpense(expense);
    setActiveTab('new');
  };

  const handleDeleteExpense = (id: string) => {
    setExpenses(prev => prev.filter(e => e.id !== id));
    setEditingExpense(null);
  };

  const handleBulkDelete = (ids: string[]) => {
    setExpenses(prev => prev.filter(e => !ids.includes(e.id)));
  };

  const handleBulkUpdateCategory = (ids: string[], newCategory: string) => {
    setExpenses(prev => prev.map(e => ids.includes(e.id) ? { ...e, category: newCategory } : e));
  };

  const handleSetBudget = (amount: number, category: string) => {
    setBudgets(prev => {
      const existing = prev.find(b => b.category === category);
      if (existing) {
        return prev.map(b => b.category === category ? { ...b, limit: amount } : b);
      }
      return [...prev, { category, limit: amount }];
    });
  };

  const handleDeleteBudget = (category: string) => {
    setBudgets(prev => prev.filter(b => b.category !== category));
  };

  const navigateToHistory = () => {
    setActiveTab('history');
    setEditingExpense(null);
  };

  const handleSelectMonthFromGrowth = (date: Date) => {
    setHistoryPivotDate(date);
    setHistoryFilterMode('month');
    setActiveTab('history');
  };

  return (
    <div className="min-h-screen flex flex-col bg-white overflow-x-hidden">
      <Header />
      
      <main className={`flex-1 w-full mx-auto max-w-md flex flex-col ${activeTab === 'ai' ? 'px-0 pt-12 pb-16' : 'px-4 pt-16 pb-32'}`}>
        {activeTab === 'dashboard' && <Dashboard expenses={expenses} budgets={budgets} onNavigateToAI={() => setActiveTab('ai')} />}
        {activeTab === 'history' && (
          <TransactionHistory 
            expenses={expenses} 
            onEdit={handleEditClick}
            onBulkDelete={handleBulkDelete}
            onBulkUpdateCategory={handleBulkUpdateCategory}
            onNavigateToAdd={() => { setEditingExpense(null); setActiveTab('new'); }}
            pivotDate={historyPivotDate}
            onPivotDateChange={setHistoryPivotDate}
            filterMode={historyFilterMode}
            onFilterModeChange={setHistoryFilterMode}
          />
        )}
        {activeTab === 'new' && (
          <div className="animate-in slide-in-from-bottom-4 duration-500 pt-4">
            <div className="flex items-center gap-4 mb-8 px-2">
               <button onClick={navigateToHistory} className="p-2 hover:bg-slate-50 rounded-full transition-colors">
                  <ChevronLeft className="w-6 h-6 text-slate-400" />
               </button>
               <div>
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                    {editingExpense ? 'Edit Transaction' : 'New Transaction'}
                  </h1>
                  <p className="text-xs font-medium text-slate-400">
                    {editingExpense ? 'Update details below' : 'Add details manually'}
                  </p>
               </div>
            </div>
            <TransactionForm 
              onAddExpense={handleAddExpense} 
              onUpdateExpense={handleUpdateExpense}
              onDeleteExpense={handleDeleteExpense}
              initialData={editingExpense}
              onSuccess={() => setActiveTab('history')} 
            />
          </div>
        )}
        {activeTab === 'budgets' && (
           <BudgetSettings budgets={budgets} expenses={expenses} onSetBudget={handleSetBudget} onDeleteBudget={handleDeleteBudget} />
        )}
        {activeTab === 'wealth' && (
           <WealthTracker expenses={expenses} onSelectMonth={handleSelectMonthFromGrowth} />
        )}
        {activeTab === 'ai' && (
          <VoiceAssistant
            expenses={expenses}
            budgets={budgets}
            onAddExpense={handleAddExpense}
            onUpdateExpense={handleUpdateExpense}
            onDeleteExpense={handleDeleteExpense}
            onSetBudget={handleSetBudget}
          />
        )}
      </main>

      <div className="fixed bottom-0 left-0 right-0 z-[60] bg-white/95 backdrop-blur-xl border-t border-slate-100 pb-safe">
        <nav className="max-w-md mx-auto px-1 py-2 flex justify-between items-center h-16">
          <button onClick={() => { setActiveTab('dashboard'); setEditingExpense(null); }} className={`flex-1 flex flex-col items-center gap-1 transition-all btn-tap ${activeTab === 'dashboard' ? 'text-indigo-600' : 'text-slate-400'}`}>
            <LayoutDashboard className="w-5 h-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">Overview</span>
          </button>
          <button onClick={() => { setActiveTab('wealth'); setEditingExpense(null); }} className={`flex-1 flex flex-col items-center gap-1 transition-all btn-tap ${activeTab === 'wealth' ? 'text-indigo-600' : 'text-slate-400'}`}>
            <LineChart className="w-5 h-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">Growth</span>
          </button>
          <button onClick={() => { setActiveTab('ai'); setEditingExpense(null); }} className={`flex-1 flex flex-col items-center gap-1 transition-all relative btn-tap ${activeTab === 'ai' ? 'text-indigo-600' : 'text-slate-400'}`}>
            {activeTab !== 'ai' && <div className="absolute -top-1 right-1/4 w-2 h-2 bg-indigo-500 rounded-full animate-pulse" />}
            <div className={`p-2 rounded-2xl transition-all ${activeTab === 'ai' ? 'bg-indigo-100' : ''}`}>
              <Sparkles className="w-6 h-6" />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider">AI</span>
          </button>
          <button onClick={() => { setActiveTab('history'); setEditingExpense(null); }} className={`flex-1 flex flex-col items-center gap-1 transition-all btn-tap ${activeTab === 'history' || (activeTab === 'new' && editingExpense) ? 'text-indigo-600' : 'text-slate-400'}`}>
            <History className="w-5 h-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">Logs</span>
          </button>
          <button onClick={() => { setActiveTab('budgets'); setEditingExpense(null); }} className={`flex-1 flex flex-col items-center gap-1 transition-all btn-tap ${activeTab === 'budgets' ? 'text-indigo-600' : 'text-slate-400'}`}>
            <Target className="w-5 h-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">Goals</span>
          </button>
        </nav>
      </div>
    </div>
  );
};

export default App;
