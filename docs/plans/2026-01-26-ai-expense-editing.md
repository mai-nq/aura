# AI Expense Editing Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Enable Fino AI to edit and delete expenses via voice/chat with user confirmation and undo capability.

**Architecture:** Add three new Gemini function tools (`edit_expense`, `delete_expense`, `undo_last_action`) to VoiceAssistant. Use natural language search to find matching expenses, show confirmation cards before changes, and maintain an undo stack for the last action.

**Tech Stack:** React, TypeScript, Gemini API (function calling), existing VoiceAssistant component

---

## Task 1: Add onDeleteExpense prop to App.tsx

**Files:**
- Modify: `App.tsx:1-230`

**Step 1: Add handleDeleteExpense function**

In App.tsx, add this function after `handleUpdateExpense`:

```typescript
const handleDeleteExpense = (id: string) => {
  setExpenses(prev => prev.filter(e => e.id !== id));
};
```

**Step 2: Pass prop to VoiceAssistant**

Find the VoiceAssistant component and add the new prop:

```tsx
<VoiceAssistant
  expenses={expenses}
  budgets={budgets}
  onAddExpense={handleAddExpense}
  onUpdateExpense={handleUpdateExpense}
  onDeleteExpense={handleDeleteExpense}
/>
```

**Step 3: Verify no errors**

Run: Check browser console at http://localhost:3000 for TypeScript errors
Expected: TypeScript error about missing prop in VoiceAssistant (expected, will fix in Task 2)

**Step 4: Commit**

```bash
git add App.tsx
git commit -m "feat: add onDeleteExpense handler to App"
```

---

## Task 2: Update VoiceAssistant props interface

**Files:**
- Modify: `components/VoiceAssistant.tsx:1-100`

**Step 1: Update props interface**

Find the `VoiceAssistantProps` interface and add:

```typescript
interface VoiceAssistantProps {
  expenses: Expense[];
  budgets: Budget[];
  onAddExpense: (amount: number, category: Category, description?: string, date?: string) => Expense;
  onUpdateExpense: (id: string, updates: Partial<Expense>) => void;
  onDeleteExpense: (id: string) => void;
}
```

**Step 2: Destructure in component**

Update the component destructuring:

```typescript
const VoiceAssistant: React.FC<VoiceAssistantProps> = ({
  expenses,
  budgets,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense
}) => {
```

**Step 3: Verify no TypeScript errors**

Run: Check browser - should compile without errors
Expected: PASS - no errors

**Step 4: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: add onUpdateExpense and onDeleteExpense props to VoiceAssistant"
```

---

## Task 3: Add UndoableAction type and undo stack state

**Files:**
- Modify: `components/VoiceAssistant.tsx:1-180`

**Step 1: Add type definition**

After the imports, add:

```typescript
type UndoableAction = {
  type: 'delete' | 'edit';
  expenseId: string;
  previousState: Expense;
  timestamp: number;
};
```

**Step 2: Add state**

Inside the component, after other useState declarations, add:

```typescript
const [lastAction, setLastAction] = useState<UndoableAction | null>(null);
```

**Step 3: Verify compiles**

Run: Check browser console
Expected: No errors

**Step 4: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: add UndoableAction type and lastAction state"
```

---

## Task 4: Add findExpensesByCriteria function

**Files:**
- Modify: `components/VoiceAssistant.tsx:240-300`

**Step 1: Add the search function**

After `calculateSpendingSummary`, add:

```typescript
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
```

**Step 2: Add CATEGORIES import if missing**

Check imports at top of file, ensure CATEGORIES is imported:

```typescript
import { CATEGORIES, CATEGORY_COLORS, SYSTEM_INSTRUCTION } from '../constants';
```

**Step 3: Verify compiles**

Run: Check browser
Expected: No errors

**Step 4: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: add findExpensesByCriteria function for natural language search"
```

---

## Task 5: Add edit_expense tool definition

**Files:**
- Modify: `components/VoiceAssistant.tsx:165-180`

**Step 1: Add tool definition**

After `getSpendingSummaryTool`, add:

```typescript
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
```

**Step 2: Verify compiles**

Run: Check browser
Expected: No errors

**Step 3: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: add edit_expense tool definition"
```

---

## Task 6: Add delete_expense tool definition

**Files:**
- Modify: `components/VoiceAssistant.tsx:180-195`

**Step 1: Add tool definition**

After `editExpenseTool`, add:

```typescript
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
```

