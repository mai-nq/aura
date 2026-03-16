
import React, { useMemo, useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { Expense, Budget } from '../types';
import { CATEGORY_COLORS, WEALTH_CATEGORIES } from '../constants';
import { 
  ChevronLeft, ChevronRight, TrendingUp,
  Utensils, ShoppingBag, Plane, Home, TrainFront, HeartPulse, GlassWater, BookOpen, 
  MoreHorizontal, Baby, Users, PiggyBank, ArrowUpRight, ArrowDownRight,
  Target, Info
} from 'lucide-react';

interface DashboardProps {
  expenses: Expense[];
  budgets: Budget[];
  onNavigateToAI?: () => void;
}

const getCategoryIcon = (category: string, className: string = "w-4 h-4") => {
  switch (category) {
    case 'Food': return <Utensils className={className} />;
    case 'Shopping': return <ShoppingBag className={className} />;
    case 'Transport': return <Plane className={className} />;
    case 'Housing': return <Home className={className} />;
    case 'Bills': return <TrainFront className={className} />;
    case 'Health': return <HeartPulse className={className} />;
    case 'Entertainment': return <GlassWater className={className} />;
    case 'Education': return <BookOpen className={className} />;
    case 'Savings': return <PiggyBank className={className} />;
    case 'Investment': return <TrendingUp className={className} />;
    case 'Children': return <Baby className={className} />;
    case 'Family': return <Users className={className} />;
    default: return <MoreHorizontal className={className} />;
  }
};

const Dashboard: React.FC<DashboardProps> = ({ expenses, budgets }) => {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const stats = useMemo(() => {
    const targetMonth = selectedDate.getMonth();
    const targetYear = selectedDate.getFullYear();
    const currentMonthData = expenses.filter(e => {
      const d = new Date(e.date);
      return d.getMonth() === targetMonth && d.getFullYear() === targetYear;
    });

    const totalOutflow = currentMonthData.reduce((sum, e) => sum + e.amount, 0);
    const wealthBuilding = currentMonthData
      .filter(e => WEALTH_CATEGORIES.includes(e.category as any))
      .reduce((sum, e) => sum + e.amount, 0);

    const categoryTotals: Record<string, number> = {};
    currentMonthData.forEach(e => {
      categoryTotals[e.category] = (categoryTotals[e.category] || 0) + e.amount;
    });

    const breakdown = Object.entries(categoryTotals)
      .map(([name, value]) => ({ 
        name, 
        value, 
        percent: totalOutflow > 0 ? value / totalOutflow : 0 
      }))
      .sort((a, b) => b.value - a.value);

    return { 
      totalOutflow, 
      wealthBuilding, 
      breakdown: breakdown.length > 0 ? breakdown : [{ name: 'Empty', value: 1, percent: 0 }] 
    };
  }, [expenses, selectedDate]);

  // Enhanced label renderer for better association and readability
  const renderCustomizedLabel = (props: any) => {
    const { cx, cy, midAngle, outerRadius, percent, name, fill } = props;
    const RADIAN = Math.PI / 180;
    const sin = Math.sin(-RADIAN * midAngle);
    const cos = Math.cos(-RADIAN * midAngle);
    
    // Increased offsets for more breathing room
    const sx = cx + (outerRadius + 8) * cos;
    const sy = cy + (outerRadius + 8) * sin;
    const mx = cx + (outerRadius + 28) * cos;
    const my = cy + (outerRadius + 28) * sin;
    const ex = mx + (cos >= 0 ? 1 : -1) * 16;
    const ey = my;
    const textAnchor = cos >= 0 ? 'start' : 'end';

    // Filter labels: Only show for meaningful slices to prevent overlap clutter
    // Slices less than 4% are often too small for a clear line in mobile view
    if (name === 'Empty' || percent < 0.04) return null;

    return (
      <g>
        {/* Connection Line */}
        <path 
          d={`M${sx},${sy}L${mx},${my}L${ex},${ey}`} 
          stroke={fill} 
          fill="none" 
          strokeWidth={2} 
          strokeLinecap="round"
          opacity={0.7} 
        />
        {/* Join circle */}
        <circle cx={ex} cy={ey} r={2.5} fill={fill} stroke="none" />
        
        {/* Label Text */}
        <text 
          x={ex + (cos >= 0 ? 1 : -1) * 8} 
          y={ey} 
          textAnchor={textAnchor} 
          dominantBaseline="central"
          className="text-[11px] font-black text-slate-900 uppercase tracking-tighter"
        >
          {`${name}`}
        </text>
        <text 
          x={ex + (cos >= 0 ? 1 : -1) * 8} 
          y={ey + 12} 
          textAnchor={textAnchor} 
          dominantBaseline="central"
          className="text-[9px] font-bold text-slate-400 font-numeric"
        >
          {`${(percent * 100).toFixed(0)}%`}
        </text>
      </g>
    );
  };

  const PieComponent = Pie as any;

  return (
    <div className="space-y-6 pb-24 animate-in fade-in duration-500">
      {/* Date Switcher */}
      <div className="flex items-center justify-between bg-white border-2 border-slate-100 rounded-3xl p-1.5 shadow-sm">
        <button 
          onClick={() => setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() - 1, 1))} 
          className="w-10 h-10 flex items-center justify-center hover:bg-slate-50 rounded-2xl transition-all active:scale-90"
        >
          <ChevronLeft className="w-5 h-5 text-slate-400" />
        </button>
        <div className="text-center">
          <span className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-900">
            {selectedDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </span>
        </div>
        <button 
          onClick={() => setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 1))} 
          className="w-10 h-10 flex items-center justify-center hover:bg-slate-50 rounded-2xl transition-all active:scale-90"
        >
          <ChevronRight className="w-5 h-5 text-slate-400" />
        </button>
      </div>

      {/* Hero Cards */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white border-2 border-slate-100 p-6 rounded-[2rem] shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Outflow</p>
          </div>
          <p className="text-xl font-black text-slate-900 tracking-tight">{stats.totalOutflow.toLocaleString()}đ</p>
        </div>
        <div className="bg-slate-900 p-6 rounded-[2rem] text-white shadow-xl shadow-slate-200">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Growth</p>
          </div>
          <p className="text-xl font-black tracking-tight">{stats.wealthBuilding.toLocaleString()}đ</p>
        </div>
      </div>

      {/* Donut Chart with Improved Label Association */}
      <div className="bg-white border-2 border-slate-100 rounded-[3rem] p-4 relative shadow-sm overflow-visible">
        <div className="flex items-center justify-between mb-2 px-4">
          <h3 className="text-[10px] font-black text-slate-900 uppercase tracking-[0.3em] flex items-center gap-2">
            <Target className="w-4 h-4 text-indigo-500" />
            Distribution
          </h3>
        </div>
        
        <div className="h-[360px] w-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart margin={{ top: 20, right: 80, bottom: 20, left: 80 }}>
              <PieComponent
                data={[{ value: 1 }]}
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={70}
                dataKey="value"
                stroke="none"
                fill="#F8FAFC"
                isAnimationActive={false}
              />
              <PieComponent
                data={stats.breakdown}
                cx="50%"
                cy="50%"
                innerRadius={53}
                outerRadius={73}
                paddingAngle={4}
                dataKey="value"
                stroke="#FFF"
                strokeWidth={3}
                cornerRadius={12}
                label={renderCustomizedLabel}
                labelLine={false}
                animationDuration={1000}
                onMouseEnter={(_: any, index: number) => setActiveIndex(index)}
                onMouseLeave={() => setActiveIndex(null)}
              >
                {stats.breakdown.map((entry, index) => (
                  <Cell 
                    key={`cell-${index}`} 
                    fill={CATEGORY_COLORS[entry.name] || '#E2E8F0'} 
                    className="transition-all duration-300 outline-none"
                    opacity={activeIndex === null || activeIndex === index ? 1 : 0.4}
                  />
                ))}
              </PieComponent>
            </PieChart>
          </ResponsiveContainer>
          
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
             <div className="bg-white w-20 h-20 rounded-full flex flex-col items-center justify-center text-center px-1 shadow-inner border border-slate-50">
               {activeIndex !== null && stats.breakdown[activeIndex].name !== 'Empty' ? (
                 <div className="animate-in zoom-in-95 duration-200">
                    <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest truncate max-w-[50px]">
                      {stats.breakdown[activeIndex].name}
                    </p>
                    <p className="text-[10px] font-black text-slate-900">
                      {stats.breakdown[activeIndex].value.toLocaleString()}
                    </p>
                 </div>
               ) : (
                 <div className="animate-in fade-in duration-300">
                    <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Total</p>
                    <p className="text-xs font-black text-slate-900 tracking-tighter">
                      {stats.totalOutflow.toLocaleString()}
                    </p>
                 </div>
               )}
             </div>
          </div>
        </div>
      </div>

      {/* Breakdown List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-2 mb-2">
           <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Channels Breakdown</h3>
           <Info className="w-3.5 h-3.5 text-slate-200" />
        </div>
        
        {stats.breakdown.filter(c => c.name !== 'Empty').map((cat, idx) => (
          <div 
            key={cat.name} 
            onMouseEnter={() => setActiveIndex(idx)}
            onMouseLeave={() => setActiveIndex(null)}
            className={`flex items-center justify-between p-5 bg-white border-2 rounded-3xl transition-all ${
              activeIndex === idx ? 'border-indigo-600 shadow-md' : 'border-slate-100'
            }`}
          >
            <div className="flex items-center gap-4">
              <div 
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white"
                style={{ backgroundColor: CATEGORY_COLORS[cat.name] }}
              >
                {getCategoryIcon(cat.name, "w-5 h-5")}
              </div>
              <div>
                <p className="text-sm font-black text-slate-900 leading-none mb-1">{cat.name}</p>
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                  {Math.round(cat.percent * 100)}% of month
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-[1000] text-slate-900 tracking-tight">{cat.value.toLocaleString()} đ</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Dashboard;
