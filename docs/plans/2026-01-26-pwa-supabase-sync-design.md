# PWA Expense Tracker với Supabase Sync

## Tổng quan

Chuyển app Aura thành PWA với:
- **Offline-first**: IndexedDB làm primary storage, app hoạt động không cần internet
- **Background sync**: Tự động sync lên Supabase khi có mạng
- **Auth đơn giản**: Google login qua Supabase Auth
- **Conflict resolution**: Last-write-wins (đơn giản, phù hợp app cá nhân)
- **UI Refresh**: Color system, typography, navigation, và micro-interactions mới

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                    React App                        │
│  ┌───────────────┐  ┌───────────────┐              │
│  │   UI Layer    │  │  Service      │              │
│  │  (giữ nguyên) │◄─┤  Worker       │              │
│  └───────────────┘  │  (sync logic) │              │
│         │           └───────┬───────┘              │
│         ▼                   │                      │
│  ┌───────────────┐          │                      │
│  │  Data Layer   │◄─────────┘                      │
│  │  (new hook)   │                                 │
│  └───────┬───────┘                                 │
└──────────┼──────────────────────────────────────────┘
           │
           ▼
    ┌──────────────┐         ┌──────────────┐
    │  IndexedDB   │◄───────►│   Supabase   │
    │  (offline)   │  sync   │   (cloud)    │
    └──────────────┘         └──────────────┘
```

**Nguyên tắc hoạt động:**
- Mọi thao tác đọc/ghi đều qua IndexedDB trước (instant, offline)
- Service Worker detect online/offline, queue changes
- Khi online: sync pending changes lên Supabase, pull changes từ cloud

## Database Schema

### Supabase Tables

```sql
-- Bảng chính lưu transactions
CREATE TABLE expenses (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES auth.users NOT NULL,
  amount      INTEGER NOT NULL,        -- VND, không dùng float
  category    TEXT NOT NULL,
  description TEXT,
  date        TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now(),
  deleted_at  TIMESTAMPTZ              -- soft delete cho sync
);

-- Bảng budgets
CREATE TABLE budgets (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID REFERENCES auth.users NOT NULL,
  category      TEXT NOT NULL,
  limit_amount  INTEGER NOT NULL,
  updated_at    TIMESTAMPTZ DEFAULT now(),
  deleted_at    TIMESTAMPTZ
);

-- Indexes cho performance
CREATE INDEX idx_expenses_user_date ON expenses(user_id, date DESC);
CREATE INDEX idx_expenses_user_updated ON expenses(user_id, updated_at DESC);
CREATE INDEX idx_expenses_user_category ON expenses(user_id, category);
CREATE INDEX idx_budgets_user ON budgets(user_id);

-- RLS policies
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE budgets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only access their own expenses"
  ON expenses FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can only access their own budgets"
  ON budgets FOR ALL USING (auth.uid() = user_id);