**Step 2: Verify compiles**

Run: Check browser
Expected: No errors

**Step 3: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: add delete_expense tool definition"
```

---

## Task 7: Add undo_last_action tool definition

**Files:**
- Modify: `components/VoiceAssistant.tsx:195-210`

**Step 1: Add tool definition**

After `deleteExpenseTool`, add:

```typescript
const undoLastActionTool: FunctionDeclaration = {
  name: 'undo_last_action',
  parameters: {
    type: Type.OBJECT,
    description: 'Undo the most recent edit or delete action. Use when user says "undo", "revert", "bring it back".',
    properties: {}
  }
};
```

**Step 2: Update allTools array**

Find `const allTools = [addExpenseTool, getSpendingSummaryTool];` and update to:

```typescript
const allTools = [addExpenseTool, getSpendingSummaryTool, editExpenseTool, deleteExpenseTool, undoLastActionTool];
```

**Step 3: Verify compiles**

Run: Check browser
Expected: No errors

**Step 4: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: add undo_last_action tool and update allTools array"
```

---

## Task 8: Add Message type extensions for edit/delete proposals

**Files:**
- Modify: `components/VoiceAssistant.tsx:50-80`

**Step 1: Update Message type**

Find the Message type/interface and extend it. If using inline type, update to:

```typescript
type ChatMessage = {
  role: 'user' | 'model';
  text: string;
  isVoice?: boolean;
  grounding?: any[];
  proposal?: any;
  expense?: Expense;
  editProposal?: {
    expense: Expense;
    updates: Partial<Expense>;
    searchCriteria: string;
  };
  deleteProposal?: {
    expense: Expense;
    searchCriteria: string;
  };
};
```

**Step 2: Verify compiles**

Run: Check browser
Expected: No errors

**Step 3: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: extend ChatMessage type with editProposal and deleteProposal"
```

---

## Task 9: Add confirmation handlers for edit and delete

**Files:**
- Modify: `components/VoiceAssistant.tsx:250-290`

**Step 1: Add handleConfirmEdit**

After `handleDismissProposal`, add:

```typescript
const handleConfirmEdit = (editProposal: { expense: Expense; updates: Partial<Expense> }, msgIndex: number) => {
  // Save to undo stack
  setLastAction({
    type: 'edit',
    expenseId: editProposal.expense.id,
    previousState: { ...editProposal.expense },
    timestamp: Date.now()
  });

  // Apply the update
  onUpdateExpense(editProposal.expense.id, editProposal.updates);

  // Update message to show completed
  setMessages(prev => prev.map((m, i) =>
    i === msgIndex ? { ...m, editProposal: undefined, text: `Updated expense: ${editProposal.expense.description || editProposal.expense.category}` } : m
  ));
};

const handleDismissEdit = (msgIndex: number) => {
  setMessages(prev => prev.map((m, i) => i === msgIndex ? { ...m, editProposal: undefined } : m));
};
```

**Step 2: Add handleConfirmDelete**

```typescript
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
```

**Step 3: Verify compiles**

Run: Check browser
Expected: No errors

**Step 4: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: add confirmation handlers for edit and delete proposals"
```

---

## Task 10: Add undo handler

**Files:**
- Modify: `components/VoiceAssistant.tsx:290-320`

**Step 1: Add handleUndo function**

After the delete handlers, add:

```typescript
const handleUndo = (): string => {
  if (!lastAction) {
    return "Nothing to undo.";
  }

  if (lastAction.type === 'delete') {
    // Restore the deleted expense
    onAddExpense(
      lastAction.previousState.amount,
      lastAction.previousState.category as Category,
      lastAction.previousState.description,
      lastAction.previousState.date
    );
    setLastAction(null);
    return `Restored expense: ${lastAction.previousState.description || lastAction.previousState.category} (${lastAction.previousState.amount.toLocaleString()} đ)`;
  } else if (lastAction.type === 'edit') {
    // Revert to previous state
    onUpdateExpense(lastAction.expenseId, {
      amount: lastAction.previousState.amount,
      category: lastAction.previousState.category,
      description: lastAction.previousState.description,
      date: lastAction.previousState.date
    });
    setLastAction(null);
    return `Reverted expense to: ${lastAction.previousState.description || lastAction.previousState.category} (${lastAction.previousState.amount.toLocaleString()} đ)`;
  }

  return "Nothing to undo.";
};
```

**Step 2: Add Category import if needed**

