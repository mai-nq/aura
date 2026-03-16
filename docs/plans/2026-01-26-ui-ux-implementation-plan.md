# UI/UX Implementation Plan

## Overview

Implement UI/UX improvements cho Aura app trước khi thêm PWA + Supabase sync.

**Scope:** Chỉ UI changes, không thay đổi logic/data flow hiện tại.

---

## Phase 1: Design Tokens & Constants

### 1.1 Update `constants.ts` - Category Colors

```typescript
export const CATEGORY_COLORS: Record<string, string> = {
  Food: '#E879A0',          // Soft Rose
  Shopping: '#F59E6C',      // Warm Peach
  Transport: '#60A5D8',     // Sky Blue
  Housing: '#A78BDB',       // Lavender
  Bills: '#FBBF4A',         // Muted Gold
  Health: '#F87171',        // Soft Coral
  Entertainment: '#4ADE80', // Mint Green
  Education: '#38BDF8',     // Light Cyan
  Savings: '#34D399',       // Teal
  Investment: '#818CF8',    // Soft Indigo
  Children: '#C4B5FD',      // Light Violet
  Family: '#FDA4AF',        // Blush Pink
  Other: '#94A3B8'          // Slate 400
};
```

### 1.2 Add CSS Variables to `index.html` or create `styles/tokens.css`

```css
:root {
  /* Brand */
  --color-primary: #5B5BD6;
  --color-secondary: #0F172A;
  --color-accent: #10B981;

  /* Semantic */
  --color-success: #10B981;
  --color-success-bg: #ECFDF5;
  --color-warning: #F59E0B;
  --color-warning-bg: #FFFBEB;
  --color-error: #EF4444;
  --color-error-bg: #FEF2F2;
  --color-info: #6366F1;
  --color-info-bg: #EEF2FF;
}
```

---

## Phase 2: Typography Fixes

### Files to update:
- All components with `text-[8px]`, `text-[9px]`, `text-[10px]`

### Changes:
| Find | Replace with |
|------|-------------|
| `text-[8px]` | `text-xs` (12px) |
| `text-[9px]` | `text-xs` (12px) |
| `text-[10px]` | `text-xs` (12px) |
| `text-[11px]` | `text-xs` (12px) |

### Components affected:
- Dashboard.tsx
- TransactionHistory.tsx
- TransactionForm.tsx
- BudgetSettings.tsx
- VoiceAssistant.tsx
- WealthTracker.tsx

---

## Phase 3: Header Component (Mobile)

### 3.1 Update `Header.tsx`

Hiện tại: `hidden md:flex` (chỉ desktop)

Sửa thành: Luôn hiện, compact trên mobile

```tsx
<header className="fixed top-0 left-0 right-0 h-12 flex items-center justify-between px-4 z-50 bg-white/95 backdrop-blur-md border-b border-slate-100">
  <div className="flex items-center gap-2">
    <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
      <Wallet className="w-4 h-4 text-white" />
    </div>
    <span className="text-sm font-black text-slate-900 tracking-tight">Aura</span>
  </div>

  {/* Placeholder for sync status - implement later */}
  <div className="w-8 h-8" />
</header>
```

### 3.2 Update `App.tsx` - Add top padding for header

```tsx
<main className={`... pt-14 ...`}>
```

---

## Phase 4: Bottom Navigation Enhancement

### 4.1 Update `App.tsx` - Bottom nav section

Changes:
- AI tab icon larger (28px)
- Add subtle glow/ring for AI tab
- Active state more prominent

---

## Phase 5: Component Updates

### 5.1 Dashboard.tsx
- [ ] Update category colors (auto from constants)
- [ ] Fix typography sizes
- [ ] Pie chart: Hide labels for slices < 5%
- [ ] Add legend below chart

### 5.2 TransactionHistory.tsx
- [ ] Update typography sizes
- [ ] Simplify transaction card layout
- [ ] Add swipe hint (visual only, no functionality yet)

### 5.3 TransactionForm.tsx
- [ ] Update typography sizes
- [ ] Add validation states (border colors)

### 5.4 BudgetSettings.tsx
- [ ] Update typography sizes
- [ ] Update category colors

### 5.5 VoiceAssistant.tsx
- [ ] Update typography sizes
- [ ] Minor style tweaks

### 5.6 WealthTracker.tsx
- [ ] Update typography sizes
- [ ] Update chart colors

---

## Phase 6: Animations & Micro-interactions

### 6.1 Add to `index.html` or separate CSS file

```css
/* Button tap feedback */
.btn-tap {
  transition: transform 100ms ease-out;
}
.btn-tap:active {
  transform: scale(0.95);
}

/* Fade in animation */
@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* Slide up animation */
@keyframes slideUp {
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
}

/* Shimmer for skeleton */
@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

.skeleton {
  background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
}
```

### 6.2 Update components to use animation classes

---

## Phase 7: Skeleton Component

### 7.1 Create `components/Skeleton.tsx`

```tsx
interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className }) => (
  <div className={`skeleton rounded-lg ${className}`} />
);

export const TransactionSkeleton: React.FC = () => (
  <div className="flex items-center gap-4 p-5 bg-white border border-slate-100 rounded-3xl">
    <Skeleton className="w-12 h-12 rounded-2xl" />
    <div className="flex-1 space-y-2">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-3 w-32" />
    </div>
    <Skeleton className="h-5 w-20" />
  </div>
);
```

---

## Implementation Order

1. **constants.ts** - Update colors (5 min)
2. **Add CSS animations** - index.html hoặc file riêng (10 min)
3. **Header.tsx** - Make visible on mobile (10 min)
4. **App.tsx** - Bottom nav + layout adjustments (15 min)
5. **Typography fixes** - All components (20 min)
6. **Dashboard.tsx** - Pie chart improvements (15 min)
7. **TransactionHistory.tsx** - Card simplification (15 min)
8. **Other components** - Minor updates (20 min)
9. **Skeleton.tsx** - New component (10 min)

---

## Testing Checklist

- [ ] App runs without errors
- [ ] All text readable (min 12px)
- [ ] Colors consistent across components
- [ ] Header visible on mobile
- [ ] Bottom nav AI tab prominent
- [ ] Animations smooth (< 300ms)
- [ ] No layout shifts on load