```

### IndexedDB (local)

Cùng structure + thêm field `sync_status`: `synced` | `pending` | `conflict`

Bảng `sync_queue` để track pending changes khi offline.

**Giới hạn local storage:**
- Tối đa 1000 transactions gần nhất trong IndexedDB
- Records cũ hơn chỉ lưu trên Supabase
- Khi cần xem data cũ → fetch từ cloud

### Sync logic

- Mỗi record có `updated_at` timestamp
- Khi sync: so sánh `updated_at`, record mới hơn thắng
- Soft delete (`deleted_at`) để sync việc xóa giữa devices

**First sync (device mới):**
- Pull 6 tháng transactions gần nhất
- Pull tất cả budgets (số lượng ít)

## Files Structure

### Files mới

```
/services/db.ts          -- IndexedDB wrapper (Dexie.js)
/services/supabase.ts    -- Supabase client + auth
/services/sync.ts        -- Sync logic giữa local ↔ cloud
/hooks/useExpenses.ts    -- Hook thay thế useState, tự sync
/hooks/useBudgets.ts     -- Tương tự cho budgets
/hooks/useAuth.ts        -- Google login state
/hooks/useOnlineStatus.ts -- Track online/offline
/components/AuthGate.tsx -- Login screen
/components/SyncStatus.tsx -- Sync indicator
/components/Toast.tsx    -- Toast notifications
/components/PWAPrompt.tsx -- Install prompt
/components/Skeleton.tsx -- Loading skeletons
/sw.js                   -- Service Worker cho offline + PWA
/manifest.json           -- PWA manifest
/styles/tokens.css       -- Design tokens (colors, typography)
```

### Files cần sửa

```
/App.tsx                 -- Wrap với AuthGate, đổi sang dùng hooks mới
/index.html              -- Thêm manifest + register SW
/package.json            -- Thêm dependencies
/vite.config.ts          -- Config PWA plugin
/constants.ts            -- Update CATEGORY_COLORS
/components/*.tsx        -- Apply new design system
```

### Files giữ nguyên (logic)

```
/components/Dashboard.tsx       -- Giữ logic, update styles
/components/TransactionHistory.tsx
/components/TransactionForm.tsx
/components/BudgetSettings.tsx
/components/VoiceAssistant.tsx
/components/WealthTracker.tsx
/components/Header.tsx
```

## Data Flow

### 1. Khi mở app

```
App start
    │
    ├─► Check auth (Supabase session)
    │       │
    │       ├─ Chưa login → Show Google login
    │       └─ Đã login → Load data
    │
    └─► Load từ IndexedDB (instant)
            │
            └─► Background: pull changes từ Supabase
                    │
                    └─► Merge vào IndexedDB → UI tự update
```

### 2. Khi thêm/sửa/xóa expense

```
User action
    │
    └─► Ghi vào IndexedDB (sync_status: pending)
            │
            ├─► UI update ngay lập tức
            │
            └─► Online?
                  ├─ Yes → Push to Supabase → Mark synced
                  └─ No  → Queue, sync khi có mạng
```

### 3. Khi offline → online

```
Network restored
    │
    └─► Service Worker detect
            │
            └─► Push all pending changes
                    │
                    └─► Pull new changes từ cloud
```

### 4. Logout flow

```
User tap Logout
    │
    └─► Modal: "Giữ data offline?"
            │
            ├─ "Giữ" → Clear auth only, giữ IndexedDB
            └─ "Xóa" → Clear auth + IndexedDB
```

### 5. Migration (localStorage → IndexedDB)

```
First login (có data cũ)
    │
    └─► Detect localStorage data
            │
            └─► Modal: "Import 40 transactions cũ?"
                    │
                    ├─ "Import" → Migrate → Sync lên cloud
                    └─ "Bỏ qua" → Clear localStorage, start fresh
```

## UI Design System

### Color System: Soft & Sophisticated

**Brand Colors:**
```css
--color-primary:      #5B5BD6;  /* Indigo */
--color-secondary:    #0F172A;  /* Slate 900 */
--color-accent:       #10B981;  /* Emerald 500 */
```

**Category Colors:**
```css
--color-food:          #E879A0;  /* Soft Rose */
--color-shopping:      #F59E6C;  /* Warm Peach */
--color-transport:     #60A5D8;  /* Sky Blue */
--color-housing:       #A78BDB;  /* Lavender */
--color-bills:         #FBBF4A;  /* Muted Gold */
--color-health:        #F87171;  /* Soft Coral */
--color-entertainment: #4ADE80;  /* Mint Green */
--color-education:     #38BDF8;  /* Light Cyan */
--color-savings:       #34D399;  /* Teal */
--color-investment:    #818CF8;  /* Soft Indigo */
--color-children:      #C4B5FD;  /* Light Violet */
--color-family:        #FDA4AF;  /* Blush Pink */
--color-other:         #94A3B8;  /* Slate 400 */
```

**Semantic Colors (Light Mode):**
```css
--color-success:       #10B981;
--color-success-bg:    #ECFDF5;
--color-warning:       #F59E0B;
--color-warning-bg:    #FFFBEB;
--color-error:         #EF4444;
--color-error-bg:      #FEF2F2;
--color-info:          #6366F1;
--color-info-bg:       #EEF2FF;
```

**Dark Mode:**
```css
--color-bg:            #0F0F12;  /* Near black */
--color-surface:       #1A1A1F;  /* Cards */
--color-surface-2:     #252529;  /* Elevated */
--color-border:        #2E2E33;
--color-border-active: #3D3D44;
--color-text:          #F4F4F5;  /* Zinc 100 */
--color-text-secondary:#A1A1AA;  /* Zinc 400 */
--color-text-muted:    #71717A;  /* Zinc 500 */
```

### Typography

**Type Scale:**
```css
--text-xs:    12px;   /* labels, captions */
--text-sm:    14px;   /* body small */
--text-base:  16px;   /* body, inputs */
--text-lg:    18px;   /* subheadings */
--text-xl:    20px;   /* headings */
--text-2xl:   24px;   /* page titles */
--text-3xl:   30px;   /* hero numbers */
--text-4xl:   36px;   /* large display */
```

**Font Weights:**
```css
--font-normal:    400;
--font-medium:    500;
--font-semibold:  600;
--font-bold:      700;
--font-extrabold: 800;
--font-black:     900;
```

**Letter Spacing:**
```css
--tracking-tighter:  -0.05em;  /* numbers */
--tracking-tight:    -0.025em; /* headings */
--tracking-normal:   0;        /* body */
--tracking-widest:   0.1em;    /* labels/caps */
```

**Áp dụng:**
| Element | Size | Weight | Tracking |
|---------|------|--------|----------|
| Category labels | xs (12px) | black | widest |
| Transaction desc | sm (14px) | medium | normal |
| Amount display | lg (18px) | black | tighter |
| Section headers | xs (12px) | black | widest |
| Page titles | 2xl (24px) | black | tight |
| Hero numbers | 4xl (36px) | black | tighter |

### Navigation & Layout

**App Structure:**
```
┌─────────────────────────────────────────────┐
│  Header (48px) - fixed                      │
│  - Logo, sync status, avatar                │
├─────────────────────────────────────────────┤
│                                             │
│  Content Area                               │
│  - Scrollable                               │
│  - px-4 padding                             │
│  - pb-24 (space for bottom nav)             │
│                                             │
├─────────────────────────────────────────────┤
│  Bottom Nav (64px) - fixed                  │
│  + safe-area-inset-bottom                   │
└─────────────────────────────────────────────┘
```

**Bottom Navigation:**
```
┌─────────────────────────────────────────────┐
│  Overview   Growth   ✦ AI ✦   Logs   Goals │
│     ○         ○       ●        ○       ○   │
└─────────────────────────────────────────────┘
```
- AI tab: Icon lớn hơn (28px), subtle glow effect
- Active tab: Filled icon + label bold
- Inactive: Outline icon + label muted

**Safe Areas (iOS):**
```css
padding-top: env(safe-area-inset-top);
padding-bottom: env(safe-area-inset-bottom);
```

### Component Redesign

**1. Dashboard Pie Chart:**
```
- Ẩn labels cho slices < 5%
- Legend ở dưới chart thay vì labels
- Tap slice → highlight + tooltip
- Center: Total amount
```

**2. Transaction Card (simplified):**
```
┌─────────────────────────────────────────────┐
│  🍕  Food                        -125,000đ  │
│      Morning Coffee • 10:30am               │
└─────────────────────────────────────────────┘
```
- Row 1: Icon + Category + Amount
- Row 2: Description + Time

**3. Swipe Actions:**
```
← Swipe left:  [Edit] [Delete]
→ Swipe right: [Duplicate]
```

**4. Form Validation:**
```
Invalid: Red border + warning icon + error message
Valid:   Green border + checkmark
```

**5. Empty States:**
```
- Contextual illustration/icon
- Clear message
- Action button(s)
```

### Micro-interactions

**1. Button Feedback:**
```css
/* Tap */
transform: scale(0.95);  /* 50ms */
transform: scale(1.0);   /* 100ms */