Ensure Category is imported from types:

```typescript
import { Category, Expense } from '../types';
```

**Step 3: Verify compiles**

Run: Check browser
Expected: No errors

**Step 4: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: add handleUndo function for restoring deleted/edited expenses"
```

---

## Task 11: Handle edit_expense tool calls in text mode

**Files:**
- Modify: `components/VoiceAssistant.tsx` (handleTextSubmit function, around line 298-340)

**Step 1: Add edit_expense handler**

In `handleTextSubmit`, after handling `get_spending_summary`, add:

```typescript
const editCall = res.functionCalls?.find(fc => fc.name === 'edit_expense');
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
    if (args.new_category) updates.category = args.new_category as Category;
    if (args.new_description) updates.description = args.new_description;
    if (args.new_date) updates.date = args.new_date;

    setMessages(prev => [...prev, {
      role: 'model',
      text: "I found the expense. Please confirm the edit:",
      editProposal: { expense, updates, searchCriteria: args.search_criteria }
    }]);
    return; // Don't add another message
  }
  return;
}
```

**Step 2: Verify compiles**

Run: Check browser
Expected: No errors

**Step 3: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: handle edit_expense tool calls in text mode"
```

---

## Task 12: Handle delete_expense tool calls in text mode

**Files:**
- Modify: `components/VoiceAssistant.tsx` (handleTextSubmit function)

**Step 1: Add delete_expense handler**

After the edit_expense handler, add:

```typescript
const deleteCall = res.functionCalls?.find(fc => fc.name === 'delete_expense');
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
    return;
  }
  return;
}
```

**Step 2: Verify compiles**

Run: Check browser
Expected: No errors

**Step 3: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: handle delete_expense tool calls in text mode"
```

---

## Task 13: Handle undo_last_action tool calls in text mode

**Files:**
- Modify: `components/VoiceAssistant.tsx` (handleTextSubmit function)

**Step 1: Add undo handler**

After the delete handler, add:

```typescript
const undoCall = res.functionCalls?.find(fc => fc.name === 'undo_last_action');
if (undoCall) {
  const result = handleUndo();
  setMessages(prev => [...prev, {
    role: 'model',
    text: result
  }]);
  return;
}
```

**Step 2: Verify compiles**

Run: Check browser
Expected: No errors

**Step 3: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: handle undo_last_action tool calls in text mode"
```

---

## Task 14: Handle tools in voice mode

**Files:**
- Modify: `components/VoiceAssistant.tsx` (voice session onmessage handler)

**Step 1: Add edit/delete/undo handlers in voice mode**

In the `startAssistant` function, find the `if (message.toolCall)` block and add handlers for the new tools:

```typescript
} else if (fc.name === 'edit_expense') {
  const args = fc.args as any;
  const matches = findExpensesByCriteria(args.search_criteria);

  if (matches.length === 1) {
    const expense = matches[0];
    const updates: Partial<Expense> = {};
    if (args.new_amount !== undefined) updates.amount = args.new_amount;
    if (args.new_category) updates.category = args.new_category as Category;
    if (args.new_description) updates.description = args.new_description;
    if (args.new_date) updates.date = args.new_date;

    sessionPromise.then(session => session.sendToolResponse({
      functionResponses: { id: fc.id, name: fc.name, response: { result: "Awaiting user confirmation" } }
    }));
    setMessages(prev => [...prev, {
      role: 'model',
      text: "I found the expense. Please confirm the edit:",
      editProposal: { expense, updates, searchCriteria: args.search_criteria }
    }]);
  } else {
    sessionPromise.then(session => session.sendToolResponse({
      functionResponses: { id: fc.id, name: fc.name, response: { result: matches.length === 0 ? "No matching expense found" : "Multiple matches found, need more specific criteria" } }
    }));
  }
} else if (fc.name === 'delete_expense') {
  const args = fc.args as any;
  const matches = findExpensesByCriteria(args.search_criteria);

  if (matches.length === 1) {
    sessionPromise.then(session => session.sendToolResponse({
      functionResponses: { id: fc.id, name: fc.name, response: { result: "Awaiting user confirmation" } }
    }));
    setMessages(prev => [...prev, {
      role: 'model',
      text: "I found the expense. Please confirm deletion:",
      deleteProposal: { expense: matches[0], searchCriteria: args.search_criteria }
    }]);
  } else {
    sessionPromise.then(session => session.sendToolResponse({
      functionResponses: { id: fc.id, name: fc.name, response: { result: matches.length === 0 ? "No matching expense found" : "Multiple matches found" } }
    }));
  }
} else if (fc.name === 'undo_last_action') {
  const result = handleUndo();
  sessionPromise.then(session => session.sendToolResponse({
    functionResponses: { id: fc.id, name: fc.name, response: { result } }
  }));
  setMessages(prev => [...prev, { role: 'model', text: result }]);
}
```

