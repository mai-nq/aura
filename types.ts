
export interface Expense {
  id: string;
  amount: number;
  category: string;
  description: string;
  date: string;
}

export type Category = 
  | 'Food' 
  | 'Shopping' 
  | 'Transport' 
  | 'Housing' 
  | 'Bills' 
  | 'Health' 
  | 'Entertainment' 
  | 'Education' 
  | 'Savings' 
  | 'Investment'
  | 'Children'
  | 'Family'
  | 'Other';

export interface Budget {
  category: string;
  limit: number;
}

export interface DashboardStats {
  totalSpent: number;
  categoryBreakdown: { name: string; value: number }[];
  dailySpend: { date: string; amount: number }[];
  budgetStatus: { category: string; spent: number; limit: number; percent: number }[];
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  isAudio?: boolean;
}