/* Primary hover */
filter: brightness(1.1);

/* Disabled */
opacity: 0.5;
pointer-events: none;
```

**2. Pull to Refresh:**
```
- Pull: Arrow rotates
- Threshold: "Release to refresh"
- Refreshing: Spinner + "Syncing..."
- Done: Checkmark + snap back (200ms)
```

**3. List Animations:**
```css
/* Initial load - staggered */
animation-delay: calc(var(--index) * 50ms);

/* Add item */
animation: slideInTop 300ms ease-out;

/* Delete item */
animation: slideOutLeft 200ms ease-in;
```

**4. Number Animations:**
```css
/* Count up */
transition: 800ms ease-out;

/* Progress bars */
transition: width 1000ms ease-out;
```

**5. Toast Notifications:**
```css
/* Enter */
animation: slideDown 200ms ease-out;

/* Exit */
animation: fadeUp 150ms ease-in;

/* Duration: 3s, max 1 visible */
```

**6. Modal Transitions:**
```css
/* Bottom sheet (mobile) */
animation: slideUp 300ms ease-out;

/* Center modal (desktop) */
animation: scaleIn 200ms ease-out;

/* Drag to dismiss: threshold 30% */
```

**7. Tab Switching:**
```css
/* Content */
animation: fade 150ms;

