
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Type, FunctionDeclaration } from '@google/genai';
import {
  Mic, Loader2, Check, X,
  Search, Sparkles, Square, ArrowUp, Receipt, Calendar,
  Volume2, Camera, MessageSquare, Trash2, Pencil
} from 'lucide-react';
import { encode, decode, decodeAudioData } from '../services/audioUtils';
import { CATEGORIES, CATEGORY_COLORS, SYSTEM_INSTRUCTION } from '../constants';
import { ChatMessage, Expense, Budget } from '../types';

type UndoableAction = {
  type: 'delete' | 'edit';
  expenseId: string;
  previousState: Expense;
  timestamp: number;
};

interface VoiceAssistantProps {
  expenses: Expense[];
  budgets: Budget[];
  onAddExpense: (amount: number, category: string, description: string, date?: string) => Expense;
  onUpdateExpense: (expense: Expense) => void;
  onDeleteExpense: (id: string) => void;
  onSetBudget: (amount: number, category: string) => void;
  onClose?: () => void;
}

const AI_SUGGESTIONS = [
  { text: "Log 50k coffee", icon: "☕", color: "bg-amber-50 border-amber-200 text-amber-700" },
  { text: "Food budget?", icon: "🍕", color: "bg-rose-50 border-rose-200 text-rose-700" },
  { text: "Today's summary", icon: "📊", color: "bg-blue-50 border-blue-200 text-blue-700" },
  { text: "Scan receipt", icon: "🧾", color: "bg-emerald-50 border-emerald-200 text-emerald-700" },
];

