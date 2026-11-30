# Design System & UI Guidelines

> Original guidelines: [archived DESIGN.md](./archive/erp/DESIGN.md).
> Preserve current layouts during refactoring; the archive is historical context.

---

## Core Principle

Every layout in the ERP follows a **three-zone layout**:
1. **Top Header (Navbar)** — dark background, department theme-colored bottom border
2. **Left Sidebar** — dark, fixed-width, tab navigation
3. **Main Content Area** — light background, scrollable

---

## Page Shell Structure

```jsx
<div className="min-h-screen bg-slate-50 flex flex-col font-sans">

  {/* Zone 1: Navbar */}
  <header className="bg-slate-900 shadow-lg border-b-4 border-{THEME}-600 z-20">
    <div className="max-w-full px-4 sm:px-6 py-3 flex justify-between items-center">
      {/* Left: Logo + Title */}
      {/* Right: User email + Sign Out button */}
    </div>
  </header>

  <div className="flex flex-1 overflow-hidden">

    {/* Zone 2: Sidebar */}
    <aside className="w-56 bg-slate-900 text-white flex-shrink-0 flex flex-col">
      <nav className="flex-1 py-4">
        {/* Tab buttons */}
      </nav>
      <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">
        Version / branding
      </div>
    </aside>

    {/* Zone 3: Main content */}
    <main className="flex-1 overflow-y-auto p-6 bg-slate-50">
      {/* Tab content */}
    </main>

  </div>
</div>
```

> [!IMPORTANT]
> `overflow-hidden` on the flex row + `overflow-y-auto` on `<main>` is the key pattern that prevents double-scrollbars. The sidebar never scrolls; only the content area scrolls.

---

## Department Theme Colors

Each department layout uses a unique Tailwind color throughout navbar border, active tab highlight, and primary action buttons.

| Department | Layout | Theme | Active Tab | Header Border |
|-----------|--------|-------|-----------|---------------|
| Admin | AdminPanel | `emerald` | `bg-emerald-600 border-r-4 border-emerald-300` | `border-b-4 border-emerald-600` |
| Production | ProductionLayout | `indigo` | `bg-indigo-600 border-r-4 border-indigo-300` | `border-b-4 border-indigo-600` |
| Quality | QualityLayout | `rose` | `bg-rose-600 border-r-4 border-rose-300` | `border-b-4 border-rose-600` |
| Store | StoreLayout | `amber` | `bg-amber-600 border-r-4 border-amber-300` | `border-b-4 border-amber-600` |
| Dispatch | DispatchLayout | `purple` | `bg-purple-600 border-r-4 border-purple-300` | `border-b-4 border-purple-600` |
| Purchase | PurchaseLayout | `cyan` | `bg-cyan-600 border-r-4 border-cyan-300` | `border-b-4 border-cyan-600` |
| Accounts | AccountsLayout | `teal` | `bg-teal-600 border-r-4 border-teal-300` | `border-b-4 border-teal-600` |
| HR | HrLayout | `pink` | `bg-pink-600 border-r-4 border-pink-300` | `border-b-4 border-pink-600` |
| NPD | NpdLayout | `orange` | `bg-orange-600 border-r-4 border-orange-300` | `border-b-4 border-orange-600` |

---

## Sidebar Tab Button

```jsx
<button
  onClick={() => setActiveTab('tab-id')}
  className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left
    ${activeTab === 'tab-id'
      ? 'bg-{THEME}-600 text-white border-r-4 border-{THEME}-300'
      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
    }`}
>
  <TabIcon size={17} className="flex-shrink-0" />
  <span>Tab Label</span>
  {activeTab === 'tab-id' && <ChevronRight size={14} className="ml-auto flex-shrink-0" />}
</button>
```

---

## Standard UI Components

### Section Header (inside tab content)
```jsx
<div className="bg-slate-100 border-b border-slate-200 px-6 py-4 flex items-center gap-3">
  <SomeIcon size={20} className="text-{THEME}-600" />
  <h2 className="text-base font-extrabold text-slate-800 uppercase tracking-widest">
    Section Title
  </h2>
</div>
```

### Card / Panel Wrapper
```jsx
<div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
  {/* Section header + content */}
</div>
```

### Primary Action Button
```jsx
<button className="px-5 py-2.5 bg-{THEME}-600 text-white font-bold rounded-md hover:bg-{THEME}-700 transition-colors text-sm flex items-center gap-2 shadow-sm">
  <PlusIcon size={15} /> Add New
</button>
```

### Secondary / Neutral Button
```jsx
<button className="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 text-white font-bold rounded-md text-sm flex items-center gap-2 shadow-sm border border-slate-600">
  <FileSpreadsheet size={16} /> Export
</button>
```

### Danger Button
```jsx
<button className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-md text-sm">
  Delete
</button>
```

### Form Input
```jsx
<input
  className="block w-full border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-{THEME}-500 focus:border-{THEME}-500 text-sm font-medium p-2.5 transition-colors shadow-sm"
/>
```

### Form Select
```jsx
<select className="block w-full border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-{THEME}-500 text-sm p-2.5">
  <option value="">-- Select --</option>
</select>
```

---

## Status Badge Colors

Used for status indicators across all modules:

| Status | Classes |
|--------|---------|
| Present / Accepted / Approved | `bg-green-100 text-green-800` |
| Half Day / Pending / In Transit | `bg-amber-100 text-amber-800` |
| Absent / Rejected / Cancelled | `bg-red-100 text-red-800` |
| Late / Amended | `bg-orange-100 text-orange-800` |
| Info / General | `bg-blue-100 text-blue-800` |
| Neutral / Default | `bg-slate-100 text-slate-700` |

**Badge component pattern:**
```jsx
<span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold
  ${status === 'Present' ? 'bg-green-100 text-green-800' :
    status === 'Absent'  ? 'bg-red-100 text-red-800'    :
    status === 'Half Day'? 'bg-amber-100 text-amber-800' :
                           'bg-slate-100 text-slate-700'}`}>
  {status}
</span>
```

---

## Tab Persistence Pattern

Every layout stores the active tab in `localStorage` to survive page refreshes:

```javascript
// Initialize from localStorage
const [activeTab, setActiveTab] = useState(
  () => localStorage.getItem('someActiveTab') || 'default-tab'
);

// Save on change
useEffect(() => {
  localStorage.setItem('someActiveTab', activeTab);
}, [activeTab]);
```

---

## Loading Spinner

Consistent loading indicator used across all tabs:
```jsx
<div className="py-16 text-center flex flex-col items-center gap-3 text-slate-400">
  <div className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-{THEME}-600 animate-spin" />
  <span className="text-sm font-medium">Loading records...</span>
</div>
```

---

## Empty State

When a table or list has no data:
```jsx
<div className="p-12 text-center text-slate-500 flex flex-col items-center gap-3">
  <SomeIcon size={48} className="text-slate-300" />
  <p className="text-lg font-semibold">No records found</p>
  <p className="text-sm">Start by adding your first entry.</p>
</div>
```

---

## Print Support

Production Report tab supports printing. Print-specific classes hide UI chrome:
```css
.no-print { display: none; }   /* applied in @media print */
```

Navigation and sidebar have `className="... no-print"` to be hidden when printing.

