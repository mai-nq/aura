
import React, { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Expense } from '../types';
import { CATEGORY_COLORS } from '../constants';
import { PiggyBank, TrendingUp, ArrowUpRight, ShieldCheck, Calendar, ArrowRight } from 'lucide-react';

interface WealthTrackerProps {
  expenses: Expense[];
  onSelectMonth: (date: Date) => void;
}

const WealthTracker: React.FC<WealthTrackerProps> = ({ expenses, onSelectMonth }) => {
  const monthlyData = useMemo(() => {
    const growthExpenses = expenses.filter(e => e.category === 'Savings' || e.category === 'Investment');
    
    const monthlyGroups: Record<string, { month: string, Savings: number, Investment: number, Total: number, timestamp: number }> = {};
    
    growthExpenses.forEach(e => {
      const d = new Date(e.date);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const monthLabel = d.toLocaleDateString('en-US', { month: 'short' });
      
      if (!monthlyGroups[monthKey]) {
        monthlyGroups[monthKey] = { 
          month: monthLabel, 
          Savings: 0, 
          Investment: 0, 
          Total: 0,
          timestamp: new Date(d.getFullYear(), d.getMonth(), 1).getTime()
        };
      }
      
      if (e.category === 'Savings') monthlyGroups[monthKey].Savings += e.amount;
      if (e.category === 'Investment') monthlyGroups[monthKey].Investment += e.amount;
      monthlyGroups[monthKey].Total = monthlyGroups[monthKey].Savings + monthlyGroups[monthKey].Investment;
    });

    return Object.values(monthlyGroups)
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(-6); // Show last 6 months
  }, [expenses]);

  const stats = useMemo(() => {
    const totalSavings = expenses.filter(e => e.category === 'Savings').reduce((sum, e) => sum + e.amount, 0);
    const totalInvestment = expenses.filter(e => e.category === 'Investment').reduce((sum, e) => sum + e.amount, 0);
    
    // Calculate last month comparison
    const lastMonth = monthlyData[monthlyData.length - 1]?.Total || 0;
    const prevMonth = monthlyData[monthlyData.length - 2]?.Total || 0;
    const growthRate = prevMonth > 0 ? ((lastMonth - prevMonth) / prevMonth) * 100 : 0;

    return { totalSavings, totalInvestment, growthRate, lastMonth };
  }, [expenses, monthlyData]);

  return (
    <div className="space-y-6 pb-24 animate-in fade-in duration-500">
      {/* Flat Header */}
      <div className="px-1">
        <h2 className="text-2xl font-black text-slate-900 tracking-tighter uppercase italic">Wealth Engine</h2>
        <p className="text-[10px] text-slate-400 font-black uppercase tracking-[0.3em] mt-1">Monthly Capital Accumulation</p>
      </div>

      {/* Hero Stats - High Contrast Flat */}
      <div className="grid grid-cols-1 gap-4">
        <div className="bg-slate-900 p-8 rounded-[2.5rem] text-white border-b-8 border-indigo-600">
          <div className="flex justify-between items-start mb-6">
             <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-slate-900">
                <ShieldCheck className="w-6 h-6" />
             </div>
             <div className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest ${stats.growthRate >= 0 ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'}`}>
                {stats.growthRate >= 0 ? '+' : ''}{stats.growthRate.toFixed(1)}% Velocity
             </div>
          </div>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.4em] mb-1">Combined Net Allocation</p>
          <p className="text-4xl font-black tracking-tighter">
            {(stats.totalSavings + stats.totalInvestment).toLocaleString()} <span className="text-sm font-bold opacity-30">VND</span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="bg-white border-2 border-slate-100 p-6 rounded-3xl">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-2">
               <div className="w-2 h-2 rounded-full bg-emerald-500" />
               Savings
            </p>
            <p className="text-lg font-black text-slate-900 truncate">{stats.totalSavings.toLocaleString()}đ</p>
          </div>
          <div className="bg-white border-2 border-slate-100 p-6 rounded-3xl">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-2">
               <div className="w-2 h-2 rounded-full bg-indigo-500" />
               Investment
            </p>
            <p className="text-lg font-black text-slate-900 truncate">{stats.totalInvestment.toLocaleString()}đ</p>
          </div>
        </div>
      </div>

      {/* Flat Monthly Chart */}
      <div className="bg-white border-2 border-slate-100 p-8 rounded-[3rem]">
        <div className="flex items-center justify-between mb-8">
          <h3 className="text-[10px] font-black text-slate-900 uppercase tracking-[0.3em] flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            Performance by Month
          </h3>
        </div>
        
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <XAxis 
                dataKey="month" 
                axisLine={false} 
                tickLine={false} 
                tick={{ fontSize: 10, fontWeight: 800, fill: '#94a3b8' }}
                dy={10}
              />
              <Tooltip 
                cursor={{ fill: '#F8FAFC' }}
                contentStyle={{ 
                  borderRadius: '16px', 
                  border: '2px solid #0F172A', 
                  boxShadow: 'none',
                  fontSize: '11px',
                  fontWeight: '900',
                  textTransform: 'uppercase'
                }}
              />
              <Bar 
                dataKey="Savings" 
                stackId="a" 
                fill={CATEGORY_COLORS['Savings']} 
                radius={[0, 0, 0, 0]} 
                barSize={32}
              />
              <Bar 
                dataKey="Investment" 
                stackId="a" 
                fill={CATEGORY_COLORS['Investment']} 
                radius={[8, 8, 0, 0]} 
                barSize={32}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Monthly Breakdown List - Flat Style */}
      <div className="space-y-3">
        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] px-2">History Log</h3>
        {[...monthlyData].reverse().map((data) => (
          <button 
            key={data.month} 
            onClick={() => onSelectMonth(new Date(data.timestamp))}
            className="w-full bg-white border-2 border-slate-100 p-5 rounded-3xl flex items-center justify-between group hover:border-slate-900 transition-all active:scale-95 text-left"
          >
            <div className="flex items-center gap-4">
               <div className="w-12 h-12 bg-slate-900 text-white rounded-2xl flex items-center justify-center font-black text-xs">
                  {data.month}
               </div>
               <div>
                  <p className="text-sm font-black text-slate-900">{data.Total.toLocaleString()} đ</p>
                  <div className="flex gap-2 mt-1">
                     <span className="text-[8px] font-bold text-emerald-500 uppercase tracking-widest">S: {data.Savings.toLocaleString()}</span>
                     <span className="text-[8px] font-bold text-indigo-500 uppercase tracking-widest">I: {data.Investment.toLocaleString()}</span>
                  </div>
               </div>
            </div>
            <div className="flex flex-col items-end gap-1">
               <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-opacity">View Logs</span>
               <ArrowRight className="w-4 h-4 text-slate-200 group-hover:text-slate-900 transition-colors" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export default WealthTracker;