const VoiceAssistant: React.FC<VoiceAssistantProps> = ({ expenses, budgets, onAddExpense, onUpdateExpense, onDeleteExpense, onSetBudget, onClose }) => {
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [messages, setMessages] = useState<(ChatMessage & {
    expense?: Expense,
    grounding?: any[],
    imageUrl?: string,
    proposal?: any,
    isVoice?: boolean,
    timestamp?: string,
    editProposal?: {
      expense: Expense;
      updates: Partial<Expense>;
      searchCriteria: string;
    };
    deleteProposal?: {
      expense: Expense;
      searchCriteria: string;
    };
  })[]>(() => {
    const saved = localStorage.getItem('fino_chat_history');
    return saved ? JSON.parse(saved) : [];
  });
  const [currentTranscription, setCurrentTranscription] = useState('');
  const [currentModelResponse, setCurrentModelResponse] = useState('');
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [needsKey, setNeedsKey] = useState(false);
  const [lastAction, setLastAction] = useState<UndoableAction | null>(null);

  const [selectedImage, setSelectedImage] = useState<{ url: string; base64: string; mimeType: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const streamRef = useRef<MediaStream | null>(null);

  const financialContext = useMemo(() => {
    const now = new Date();
    const curMonth = now.getMonth();
    const curYear = now.getFullYear();
    const dayOfMonth = now.getDate();
    const daysInMonth = new Date(curYear, curMonth + 1, 0).getDate();
    const monthProgress = dayOfMonth / daysInMonth;

    const monthlyExpenses = expenses.filter(e => {
      const d = new Date(e.date);
      return d.getMonth() === curMonth && d.getFullYear() === curYear;
    });

    const totalSpent = monthlyExpenses.reduce((sum, e) => sum + e.amount, 0);
    const catSpent: Record<string, number> = {};
    monthlyExpenses.forEach(e => {
      catSpent[e.category] = (catSpent[e.category] || 0) + e.amount;
    });

    const budgetAnalysis = budgets.map(b => {
      const spent = catSpent[b.category] || 0;
      const remaining = b.limit - spent;
      const usagePercent = (spent / b.limit);
      const pacingRatio = usagePercent / monthProgress;
      const dailyBurn = dayOfMonth > 0 ? spent / dayOfMonth : 0;
      const runwayDays = dailyBurn > 0 ? Math.floor(remaining / dailyBurn) : 99;

      let status = 'HEALTHY';
      if (usagePercent > 1) status = 'BANKRUPT';
      else if (pacingRatio > 1.1) status = 'SPENDING_FAST';

      return `[${b.category}] Cap: ${b.limit.toLocaleString()}, Spent: ${spent.toLocaleString()} (${(usagePercent * 100).toFixed(0)}%). Remaining: ${remaining.toLocaleString()} VND. Status: ${status}. Runway: ${runwayDays} days.`;
    }).join('\n');

    return `
### USER FINANCIAL SNAPSHOT ###
DATE: ${now.toDateString()}
MONTH PROGRESS: ${(monthProgress * 100).toFixed(0)}%
TOTAL SPENT THIS MONTH: ${totalSpent.toLocaleString()} VND

BUDGET STATUS:
${budgetAnalysis || 'No budgets configured.'}
### END SNAPSHOT ###
`.trim();
  }, [expenses, budgets]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, currentTranscription, currentModelResponse, isTyping]);

  // Save messages to localStorage
  useEffect(() => {
    if (messages.length > 0) {
      // Only save last 50 messages to avoid localStorage limits
      const toSave = messages.slice(-50).map(m => ({
        ...m,
        // Don't save base64 images to localStorage (too large)
        imageUrl: m.imageUrl?.startsWith('data:') ? undefined : m.imageUrl
      }));
      localStorage.setItem('fino_chat_history', JSON.stringify(toSave));
    }
  }, [messages]);

  const clearChatHistory = () => {
    if (window.confirm('Clear all chat history?')) {
      setMessages([]);
      localStorage.removeItem('fino_chat_history');
    }
  };

  useEffect(() => {
    const checkKey = async () => {
      if (typeof (window as any).aistudio?.hasSelectedApiKey === 'function') {
        const hasKey = await (window as any).aistudio.hasSelectedApiKey();
        setNeedsKey(!hasKey);
      }
    };
    checkKey();
  }, []);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = (reader.result as string).split(',')[1];
      setSelectedImage({ url: reader.result as string, base64: base64String, mimeType: file.type });
    };
    reader.readAsDataURL(file);
  };

  const stopAssistant = useCallback(() => {
    setIsActive(false);
    setIsConnecting(false);
    setIsSpeaking(false);
    // Save any pending model response before stopping
    setCurrentModelResponse(prev => {
      if (prev.trim()) {
        setMessages(msgs => [...msgs, { role: 'model', text: prev.trim(), isVoice: true }]);
      }
      return '';
    });
    setCurrentTranscription('');
    if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
    for (const source of sourcesRef.current.values()) { try { source.stop(); } catch(e) {} }
    sourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const addExpenseTool: FunctionDeclaration = {
    name: 'add_expense',
    parameters: {
      type: Type.OBJECT,
      description: 'Log a new expense. Mandatory to assign a category.',
      properties: {
        amount: { type: Type.NUMBER },
        category: { type: Type.STRING },
        description: { type: Type.STRING },
        date: { type: Type.STRING }
      },
      required: ['amount', 'category', 'description']
    }
  };

  const getSpendingSummaryTool: FunctionDeclaration = {
    name: 'get_spending_summary',
    parameters: {
      type: Type.OBJECT,
      description: 'Get spending summary by category for a specific time period. Use this when user asks about spending patterns, top categories, or wants to analyze their expenses.',
      properties: {
        period: {
          type: Type.STRING,
          description: 'Time period: "today", "week", "month", "year", or "all"'
        }
      },
      required: ['period']
    }
  };

  const editExpenseTool: FunctionDeclaration = {
    name: 'edit_expense',
    parameters: {
      type: Type.OBJECT,
      description: 'Edit an existing expense. Use natural language to describe which expense to edit.',
      properties: {
        search_criteria: {
          type: Type.STRING,
          description: 'Description of which expense to edit (e.g., "the coffee expense from yesterday", "my last food expense", "the 50k transport")'
        },
        new_amount: { type: Type.NUMBER, description: 'New amount in VND (optional)' },
        new_category: { type: Type.STRING, description: 'New category (optional)' },
        new_description: { type: Type.STRING, description: 'New description (optional)' },
        new_date: { type: Type.STRING, description: 'New date YYYY-MM-DD (optional)' }
      },
      required: ['search_criteria']
    }
  };

  const deleteExpenseTool: FunctionDeclaration = {
    name: 'delete_expense',
    parameters: {
      type: Type.OBJECT,
      description: 'Delete an existing expense.',
      properties: {
        search_criteria: {
          type: Type.STRING,
          description: 'Description of which expense to delete (e.g., "my last expense", "the coffee from today")'
        }
      },
      required: ['search_criteria']
    }
  };

  const undoLastActionTool: FunctionDeclaration = {
    name: 'undo_last_action',
    parameters: {
      type: Type.OBJECT,
      description: 'Undo the most recent edit or delete action. Use when user says "undo", "revert", "bring it back".',
      properties: {}
    }
  };

  // Function to calculate spending summary
  const calculateSpendingSummary = (period: string) => {
    const now = new Date();
    let startDate: Date;

    switch (period) {
      case 'today':
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case 'week':
        startDate = new Date(now);
        startDate.setDate(now.getDate() - 7);
        break;
      case 'month':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case 'year':
        startDate = new Date(now.getFullYear(), 0, 1);
        break;
      default:
        startDate = new Date(0); // all time
    }

    const filteredExpenses = expenses.filter(e => new Date(e.date) >= startDate);
    const totalSpent = filteredExpenses.reduce((sum, e) => sum + e.amount, 0);

    // Group by category
    const byCategory: Record<string, { total: number; count: number; items: string[] }> = {};
    filteredExpenses.forEach(e => {
      if (!byCategory[e.category]) {
        byCategory[e.category] = { total: 0, count: 0, items: [] };
      }
      byCategory[e.category].total += e.amount;
      byCategory[e.category].count += 1;
      if (byCategory[e.category].items.length < 3) {
        byCategory[e.category].items.push(e.description || 'No description');
      }
    });

    // Sort by total spent (descending)
    const sortedCategories = Object.entries(byCategory)
      .sort(([,a], [,b]) => b.total - a.total)
      .map(([cat, data]) => ({
        category: cat,
        total: data.total,
        count: data.count,
        percentage: totalSpent > 0 ? ((data.total / totalSpent) * 100).toFixed(1) : '0',
        recentItems: data.items
      }));

    return {
      period,
      totalSpent,
      transactionCount: filteredExpenses.length,
      topCategory: sortedCategories[0] || null,
      categories: sortedCategories,
      startDate: startDate.toISOString().split('T')[0],
      endDate: now.toISOString().split('T')[0]
    };
  };

  const findExpensesByCriteria = (criteria: string): Expense[] => {
    const lowerCriteria = criteria.toLowerCase();
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    let filtered = [...expenses];

    // Filter by date keywords
    if (lowerCriteria.includes('today')) {
      filtered = filtered.filter(e => {
        const d = new Date(e.date);
        return d >= today;
      });
    } else if (lowerCriteria.includes('yesterday')) {
      filtered = filtered.filter(e => {
        const d = new Date(e.date);
        return d >= yesterday && d < today;
      });
    }

    // Filter by category
    const categoryMatch = CATEGORIES.find(c => lowerCriteria.includes(c.toLowerCase()));
    if (categoryMatch) {
      filtered = filtered.filter(e => e.category === categoryMatch);
    }

    // Filter by description keywords
    const words = lowerCriteria.split(' ').filter(w =>
      w.length > 2 &&
      !['the', 'from', 'last', 'recent', 'my', 'expense'].includes(w)
    );
    if (words.length > 0) {
      filtered = filtered.filter(e => {
        const desc = (e.description || '').toLowerCase();
        return words.some(w => desc.includes(w));
      });
    }

    // Filter by amount (e.g., "50k", "50000")
    const amountMatch = lowerCriteria.match(/(\d+)k?\s*(đ|vnd)?/i);
    if (amountMatch) {
      const searchAmt = parseInt(amountMatch[1]) * (lowerCriteria.includes('k') ? 1000 : 1);
      filtered = filtered.filter(e => Math.abs(e.amount - searchAmt) < searchAmt * 0.15);
    }

    // Sort by date descending (most recent first)
    filtered.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // If "last" or "recent", return only the first match
    if (lowerCriteria.includes('last') || lowerCriteria.includes('recent')) {
      return filtered.slice(0, 1);
    }

    return filtered;
  };

  const allTools = [addExpenseTool, getSpendingSummaryTool, editExpenseTool, deleteExpenseTool, undoLastActionTool];

  const handleConfirmProposal = (proposal: any, msgIndex: number) => {
    const { amount, category, description, date } = proposal;
    const newExp = onAddExpense(amount, category, description, date);
    setMessages(prev => prev.map((m, i) => i === msgIndex ? { ...m, expense: newExp, proposal: null } : m));
  };

  const handleDismissProposal = (msgIndex: number) => {
    setMessages(prev => prev.map((m, i) => i === msgIndex ? { ...m, proposal: null } : m));
  };

  const handleConfirmEdit = (editProposal: { expense: Expense; updates: Partial<Expense> }, msgIndex: number) => {
    // Save to undo stack
    setLastAction({
      type: 'edit',
      expenseId: editProposal.expense.id,
      previousState: { ...editProposal.expense },
      timestamp: Date.now()
    });

    // Apply the update
    onUpdateExpense({ ...editProposal.expense, ...editProposal.updates });

    // Update message to show completed
    setMessages(prev => prev.map((m, i) =>
      i === msgIndex ? { ...m, editProposal: undefined, text: `Updated expense: ${editProposal.expense.description || editProposal.expense.category}` } : m
    ));
  };

  const handleDismissEdit = (msgIndex: number) => {
    setMessages(prev => prev.map((m, i) => i === msgIndex ? { ...m, editProposal: undefined } : m));
  };

  const handleConfirmDelete = (deleteProposal: { expense: Expense }, msgIndex: number) => {
    // Save to undo stack
    setLastAction({
      type: 'delete',
      expenseId: deleteProposal.expense.id,
      previousState: { ...deleteProposal.expense },
      timestamp: Date.now()
    });

    // Delete the expense
    onDeleteExpense(deleteProposal.expense.id);

    // Update message to show completed
    setMessages(prev => prev.map((m, i) =>
      i === msgIndex ? { ...m, deleteProposal: undefined, text: `Deleted expense: ${deleteProposal.expense.description || deleteProposal.expense.category}` } : m
    ));
  };

  const handleDismissDelete = (msgIndex: number) => {
    setMessages(prev => prev.map((m, i) => i === msgIndex ? { ...m, deleteProposal: undefined } : m));
  };

  const handleUndo = (): string => {
    if (!lastAction) {
      return "Nothing to undo.";
    }

    if (lastAction.type === 'delete') {
      // Restore the deleted expense
      onAddExpense(
        lastAction.previousState.amount,
        lastAction.previousState.category,
        lastAction.previousState.description,
        lastAction.previousState.date
      );
      setLastAction(null);
      return `Restored expense: ${lastAction.previousState.description || lastAction.previousState.category} (${lastAction.previousState.amount.toLocaleString()} đ)`;
    } else if (lastAction.type === 'edit') {
      // Revert to previous state
      onUpdateExpense(lastAction.previousState);
      setLastAction(null);
      return `Reverted expense to: ${lastAction.previousState.description || lastAction.previousState.category} (${lastAction.previousState.amount.toLocaleString()} đ)`;
    }

    return "Nothing to undo.";
  };

  const startAssistant = async () => {
    if (needsKey) {
        if (typeof (window as any).aistudio?.openSelectKey === 'function') {
          await (window as any).aistudio.openSelectKey();
          setNeedsKey(false);
        }
        return;
    }
    if (isActive) { stopAssistant(); return; }
    try {
      setIsConnecting(true);
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      audioContextRef.current = outputCtx;

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            setIsConnecting(false);
            setIsActive(true);
            const source = inputCtx.createMediaStreamSource(stream);
            const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const int16 = new Int16Array(inputData.length);
              for (let i = 0; i < inputData.length; i++) int16[i] = inputData[i] * 32768;
              sessionPromise.then(session => session.sendRealtimeInput({ media: { data: encode(new Uint8Array(int16.buffer)), mimeType: 'audio/pcm;rate=16000' } }));
            };
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputCtx.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Accumulate user's speech transcription
            if (message.serverContent?.inputTranscription) {
              setCurrentTranscription(prev => prev + message.serverContent!.inputTranscription!.text);
            }
            // Accumulate model's speech transcription (don't save to messages yet)
            if (message.serverContent?.outputTranscription) {
              const text = message.serverContent.outputTranscription.text;
              setIsSpeaking(true);
              setCurrentModelResponse(prev => prev + text);
            }
            const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio) {
              setIsSpeaking(true);
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
              const audioBuffer = await decodeAudioData(decode(base64Audio), outputCtx, 24000, 1);
              const source = outputCtx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputCtx.destination);
              source.start(nextStartTimeRef.current);
              source.onended = () => setIsSpeaking(false);
              nextStartTimeRef.current += audioBuffer.duration;
              sourcesRef.current.add(source);
            }
            if (message.toolCall) {
              for (const fc of message.toolCall.functionCalls) {
                if (fc.name === 'add_expense') {
                  const proposal = fc.args;
                  sessionPromise.then(session => session.sendToolResponse({ functionResponses: { id: fc.id, name: fc.name, response: { result: "Awaiting user confirmation" } } }));
                  setMessages(prev => [...prev, { role: 'model', text: "I've detected an expense. Please confirm:", proposal, isVoice: true }]);
                } else if (fc.name === 'get_spending_summary') {
                  const period = (fc.args as any)?.period || 'week';
                  const summary = calculateSpendingSummary(period);
                  sessionPromise.then(session => session.sendToolResponse({
                    functionResponses: {
                      id: fc.id,
                      name: fc.name,
                      response: { result: JSON.stringify(summary) }
                    }
                  }));
                } else if (fc.name === 'edit_expense') {
                  const args = fc.args as any;
                  const matches = findExpensesByCriteria(args.search_criteria);
                  if (matches.length === 0) {
                    sessionPromise.then(session => session.sendToolResponse({
                      functionResponses: { id: fc.id, name: fc.name, response: { result: `No expense found matching "${args.search_criteria}"` } }
                    }));
                  } else if (matches.length > 1) {
                    sessionPromise.then(session => session.sendToolResponse({
                      functionResponses: { id: fc.id, name: fc.name, response: { result: `Multiple expenses found. Please be more specific.` } }
                    }));
                  } else {
                    const expense = matches[0];
                    const updates: Partial<Expense> = {};
                    if (args.new_amount !== undefined) updates.amount = args.new_amount;
                    if (args.new_category) updates.category = args.new_category;
                    if (args.new_description) updates.description = args.new_description;
                    if (args.new_date) updates.date = args.new_date;
                    sessionPromise.then(session => session.sendToolResponse({
                      functionResponses: { id: fc.id, name: fc.name, response: { result: "Awaiting user confirmation" } }
                    }));
                    setMessages(prev => [...prev, {
                      role: 'model',
                      text: "I found the expense. Please confirm the edit:",
                      editProposal: { expense, updates, searchCriteria: args.search_criteria },
                      isVoice: true
                    }]);
                  }
                } else if (fc.name === 'delete_expense') {
                  const args = fc.args as any;
                  const matches = findExpensesByCriteria(args.search_criteria);
                  if (matches.length === 0) {
                    sessionPromise.then(session => session.sendToolResponse({
                      functionResponses: { id: fc.id, name: fc.name, response: { result: `No expense found matching "${args.search_criteria}"` } }
                    }));
                  } else if (matches.length > 1) {
                    sessionPromise.then(session => session.sendToolResponse({
                      functionResponses: { id: fc.id, name: fc.name, response: { result: `Multiple expenses found. Please be more specific.` } }
                    }));
                  } else {
                    const expense = matches[0];
                    sessionPromise.then(session => session.sendToolResponse({
                      functionResponses: { id: fc.id, name: fc.name, response: { result: "Awaiting user confirmation" } }
                    }));
                    setMessages(prev => [...prev, {
                      role: 'model',
                      text: "I found the expense. Please confirm deletion:",
                      deleteProposal: { expense, searchCriteria: args.search_criteria },
                      isVoice: true
                    }]);
                  }
                } else if (fc.name === 'undo_last_action') {
                  const result = handleUndo();
                  sessionPromise.then(session => session.sendToolResponse({
                    functionResponses: { id: fc.id, name: fc.name, response: { result } }
                  }));
                  setMessages(prev => [...prev, { role: 'model', text: result, isVoice: true }]);
                }
              }
            }
            // When turn completes, save accumulated messages
            if (message.serverContent?.turnComplete) {
              // Save user's transcription if any
              if (currentTranscription) {
                setMessages(prev => [...prev, { role: 'user', text: currentTranscription.trim(), isVoice: true }]);
                setCurrentTranscription('');
              }
              // Save model's response if any (and no tool was called that already added a message)
              setCurrentModelResponse(prev => {
                if (prev.trim()) {
                  setMessages(msgs => {
                    // Don't add if last message was already a model message with proposal/edit/delete
                    const last = msgs[msgs.length - 1];
                    if (last?.role === 'model' && (last.proposal || last.editProposal || last.deleteProposal)) {
                      return msgs;
                    }
                    return [...msgs, { role: 'model', text: prev.trim(), isVoice: true }];
                  });
                }
                return '';
              });
            }
          },
          onerror: stopAssistant,
          onclose: stopAssistant
        },
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: `${SYSTEM_INSTRUCTION}\n\nUSER DATA:\n${financialContext}`,
          tools: [{ functionDeclarations: allTools }],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } } },
          inputAudioTranscription: {}, outputAudioTranscription: {}
        }
      });
    } catch (err) { setIsConnecting(false); }
  };

  const handleTextSubmit = async (text: string) => {
    if (!text.trim() && !selectedImage) return;
    const userMsg: any = { role: 'user', text: text || (selectedImage ? "Scan this receipt" : "Analysis requested"), isVoice: false };
    if (selectedImage) userMsg.imageUrl = selectedImage.url;
    setMessages(prev => [...prev, userMsg]);

    const currentImage = selectedImage;
    setInputText('');
    setSelectedImage(null);
    setIsTyping(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const promptText = currentImage && !text.trim()
        ? `Examine this image. If it's a receipt, extract Merchant, Total, Date, and Category. Use add_expense tool to propose a log.\n\n${financialContext}`
        : `QUERY: ${text}\n\n${financialContext}`;

      const parts: any[] = [{ text: promptText }];
      if (currentImage) parts.push({ inlineData: { data: currentImage.base64, mimeType: currentImage.mimeType } });

      const res = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: { parts },
        config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            tools: [{ functionDeclarations: allTools }]
        }
      });

      const grounding = res.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const modelText = res.text || "Done.";

      let finalProposal: any = null;
      let summaryResponse: string | null = null;

      if (res.functionCalls) {
        const addExpCall = res.functionCalls.find(fc => fc.name === 'add_expense');
        if (addExpCall) finalProposal = addExpCall.args;

        const summaryCall = res.functionCalls.find(fc => fc.name === 'get_spending_summary');
        if (summaryCall) {
          const period = (summaryCall.args as any)?.period || 'week';
          const summary = calculateSpendingSummary(period);

          // Format summary for display
          const top = summary.topCategory;
          const periodLabel = period === 'week' ? 'this week' : period === 'month' ? 'this month' : period === 'today' ? 'today' : period === 'year' ? 'this year' : 'all time';

          if (summary.transactionCount === 0) {
            summaryResponse = `You have no expenses recorded ${periodLabel}.`;
          } else {
            const categoryBreakdown = summary.categories.slice(0, 5).map(c =>
              `• **${c.category}**: ${c.total.toLocaleString()} đ (${c.percentage}%, ${c.count} transactions)`
            ).join('\n');

            summaryResponse = `📊 **Spending Summary (${periodLabel})**\n\n` +
              `**Total spent**: ${summary.totalSpent.toLocaleString()} đ\n` +
              `**Transactions**: ${summary.transactionCount}\n\n` +
              `**Top category**: ${top?.category || 'N/A'} with ${top?.total.toLocaleString() || 0} đ (${top?.percentage || 0}%)\n\n` +
              `**Breakdown by category:**\n${categoryBreakdown}`;
          }
        }

        const editCall = res.functionCalls.find(fc => fc.name === 'edit_expense');
        if (editCall) {
          const args = editCall.args as any;
          const matches = findExpensesByCriteria(args.search_criteria);

          if (matches.length === 0) {
            setMessages(prev => [...prev, {
              role: 'model',
              text: `I couldn't find any expense matching "${args.search_criteria}". Try being more specific about the date, category, or description.`
            }]);
          } else if (matches.length > 1) {
            const list = matches.slice(0, 3).map(e =>
              `• ${e.category}: ${e.amount.toLocaleString()} đ - ${e.description || 'No description'} (${new Date(e.date).toLocaleDateString()})`
            ).join('\n');
            setMessages(prev => [...prev, {
              role: 'model',
              text: `I found multiple expenses matching that criteria:\n\n${list}\n\nPlease be more specific.`
            }]);
          } else {
            const expense = matches[0];
            const updates: Partial<Expense> = {};
            if (args.new_amount !== undefined) updates.amount = args.new_amount;
            if (args.new_category) updates.category = args.new_category;
            if (args.new_description) updates.description = args.new_description;
            if (args.new_date) updates.date = args.new_date;

            setMessages(prev => [...prev, {
              role: 'model',
              text: "I found the expense. Please confirm the edit:",
              editProposal: { expense, updates, searchCriteria: args.search_criteria }
            }]);
          }
          setIsTyping(false);
          return;
        }

        const deleteCall = res.functionCalls.find(fc => fc.name === 'delete_expense');
        if (deleteCall) {
          const args = deleteCall.args as any;
          const matches = findExpensesByCriteria(args.search_criteria);

          if (matches.length === 0) {
            setMessages(prev => [...prev, {
              role: 'model',
              text: `I couldn't find any expense matching "${args.search_criteria}". Try being more specific.`
            }]);
          } else if (matches.length > 1) {
            const list = matches.slice(0, 3).map(e =>
              `• ${e.category}: ${e.amount.toLocaleString()} đ - ${e.description || 'No description'} (${new Date(e.date).toLocaleDateString()})`
            ).join('\n');
            setMessages(prev => [...prev, {
              role: 'model',
              text: `I found multiple expenses matching that criteria:\n\n${list}\n\nPlease be more specific about which one to delete.`
            }]);
          } else {
            const expense = matches[0];
            setMessages(prev => [...prev, {
              role: 'model',
              text: "I found the expense. Please confirm deletion:",
              deleteProposal: { expense, searchCriteria: args.search_criteria }
            }]);
          }
          setIsTyping(false);
          return;
        }

        const undoCall = res.functionCalls.find(fc => fc.name === 'undo_last_action');
        if (undoCall) {
          const result = handleUndo();
          setMessages(prev => [...prev, {
            role: 'model',
            text: result
          }]);
          setIsTyping(false);
          return;
        }
      }

      setMessages(prev => [...prev, {
        role: 'model',
        text: summaryResponse || modelText,
        grounding,
        proposal: finalProposal
      }]);

    } catch (e) {
      console.error('Fino AI Error:', e);
      setMessages(prev => [...prev, { role: 'model', text: `Sorry, I ran into an error: ${e instanceof Error ? e.message : 'Unknown error'}` }]);
    } finally {
      setIsTyping(false);
    }
  };

  const formatTime = (date: Date = new Date()) => {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  };

  return (
    <div className="flex flex-col bg-white font-sans overflow-hidden relative" style={{ height: 'calc(100vh - 112px)' }}>
      {/* Sticky Chat Header */}
      {messages.length > 0 && (
        <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-100 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-gradient-to-br from-indigo-500 to-violet-500 rounded-lg flex items-center justify-center">
              <Sparkles className="w-3 h-3 text-white" />
            </div>
            <span className="text-sm font-bold text-slate-700">{messages.length} message{messages.length !== 1 ? 's' : ''}</span>
          </div>
          <button
            onClick={clearChatHistory}
            className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl transition-all active:scale-95"
          >
            <Trash2 className="w-4 h-4" />
            Clear All
          </button>
        </div>
      )}

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 scrollbar-hide min-h-0">

        {/* Empty State - Premium Design */}
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center select-none animate-fade-in px-6">
            {/* Floating orb with glow */}
            <div className="relative mb-8">
              <div className="absolute inset-0 w-28 h-28 bg-gradient-to-br from-indigo-400/30 to-violet-400/30 rounded-full blur-2xl" />
              <div className="relative w-24 h-24 bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-600 rounded-[2rem] flex items-center justify-center shadow-2xl shadow-indigo-500/30 animate-pulse-glow">
                <div className="absolute inset-1 bg-gradient-to-br from-white/20 to-transparent rounded-[1.7rem]" />
                <Sparkles className="w-11 h-11 text-white drop-shadow-lg" />
              </div>
            </div>

            <h2 className="text-2xl font-black text-slate-900 tracking-tight mb-1">Hey, I'm Fino</h2>
            <p className="text-sm text-slate-400 font-medium mb-10">Your personal finance companion</p>

            {/* Feature cards - Horizontal scroll */}
            <div className="w-full overflow-x-auto scrollbar-hide -mx-6 px-6">
              <div className="flex gap-3 w-max pb-2">
                {/* Voice card */}
                <div className="w-44 p-4 bg-gradient-to-br from-indigo-50 to-violet-50 rounded-3xl border border-indigo-100/50 shrink-0">
                  <div className="w-11 h-11 bg-white rounded-2xl flex items-center justify-center shadow-sm shadow-indigo-100 mb-3">
                    <Mic className="w-5 h-5 text-indigo-600" />
                  </div>
                  <p className="text-sm font-bold text-slate-800 mb-0.5">Voice Commands</p>
                  <p className="text-xs text-slate-500 leading-relaxed">"Log 50k for coffee"</p>
                </div>

                {/* Camera card */}
                <div className="w-44 p-4 bg-gradient-to-br from-emerald-50 to-teal-50 rounded-3xl border border-emerald-100/50 shrink-0">
                  <div className="w-11 h-11 bg-white rounded-2xl flex items-center justify-center shadow-sm shadow-emerald-100 mb-3">
                    <Camera className="w-5 h-5 text-emerald-600" />
                  </div>
                  <p className="text-sm font-bold text-slate-800 mb-0.5">Scan Receipts</p>
                  <p className="text-xs text-slate-500 leading-relaxed">Auto-extract expenses</p>
                </div>

                {/* Chat card */}
                <div className="w-44 p-4 bg-gradient-to-br from-amber-50 to-orange-50 rounded-3xl border border-amber-100/50 shrink-0">
                  <div className="w-11 h-11 bg-white rounded-2xl flex items-center justify-center shadow-sm shadow-amber-100 mb-3">
                    <MessageSquare className="w-5 h-5 text-amber-600" />
                  </div>
                  <p className="text-sm font-bold text-slate-800 mb-0.5">Smart Insights</p>
                  <p className="text-xs text-slate-500 leading-relaxed">"How's my budget?"</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Messages */}
        {messages.map((msg, i) => (
          <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} animate-fade-in`}>

            {/* User Message */}
            {msg.role === 'user' && (
              <div className="max-w-[85%]">
                {msg.imageUrl && (
                  <div className="mb-2 w-52 aspect-[4/3] rounded-3xl overflow-hidden border-2 border-slate-100 shadow-lg">
                    <img src={msg.imageUrl} alt="Attached" className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="bg-gradient-to-br from-slate-800 to-slate-900 text-white rounded-3xl rounded-br-lg px-5 py-3.5 shadow-lg shadow-slate-900/10">
                  <p className="text-sm font-medium leading-relaxed">{msg.text}</p>
                  {msg.isVoice && (
                    <div className="flex items-center gap-1.5 mt-2 pt-2 border-t border-white/10">
                      <div className="w-4 h-4 bg-indigo-500 rounded-full flex items-center justify-center">
                        <Mic className="w-2.5 h-2.5 text-white" />
                      </div>
                      <span className="text-xs text-white/60 font-medium">Voice message</span>
                    </div>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 mr-2 font-medium">{formatTime()}</p>
              </div>
            )}

            {/* AI Message */}
            {msg.role === 'model' && (
              <div className="max-w-[90%] flex gap-3">
                <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-500 rounded-xl flex items-center justify-center shrink-0 mt-0.5 shadow-lg shadow-indigo-500/20">
                  <Sparkles className="w-4 h-4 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="bg-white text-slate-700 rounded-3xl rounded-tl-lg px-5 py-3.5 border border-slate-100 shadow-sm">
                    <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap">{msg.text}</p>

                    {/* Grounding links */}
                    {msg.grounding && msg.grounding.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-2">Sources</p>
                        {msg.grounding.map((chunk, idx) => chunk.web && (
                          <a key={idx} href={chunk.web.uri} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 p-2.5 bg-slate-50 rounded-xl hover:bg-indigo-50 hover:border-indigo-200 border border-transparent transition-all group">
                            <div className="w-6 h-6 bg-white rounded-lg flex items-center justify-center shadow-sm border border-slate-100 group-hover:border-indigo-200 transition-colors">
                              <Search className="w-3 h-3 text-slate-400 group-hover:text-indigo-500 transition-colors" />
                            </div>
                            <span className="text-xs font-medium text-slate-600 truncate group-hover:text-indigo-600 transition-colors">{chunk.web.title}</span>
                          </a>
                        ))}
                      </div>
                    )}

                    {/* Saved expense confirmation */}
                    {msg.expense && (
                      <div className="mt-3 p-3.5 bg-gradient-to-br from-emerald-50 to-teal-50 rounded-2xl border border-emerald-100 flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-500 rounded-xl text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
                          <Check className="w-5 h-5" strokeWidth={3} />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-emerald-600 uppercase tracking-wide">Expense Saved</p>
                          <p className="text-base font-black text-emerald-700">{msg.expense.amount.toLocaleString()} đ</p>
                        </div>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 ml-2 font-medium">{formatTime()}</p>
                </div>
              </div>
            )}

            {/* Proposal Card - Premium Design */}
            {msg.proposal && (
              <div className="mt-3 ml-11 w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-xl shadow-slate-200/50 border border-slate-100 animate-scale-in">
                {/* Header with gradient */}
                <div className="bg-gradient-to-r from-slate-800 via-slate-900 to-slate-800 px-5 py-4 text-white">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 bg-white/10 rounded-xl flex items-center justify-center backdrop-blur-sm">
                        <Receipt className="w-4 h-4 text-indigo-300" />
                      </div>
                      <span className="text-sm font-bold">New Expense</span>
                    </div>
                    <button onClick={() => handleDismissProposal(i)} className="w-8 h-8 flex items-center justify-center hover:bg-white/10 rounded-xl transition-colors">
                      <X className="w-4 h-4 text-white/60" />
                    </button>
                  </div>
                </div>

                <div className="p-5 space-y-5">
                  {/* Amount - Hero */}
                  <div className="text-center py-3">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Amount</p>
                    <p className="text-3xl font-black text-slate-900">{msg.proposal.amount?.toLocaleString()} <span className="text-lg text-slate-400">đ</span></p>
                  </div>

                  {/* Details grid */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 bg-slate-50 rounded-2xl">
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1.5">Description</p>
                      <p className="text-sm font-bold text-slate-800 truncate">{msg.proposal.description}</p>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-2xl">
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1.5">Category</p>
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full shadow-sm" style={{ backgroundColor: CATEGORY_COLORS[msg.proposal.category] || '#94A3B8' }} />
                        <span className="text-sm font-bold text-slate-800">{msg.proposal.category}</span>
                      </div>
                    </div>
                  </div>

                  {msg.proposal.date && (
                    <div className="flex items-center gap-2 text-slate-500 justify-center">
                      <Calendar className="w-4 h-4" />
                      <span className="text-sm font-medium">{new Date(msg.proposal.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                    </div>
                  )}

                  {/* Action buttons */}
                  <div className="flex gap-2.5 pt-2">
                    <button
                      onClick={() => handleDismissProposal(i)}
                      className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-3.5 rounded-2xl transition-all active:scale-95 text-sm btn-tap"
                    >
                      Dismiss
                    </button>
                    <button
                      onClick={() => handleConfirmProposal(msg.proposal, i)}
                      className="flex-[2] bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-bold py-3.5 rounded-2xl shadow-lg shadow-indigo-500/30 transition-all active:scale-95 flex items-center justify-center gap-2 text-sm btn-tap"
                    >
                      <Check className="w-4 h-4" />
                      Confirm
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Edit Proposal Card */}
            {msg.editProposal && (
              <div className="mt-3 ml-11 w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-xl shadow-slate-200/50 border border-slate-100 animate-scale-in">
                {/* Header with gradient */}
                <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 px-5 py-4 text-white">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 bg-white/10 rounded-xl flex items-center justify-center backdrop-blur-sm">
                        <Pencil className="w-4 h-4 text-amber-100" />
                      </div>
                      <span className="text-sm font-bold">Edit Expense</span>
                    </div>
                    <button onClick={() => handleDismissEdit(i)} className="w-8 h-8 flex items-center justify-center hover:bg-white/10 rounded-xl transition-colors">
                      <X className="w-4 h-4 text-white/60" />
                    </button>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  {/* Current vs New comparison */}
                  <div className="space-y-3">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Changes</p>

                    {/* Amount change */}
                    {msg.editProposal.updates.amount !== undefined && (
                      <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                        <span className="text-xs font-medium text-slate-500">Amount</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-slate-400 line-through">{msg.editProposal.expense.amount.toLocaleString()} đ</span>
                          <span className="text-sm font-bold text-amber-600">{msg.editProposal.updates.amount.toLocaleString()} đ</span>
                        </div>
                      </div>
                    )}

                    {/* Category change */}
                    {msg.editProposal.updates.category && (
                      <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                        <span className="text-xs font-medium text-slate-500">Category</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-slate-400 line-through">{msg.editProposal.expense.category}</span>
                          <span className="text-sm font-bold text-amber-600">{msg.editProposal.updates.category}</span>
                        </div>
                      </div>
                    )}

                    {/* Description change */}
                    {msg.editProposal.updates.description && (
                      <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                        <span className="text-xs font-medium text-slate-500">Description</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-slate-400 line-through truncate max-w-[80px]">{msg.editProposal.expense.description}</span>
                          <span className="text-sm font-bold text-amber-600 truncate max-w-[80px]">{msg.editProposal.updates.description}</span>
                        </div>
                      </div>
                    )}

                    {/* Date change */}
                    {msg.editProposal.updates.date && (
                      <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                        <span className="text-xs font-medium text-slate-500">Date</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-slate-400 line-through">{new Date(msg.editProposal.expense.date).toLocaleDateString()}</span>
                          <span className="text-sm font-bold text-amber-600">{new Date(msg.editProposal.updates.date).toLocaleDateString()}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action buttons */}
                  <div className="flex gap-2.5 pt-2">
                    <button
                      onClick={() => handleDismissEdit(i)}
                      className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-3.5 rounded-2xl transition-all active:scale-95 text-sm btn-tap"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleConfirmEdit(msg.editProposal!, i)}
                      className="flex-[2] bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold py-3.5 rounded-2xl shadow-lg shadow-amber-500/30 transition-all active:scale-95 flex items-center justify-center gap-2 text-sm btn-tap"
                    >
                      <Check className="w-4 h-4" />
                      Apply Changes
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Delete Proposal Card */}
            {msg.deleteProposal && (
              <div className="mt-3 ml-11 w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-xl shadow-slate-200/50 border border-slate-100 animate-scale-in">
                {/* Header with gradient */}
                <div className="bg-gradient-to-r from-rose-500 via-red-500 to-rose-500 px-5 py-4 text-white">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 bg-white/10 rounded-xl flex items-center justify-center backdrop-blur-sm">
                        <Trash2 className="w-4 h-4 text-rose-100" />
                      </div>
                      <span className="text-sm font-bold">Delete Expense</span>
                    </div>
                    <button onClick={() => handleDismissDelete(i)} className="w-8 h-8 flex items-center justify-center hover:bg-white/10 rounded-xl transition-colors">
                      <X className="w-4 h-4 text-white/60" />
                    </button>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  {/* Expense to delete */}
                  <div className="space-y-3">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Expense to Delete</p>

                    <div className="p-4 bg-rose-50 rounded-2xl border border-rose-100">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[msg.deleteProposal.expense.category] || '#94A3B8' }} />
                          <span className="text-sm font-bold text-slate-700">{msg.deleteProposal.expense.category}</span>
                        </div>
                        <span className="text-lg font-black text-rose-600">{msg.deleteProposal.expense.amount.toLocaleString()} đ</span>
                      </div>
                      <p className="text-sm text-slate-600">{msg.deleteProposal.expense.description || 'No description'}</p>
                      <p className="text-xs text-slate-400 mt-2 flex items-center gap-1.5">
                        <Calendar className="w-3 h-3" />
                        {new Date(msg.deleteProposal.expense.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                      </p>
                    </div>

                    <p className="text-xs text-rose-500 font-medium text-center">This action can be undone by saying "undo"</p>
                  </div>

                  {/* Action buttons */}
                  <div className="flex gap-2.5 pt-2">
                    <button
                      onClick={() => handleDismissDelete(i)}
                      className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-3.5 rounded-2xl transition-all active:scale-95 text-sm btn-tap"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleConfirmDelete(msg.deleteProposal!, i)}
                      className="flex-[2] bg-gradient-to-r from-rose-500 to-red-500 hover:from-rose-600 hover:to-red-600 text-white font-bold py-3.5 rounded-2xl shadow-lg shadow-rose-500/30 transition-all active:scale-95 flex items-center justify-center gap-2 text-sm btn-tap"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}

        {/* Live user transcription preview (shows what user is saying) */}
        {currentTranscription && isActive && (
          <div className="flex flex-col items-end animate-fade-in">
            <div className="max-w-[85%]">
              <div className="bg-gradient-to-br from-indigo-500 to-violet-600 text-white rounded-3xl rounded-br-lg px-5 py-3.5 shadow-lg shadow-indigo-500/20">
                <p className="text-sm font-medium leading-relaxed">{currentTranscription}</p>
              </div>
              <p className="text-xs text-indigo-400 mt-1.5 mr-2 font-medium flex items-center justify-end gap-1">
                <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-pulse" />
                Listening...
              </p>
            </div>
          </div>
        )}

        {/* Live voice response preview (shows current model response being accumulated) */}
        {currentModelResponse && isActive && (
          <div className="flex gap-3 items-start animate-fade-in">
            <div className="w-8 h-8 bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 rounded-xl flex items-center justify-center shadow-lg shadow-violet-500/20">
              <Volume2 className="w-4 h-4 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="bg-violet-50 text-slate-700 rounded-3xl rounded-tl-lg px-5 py-3.5 border border-violet-100 shadow-sm">
                <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap">{currentModelResponse}</p>
              </div>
              <p className="text-xs text-violet-400 mt-1.5 ml-2 font-medium flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-pulse" />
                Speaking...
              </p>
            </div>
          </div>
        )}

        {/* Typing indicator */}
        {isTyping && (
          <div className="flex gap-3 items-start animate-fade-in">
            <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-500 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="bg-white rounded-3xl rounded-tl-lg px-5 py-4 border border-slate-100 shadow-sm">
              <div className="flex gap-1.5 items-center">
                <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 animate-bounce" style={{ animationDelay: '0s' }} />
                <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 animate-bounce" style={{ animationDelay: '0.15s' }} />
                <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 animate-bounce" style={{ animationDelay: '0.3s' }} />
              </div>
            </div>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Input Section - Premium Design */}
      <div className="bg-gradient-to-t from-white via-white to-white/95 border-t border-slate-100/50 px-4 pt-4 pb-6 shrink-0 relative z-40">

        {/* Suggestion chips - Colorful */}
        {messages.length === 0 && !selectedImage && !inputText && (
          <div className="flex gap-2 overflow-x-auto scrollbar-hide mb-4 -mx-4 px-4 pb-1">
            {AI_SUGGESTIONS.map((s, idx) => (
              <button
                key={idx}
                onClick={() => handleTextSubmit(s.text)}
                className={`whitespace-nowrap px-4 py-2.5 rounded-2xl text-sm font-semibold active:scale-95 transition-all btn-tap flex items-center gap-2 border ${s.color}`}
              >
                <span className="text-base">{s.icon}</span>
                <span>{s.text}</span>
              </button>
            ))}
          </div>
        )}

        {/* Selected image preview */}
        {selectedImage && (
          <div className="mb-4 flex items-center gap-4 p-3 bg-gradient-to-r from-indigo-50 to-violet-50 rounded-2xl border border-indigo-100/50 animate-scale-in">
            <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-white shadow-lg shrink-0">
              <img src={selectedImage.url} alt="To scan" className="w-full h-full object-cover" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-bold text-slate-800">Receipt attached</p>
              <p className="text-xs text-slate-500 mt-0.5">Ready to scan & extract</p>
            </div>
            <button onClick={() => setSelectedImage(null)} className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all btn-tap">
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Input bar - Glass effect */}
        <div className="flex items-center gap-2 bg-slate-50/80 backdrop-blur-sm border border-slate-200/50 rounded-2xl p-2 focus-within:bg-white focus-within:border-indigo-300 focus-within:shadow-lg focus-within:shadow-indigo-100/50 transition-all">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImageSelect}
            accept="image/*"
            className="hidden"
          />

          {/* Camera/Attach button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-11 h-11 flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-all bg-white rounded-xl shadow-sm border border-slate-100 btn-tap"
          >
            <Camera className="w-5 h-5" />
          </button>

          <input
            type="text"
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            placeholder="Message Fino..."
            className="flex-1 bg-transparent border-none outline-none text-sm font-medium py-2.5 placeholder:text-slate-400 w-full mx-1"
            onKeyDown={e => e.key === 'Enter' && handleTextSubmit(inputText)}
          />

          {/* Send / Mic button */}
          {(inputText.trim() || selectedImage) ? (
            <button
              onClick={() => handleTextSubmit(inputText)}
              className="w-11 h-11 bg-gradient-to-br from-indigo-600 to-violet-600 text-white rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/30 active:scale-90 transition-all shrink-0 btn-tap hover:shadow-indigo-500/40"
            >
              <ArrowUp className="w-5 h-5" strokeWidth={2.5} />
            </button>
          ) : (
            <button
              onClick={startAssistant}
              className={`w-11 h-11 rounded-xl flex items-center justify-center shadow-lg active:scale-90 transition-all shrink-0 btn-tap ${
                isActive
                  ? 'bg-gradient-to-br from-rose-500 to-pink-500 text-white shadow-rose-500/30 animate-pulse'
                  : 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-indigo-500/30 hover:shadow-indigo-500/40'
              }`}
            >
              {isConnecting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Mic className="w-5 h-5" />}
            </button>
          )}
        </div>
      </div>

      {/* Voice Overlay - Premium Design */}
      {isActive && (
        <div className="fixed inset-0 z-[100] bg-gradient-to-b from-slate-950 via-indigo-950 to-violet-950 flex flex-col items-center justify-center animate-fade-in overflow-hidden">

          {/* Background glow effects */}
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl" />
            <div className="absolute bottom-1/3 left-1/4 w-64 h-64 bg-violet-500/15 rounded-full blur-3xl" />
            <div className="absolute top-1/3 right-1/4 w-48 h-48 bg-purple-500/10 rounded-full blur-3xl" />
          </div>

          {/* Status indicator */}
          <div className="absolute top-16 flex flex-col items-center z-10">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-3 transition-all duration-300 ${isSpeaking ? 'bg-violet-500/20' : 'bg-indigo-500/20'}`}>
              {isSpeaking ? <Volume2 className="w-6 h-6 text-violet-300" /> : <Mic className="w-6 h-6 text-indigo-300" />}
            </div>
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${isSpeaking ? 'bg-violet-400' : 'bg-indigo-400'} animate-pulse`} />
              <h3 className="text-white/90 text-sm font-bold uppercase tracking-[0.25em]">
                {isSpeaking ? 'Fino Speaking' : 'Listening'}
              </h3>
            </div>
          </div>

          {/* Main Orb */}
          <div className="relative flex items-center justify-center z-10">
            {/* Outer rings */}
            <div className={`absolute w-56 h-56 rounded-full border ${isSpeaking ? 'border-violet-500/20' : 'border-indigo-500/20'} animate-ping`} style={{ animationDuration: '2s' }} />
            <div className={`absolute w-48 h-48 rounded-full border ${isSpeaking ? 'border-violet-500/30' : 'border-indigo-500/30'} animate-pulse`} />
            <div className={`absolute w-40 h-40 rounded-full ${isSpeaking ? 'bg-violet-500/10' : 'bg-indigo-500/10'} animate-orb-pulse`} />

            {/* Core orb */}
            <div className={`w-32 h-32 rounded-full flex items-center justify-center shadow-2xl transition-all duration-500 ${
              isSpeaking
                ? 'bg-gradient-to-br from-violet-400 via-purple-500 to-fuchsia-500 shadow-violet-500/50'
                : 'bg-gradient-to-br from-indigo-400 via-violet-500 to-purple-500 shadow-indigo-500/50'
            }`}>
              {/* Inner glow */}
              <div className="absolute inset-2 bg-gradient-to-br from-white/30 to-transparent rounded-full" />

              {isSpeaking ? (
                <div className="flex gap-1.5 items-end h-12">
                  {[1,2,3,4,5,6,7].map(i => (
                    <div
                      key={i}
                      className="w-1.5 bg-white rounded-full"
                      style={{
                        animation: `sound-wave 0.6s ease-in-out infinite`,
                        animationDelay: `${i * 0.08}s`
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div className="relative">
                  <Sparkles className="w-14 h-14 text-white drop-shadow-lg" />
                </div>
              )}
            </div>
          </div>

          {/* Transcription area */}
          <div className="mt-16 px-8 text-center max-w-sm z-10">
            <div className="min-h-[80px] flex items-center justify-center">
              {currentTranscription ? (
                <p className="text-white text-lg font-medium leading-relaxed animate-fade-in">
                  "{currentTranscription}"
                </p>
              ) : (
                <p className="text-white/50 text-base font-medium">
                  {isSpeaking ? 'Fino is responding...' : 'Start speaking...'}
                </p>
              )}
            </div>
          </div>

          {/* Stop button */}
          <div className="absolute bottom-20 z-10 flex flex-col items-center">
            <button
              onClick={stopAssistant}
              className="w-16 h-16 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-full flex items-center justify-center active:scale-90 transition-all backdrop-blur-md btn-tap group"
            >
              <Square className="w-5 h-5 fill-white group-hover:scale-110 transition-transform" />
            </button>
            <p className="mt-3 text-white/30 text-xs font-medium tracking-wide">Tap to end</p>
          </div>
        </div>
      )}

      {/* AI Speaking banner (when in chat and AI is speaking) */}
      {isSpeaking && !isActive && (
        <div className="absolute top-0 left-0 right-0 bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 text-white px-4 py-3 flex items-center justify-between z-50 animate-slide-down shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center backdrop-blur-sm">
              <Volume2 className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold">Fino is speaking</span>
              <div className="flex gap-1 mt-0.5">
                {[1,2,3,4].map(i => (
                  <div key={i} className="w-1 h-1 rounded-full bg-white/60 animate-pulse" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
            </div>
          </div>
          <button onClick={() => {
            for (const source of sourcesRef.current.values()) { try { source.stop(); } catch(e) {} }
            sourcesRef.current.clear();
            setIsSpeaking(false);
          }} className="px-3 py-1.5 bg-white/20 hover:bg-white/30 rounded-lg text-xs font-bold uppercase tracking-wide transition-colors btn-tap">
            Stop
          </button>
        </div>
      )}
    </div>
  );
};

export default VoiceAssistant;
