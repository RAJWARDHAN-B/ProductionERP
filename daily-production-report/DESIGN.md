# UI Design System & Guidelines

This document outlines the standard design patterns, layouts, and themes for all layouts and dashboards across the application, referencing the clean, modern aesthetic established in the `AdminPanel.jsx`.

## 1. General Layout Structure

All primary layout components should follow a strict flexbox structure to ensure the sidebar and main content fill the viewport correctly without global scrollbars overriding local ones.

```jsx
<div className="min-h-screen bg-slate-50 flex flex-col font-sans">
  <header>...</header>
  <div className="flex flex-1 overflow-hidden">
    <aside>...</aside>
    <main className="flex-1 overflow-y-auto p-6 bg-slate-50">...</main>
  </div>
</div>
```

## 2. Top Header (Navbar) Style

The navbar is always dark (`bg-slate-900`) with a prominent bottom border that reflects the department's specific **Theme Color** (see Theme Colors section below).

**Styling Classes:**
```jsx
<header className="bg-slate-900 shadow-lg border-b-4 border-{THEME_COLOR}-600 z-20">
  <div className="max-w-full px-4 sm:px-6 py-3 flex justify-between items-center">
    {/* Left: Logo and Title */}
    <div className="flex items-center gap-4">
      <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700">
        <img src="/GABRIL-LOGO-removebg.png" alt="GABRIL" className="h-10 object-contain" />
      </div>
      <div>
        <h1 className="text-lg font-bold text-white tracking-wide leading-tight">System Administration</h1>
        <p className="text-xs text-{THEME_COLOR}-400 uppercase tracking-widest font-bold">Role Subtitle</p>
      </div>
    </div>
    
    {/* Right: User Info & Sign Out */}
    <div className="flex items-center gap-4">
      <div className="hidden md:flex flex-col text-right">
        <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Role</span>
        <span className="text-sm text-slate-200 font-bold">user@email.com</span>
      </div>
      <button className="bg-slate-800 hover:bg-red-600 transition-colors text-slate-200 px-4 py-2 rounded border border-slate-700 hover:border-red-600 flex items-center gap-2 text-sm font-bold">
        <LogOut size={16} /> Sign Out
      </button>
    </div>
  </div>
</header>
```

## 3. Sidebar and Tabs

The sidebar must be a dark, fixed-width column (`bg-slate-900`). The active tab uses the department's specific **Theme Color** for background highlight and a right border. Inactive tabs are muted and lighten on hover.

**Sidebar Wrapper:**
```jsx
<aside className="w-56 bg-slate-900 text-white flex-shrink-0 flex flex-col">
  <nav className="flex-1 py-4">
    {/* Tabs go here */}
  </nav>
  <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">
    Version Info / Branding
  </div>
</aside>
```

**Tab Buttons:**
* **Active Tab:** `bg-{THEME_COLOR}-600 text-white border-r-4 border-{THEME_COLOR}-300`
* **Inactive Tab:** `text-slate-400 hover:bg-slate-800 hover:text-white`
* **Base Tab Classes:** `w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left`

```jsx
<button className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${active ? 'bg-emerald-600 text-white border-r-4 border-emerald-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
  <Icon size={17} />
  <span>Tab Name</span>
  {active && <ChevronRight size={14} className="ml-auto" />}
</button>
```

## 4. Theme Colors by Department

To quickly differentiate dashboards, each layout will have a unique primary theme color. This color replaces `emerald` in the header border, active tab styles, and primary buttons inside the main content area.

* **Admin Panel:** Emerald (`emerald-600`, `emerald-400`, `emerald-300`)
* **Dashboard (General):** Blue (`blue-600`, `blue-400`, `blue-300`)
* **Production Layout:** Indigo (`indigo-600`, `indigo-400`, `indigo-300`)
* **Quality Layout:** Rose / Red (`rose-600`, `rose-400`, `rose-300`)
* **Store Layout:** Amber / Yellow (`amber-600`, `amber-400`, `amber-300`)
* **Dispatch Layout:** Purple (`purple-600`, `purple-400`, `purple-300`)
* **Purchase Layout:** Cyan (`cyan-600`, `cyan-400`, `cyan-300`)
* **Accounts Layout:** Teal (`teal-600`, `teal-400`, `teal-300`)
* **HR Layout:** Pink (`pink-600`, `pink-400`, `pink-300`)
* **NPD Layout:** Orange (`orange-600`, `orange-400`, `orange-300`)

## 5. Main Content Area & Clean UI Principles

The main content area (`<main className="flex-1 overflow-y-auto p-6 bg-slate-50">`) should be well-spaced and clean.

**Key UI Components:**

* **Section Headers:**
  Use for wrapping tables, forms, or distinctive sections within a tab.
  ```jsx
  <div className="bg-slate-100 border-b border-slate-200 px-6 py-4 flex items-center gap-3">
    <Icon size={20} className="text-{THEME_COLOR}-600" />
    <h2 className="text-base font-extrabold text-slate-800 uppercase tracking-widest">Title</h2>
  </div>
  ```

* **Cards / Panels:**
  Wrap content in white cards with subtle shadows and borders.
  ```jsx
  <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
    {/* Content */}
  </div>
  ```

* **Buttons (Primary):**
  Use the theme color for main calls to action.
  ```jsx
  <button className="px-5 py-2.5 bg-{THEME_COLOR}-600 text-white font-bold rounded-md hover:bg-{THEME_COLOR}-700 transition-colors text-sm flex items-center gap-2 shadow-sm">
    <Icon size={15} /> Action
  </button>
  ```

* **Inputs & Forms:**
  Clean borders, soft focus rings.
  ```jsx
  <input className="block w-full border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-{THEME_COLOR}-500 focus:border-{THEME_COLOR}-500 text-sm font-medium p-2.5 transition-colors shadow-sm" />
  ```

* **Badges:**
  Use predefined color variants for status indicators (e.g. `green`, `amber`, `red`, `blue`, `default`).

By adhering to this structure, the application will maintain a cohesive, clean, and highly usable interface across all modules while providing distinct visual cues for different departmental contexts.