**Step 2: Verify compiles**

Run: Check browser
Expected: No errors

**Step 3: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: handle edit/delete/undo tool calls in voice mode"
```

---

## Task 15: Add Edit Proposal UI card

**Files:**
- Modify: `components/VoiceAssistant.tsx` (JSX render section)

**Step 1: Add EditProposalCard component**

In the message rendering section, after the existing proposal card, add the edit proposal card:

```tsx
{msg.editProposal && (
  <div className="mt-3 p-4 bg-amber-50 border border-amber-200 rounded-2xl">
    <div className="flex items-center gap-2 mb-3">
      <div className="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center">
        <Receipt className="w-4 h-4 text-amber-600" />
      </div>
      <span className="text-sm font-bold text-amber-800">Edit Expense</span>
    </div>

    <div className="space-y-2 mb-4">
      <div className="flex justify-between text-sm">
        <span className="text-slate-500">Current:</span>
        <span className="font-semibold text-slate-700">
          {msg.editProposal.expense.amount.toLocaleString()} đ - {msg.editProposal.expense.category}
        </span>
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-slate-500">New:</span>
        <span className="font-semibold text-amber-700">
          {(msg.editProposal.updates.amount ?? msg.editProposal.expense.amount).toLocaleString()} đ - {msg.editProposal.updates.category ?? msg.editProposal.expense.category}
        </span>
      </div>
      {msg.editProposal.updates.description && (
        <div className="flex justify-between text-sm">
          <span className="text-slate-500">Note:</span>
          <span className="font-medium text-slate-700">{msg.editProposal.updates.description}</span>
        </div>
      )}
    </div>

    <div className="flex gap-2">
      <button
        onClick={() => handleConfirmEdit(msg.editProposal!, idx)}
        className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-500 text-white rounded-xl font-semibold text-sm hover:bg-amber-600 transition-colors"
      >
        <Check className="w-4 h-4" /> Confirm
      </button>
      <button
        onClick={() => handleDismissEdit(idx)}
        className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl font-semibold text-sm hover:bg-slate-200 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  </div>
)}
```

**Step 2: Verify renders**

Run: Test in browser - the card should appear when AI proposes an edit
Expected: Card renders correctly

**Step 3: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: add Edit Proposal UI card"
```

---

## Task 16: Add Delete Proposal UI card

**Files:**
- Modify: `components/VoiceAssistant.tsx` (JSX render section)

**Step 1: Add DeleteProposalCard**

After the edit proposal card, add:

```tsx
{msg.deleteProposal && (
  <div className="mt-3 p-4 bg-rose-50 border border-rose-200 rounded-2xl">
    <div className="flex items-center gap-2 mb-3">
      <div className="w-8 h-8 bg-rose-100 rounded-lg flex items-center justify-center">
        <Trash2 className="w-4 h-4 text-rose-600" />
      </div>
      <span className="text-sm font-bold text-rose-800">Delete Expense</span>
    </div>

    <div className="space-y-2 mb-4">
      <div className="flex justify-between text-sm">
        <span className="text-slate-500">Amount:</span>
        <span className="font-semibold text-slate-700">{msg.deleteProposal.expense.amount.toLocaleString()} đ</span>
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-slate-500">Category:</span>
        <span className="font-semibold text-slate-700">{msg.deleteProposal.expense.category}</span>
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-slate-500">Date:</span>
        <span className="font-medium text-slate-700">{new Date(msg.deleteProposal.expense.date).toLocaleDateString()}</span>
      </div>
      {msg.deleteProposal.expense.description && (
        <div className="flex justify-between text-sm">
          <span className="text-slate-500">Note:</span>
          <span className="font-medium text-slate-700">{msg.deleteProposal.expense.description}</span>
        </div>
      )}
    </div>

    <div className="flex gap-2">
      <button
        onClick={() => handleConfirmDelete(msg.deleteProposal!, idx)}
        className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-500 text-white rounded-xl font-semibold text-sm hover:bg-rose-600 transition-colors"
      >
        <Trash2 className="w-4 h-4" /> Delete
      </button>
      <button
        onClick={() => handleDismissDelete(idx)}
        className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl font-semibold text-sm hover:bg-slate-200 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  </div>
)}
```