/* Nav indicator */
transition: transform 200ms ease-in-out;
```

**8. Skeleton Loading:**
```css
/* Shimmer effect */
background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
background-size: 200% 100%;
animation: shimmer 1.5s infinite;
```

## UX Flows

### Sync & Network Status

**Status indicator (header):**
```
┌─────────────────────────────────┐
│ ● Synced                        │  ← Xanh lá, ẩn sau 3s
│ ● Syncing...                    │  ← Xanh dương, đang sync
│ ● Offline (3 pending)           │  ← Vàng, offline
│ ● Sync error - Tap to retry     │  ← Đỏ, lỗi
└─────────────────────────────────┘
```

### Login Screen

```
┌─────────────────────────────────┐
│                                 │
│           ✦ Aura                │
│     Personal Finance Tracker    │
│                                 │
│   ┌─────────────────────────┐   │
│   │   Continue with Google   │   │
│   └─────────────────────────┘   │
│                                 │
│   Your data syncs across        │
│   all your devices              │
│                                 │
└─────────────────────────────────┘
```

### Error Handling

| Lỗi | UI | Action |
|-----|-----|--------|
| **Network timeout** | Toast: "Không thể kết nối. Đã lưu offline." | Tự retry sau 30s |
| **Auth expired** | Modal: "Phiên đăng nhập hết hạn" | Button "Đăng nhập lại" |
| **Sync conflict** | Không hiện gì | Last-write-wins tự động |
| **Supabase down** | Status bar đỏ | App vẫn hoạt động offline |
| **IndexedDB full** | Modal: "Bộ nhớ đầy" | Hướng dẫn xóa data cũ |

### PWA Install Prompt

**Điều kiện hiện:**
- User đã login thành công
- Đã dùng app ít nhất 2 phút
- Chưa install PWA
- Không hiện lại nếu đã dismiss

**Actions:**
- "Cài đặt" → Trigger browser install prompt
- "Để sau" → Ẩn, nhắc lại sau 7 ngày
- "✕" → Ẩn, không nhắc lại

### Loading States

| Trạng thái | UI |
|------------|-----|
| **App startup** | Logo + spinner (max 2s) |
| **Load transactions** | Skeleton cards (3 rows) |
| **Add/Edit expense** | Button disabled + spinner |
| **Delete** | Item fade out ngay (optimistic) |
| **Pull to refresh** | Spinner ở top |
| **Sync background** | Chỉ status bar, không block UI |

## Dependencies

```json
{
  "dependencies": {
    "dexie": "^4.0.0",
    "@supabase/supabase-js": "^2.39.0",
    "vite-plugin-pwa": "^0.17.0"
  }
}
```

## Setup Supabase

1. Tạo project tại supabase.com (free tier)
2. Chạy SQL tạo tables + indexes (schema ở trên)
3. Bật Google Auth trong Authentication > Providers
4. Copy project URL + anon key vào `.env.local`

### Environment variables

```
VITE_SUPABASE_URL=https://xxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbG...
GEMINI_API_KEY=xxx  # giữ nguyên
```

## Implementation Notes

- App cá nhân, không cần phức tạp hóa
- Last-write-wins sync strategy đủ dùng
- Có thể mở rộng thêm investment tracking sau
- Local limit 1000 records để tránh IndexedDB quá lớn
- First sync pull 6 tháng data
- Minimum font size: 12px cho readability
- Category colors: Saturation 60-70% để dễ nhìn lâu
- All animations < 300ms để cảm giác snappy