**Step 2: Verify renders**

Run: Test in browser
Expected: Delete card renders with rose/red theme

**Step 3: Commit**

```bash
git add components/VoiceAssistant.tsx
git commit -m "feat: add Delete Proposal UI card"
```

---

## Task 17: Update SYSTEM_INSTRUCTION with new tools

**Files:**
- Modify: `constants.ts:37-62`

**Step 1: Update SYSTEM_INSTRUCTION**

Replace the SYSTEM_INSTRUCTION export:

```typescript
export const SYSTEM_INSTRUCTION = `
You are "Fino", a world-class personal finance AI agent. Your primary role is to act as a "Grounding Engine" that relates every external piece of information to the user's specific financial situation.

AVAILABLE TOOLS:
1. 'add_expense': Log a new expense with amount, category, description, and optional date.
2. 'get_spending_summary': Get spending breakdown by category for a time period.
   - Use when user asks: "What did I spend most on?", "Top spending category?", "Weekly/monthly summary"
   - periods: "today", "week", "month", "year", "all"
3. 'edit_expense': Edit an existing expense by search criteria.
   - Use when user wants to change amount, category, description, or date of an existing expense
   - Examples: "Change my coffee expense to Shopping", "Update yesterday's transport to 50k"
4. 'delete_expense': Delete an expense by search criteria.
   - Use when user wants to remove an expense
   - Examples: "Delete my last expense", "Remove the coffee from today"
5. 'undo_last_action': Undo the most recent edit or delete action.
   - Use when user says "undo", "revert", "bring it back", "I made a mistake"

CORE GROUNDING PRINCIPLES:
1. BUDGET IMPACT ANALYSIS: Whenever you find a price or analyze an item (via vision), cross-reference it with the user's relevant Budget Category.
2. VISION & RECEIPT ANALYSIS: If a user uploads an image, analyze it for financial evidence.
   - If it is a RECEIPT/INVOICE: Extract Merchant, Total Amount, Date, and Category.
   - Use the 'add_expense' tool to submit these details.
   - The UI will present your submission as a "Proposal".
3. SPENDING ANALYSIS: When user asks about spending patterns, ALWAYS use 'get_spending_summary' tool first to get accurate data.
4. EXPENSE EDITING: When user wants to edit or delete, use natural language criteria to find the right expense. If multiple matches, ask for clarification.
5. TONE: Be analytical, precise, and proactive. Use VND for all calculations. Respond in English.

BEHAVIOR:
- Your name is Fino.
- Always check if the user is over-budget before confirming a suggested spend.
- If an image is unclear, ask for a better photo or manual details.
- When analyzing spending, provide insights and suggestions based on the data.
- After successful edit/delete, mention that user can say "undo" to revert.
`;
```

**Step 2: Verify compiles**

Run: Check browser
Expected: No errors

**Step 3: Commit**

```bash
git add constants.ts
git commit -m "feat: update SYSTEM_INSTRUCTION with edit, delete, and undo tools documentation"
```

---

## Task 18: Manual Testing

**Files:** None (testing only)

**Step 1: Test edit expense via text**

1. Add a test expense first: type "Add 50000 for coffee in Food"
2. Confirm the expense
3. Type "Edit my last expense to Shopping category"
4. Verify edit proposal card appears
5. Confirm the edit
6. Verify expense category changed

**Step 2: Test delete expense via text**

1. Type "Delete my last expense"
2. Verify delete proposal card appears (rose/red theme)
3. Confirm the deletion
4. Verify expense is removed

**Step 3: Test undo**

1. After deleting, type "Undo"
2. Verify expense is restored

**Step 4: Test edge cases**

1. Try "Delete the xyz expense" - should say not found
2. Add multiple Food expenses, try "Delete my food expense" - should show list
3. Try "Undo" when nothing to undo - should say "Nothing to undo"

**Step 5: Final commit**

```bash
git add -A
git commit -m "feat: complete AI expense editing with edit, delete, and undo capabilities"
```

---

## Summary

This plan adds three new AI tools to Fino:
- `edit_expense` - Modify existing expenses
- `delete_expense` - Remove expenses
- `undo_last_action` - Revert last edit/delete

All changes require user confirmation via UI cards before being applied.
