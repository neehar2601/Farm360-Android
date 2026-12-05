export type GuideId = 'dashboard' | 'farm' | 'workers' | 'inventory' | 'finance' | 'more';

export type PreviewKind =
  | 'dash-range'
  | 'dash-kpis'
  | 'dash-workers'
  | 'dash-charts'
  | 'farm-card'
  | 'farm-add-crop'
  | 'farm-crop-card'
  | 'workers-stats'
  | 'workers-tabs'
  | 'workers-add'
  | 'workers-card'
  | 'inv-stats'
  | 'inv-add'
  | 'inv-card'
  | 'fin-filters'
  | 'fin-kpis'
  | 'fin-views';

export interface GuideStep {
  target: string;
  preview?: PreviewKind;
  emptyNote?: string;
  category: string;
  title: string;
  content: string;
  tip: string;
}

export interface GuideItem {
  text: string;
  tourStepIndex: number;
}

export interface PageGuide {
  id: GuideId;
  route: string;
  icon: string;
  name: string;
  whatItDoes: string;
  howToNavigate: GuideItem[];
  howToMakeEntries: GuideItem[];
  components: { name: string; desc: string; tourStepIndex: number }[];
  tourSteps: GuideStep[];
}

export const PAGE_GUIDES: Record<GuideId, PageGuide> = {
  dashboard: {
    id: 'dashboard',
    route: '/',
    icon: '📊',
    name: 'Farm Dashboard',
    whatItDoes:
      'Gives you a single-screen overview of your active farm — income, expenses (inventory + worker wages), net profit, stock value, workers present today, and 6-month trends.',
    howToNavigate: [
      { text: 'Tap the farm selector (🌾) in the top-right header to switch farms or add a new farm.', tourStepIndex: 0 },
      { text: 'Use the date range chips (This month, 3 months, This FY, All time) to filter KPIs.', tourStepIndex: 1 },
      { text: 'Tap Workers Today or any Active Crop card to jump straight to that screen.', tourStepIndex: 3 },
    ],
    howToMakeEntries: [
      { text: 'Dashboard KPIs calculate automatically from your Farm, Workers, Stock, and Finance entries.', tourStepIndex: 2 },
      { text: 'Tap "Workers today" to mark daily roll-call, or switch to the Farm / Stock tabs to record harvests, sales, or purchases.', tourStepIndex: 3 },
    ],
    components: [
      { name: '🌾 Farm Switcher', desc: 'Opens My Farms so you can add, edit, archive, or switch between farms.', tourStepIndex: 0 },
      { name: '📅 Date Range Filter', desc: 'Filters Income, Expenses, Net Profit, and Recent Activity by period.', tourStepIndex: 1 },
      { name: '📈 KPI Stat Cards', desc: 'Shows Income (green), Expense (red, inventory + labor wages), Net Profit/Loss, and Stock Value.', tourStepIndex: 2 },
      { name: '👷 Workers Today', desc: 'Displays how many active workers are marked Present/Half-day today and total labor cost.', tourStepIndex: 3 },
      { name: '📊 6-Month Charts', desc: 'Compares monthly Income vs Expense and monthly Harvest output.', tourStepIndex: 4 },
    ],
    tourSteps: [
      {
        target: 'header-farm-switcher',
        category: '🧭 Navigation',
        title: '1. Farm Switcher',
        content: 'Tap here anytime to add your first farm, edit farm details, or switch between multiple farms.',
        tip: 'Everything on the screen updates for the selected farm.',
      },
      {
        target: 'dash-range',
        preview: 'dash-range',
        emptyNote: 'Appears once you add a farm.',
        category: '🧭 Date Filter',
        title: '2. Period Selector',
        content: 'Switch between This month, 3 months, This FY (Apr–Mar), or All time to recalculate your financial KPIs.',
        tip: 'All dates in the app use DD-MM-YYYY format.',
      },
      {
        target: 'dash-kpis',
        preview: 'dash-kpis',
        emptyNote: 'Appears once you add a farm.',
        category: '📈 Farm Health',
        title: '3. Income, Expense & Stock KPIs',
        content: 'Track Total Income, Total Expense (inventory purchases + worker wages), Net Profit/Loss, and current Stock Value.',
        tip: 'These numbers update automatically whenever you log sales, stock buys, or worker attendance.',
      },
      {
        target: 'dash-workers',
        preview: 'dash-workers',
        emptyNote: 'Appears once you add a farm.',
        category: '👷 Daily Workforce',
        title: '4. Workers Today Shortcut',
        content: 'Shows how many workers are working today out of your active crew, plus total labor wage cost. Tap it to open Workers.',
        tip: 'Mark P / H / A daily so labor costs stay accurate in Finance.',
      },
      {
        target: 'dash-charts',
        preview: 'dash-charts',
        emptyNote: 'Scroll down or add a farm to see live 6-month charts.',
        category: '📊 Trends',
        title: '5. 6-Month Income vs Expense',
        content: 'Green bars show monthly income from crop and stock sales; red bars show monthly expenses (inventory + worker wages).',
        tip: 'Scroll further down to see Harvest trend, Active Crops, Out-of-Stock alerts, and Recent Activity.',
      },
    ],
  },

  farm: {
    id: 'farm',
    route: '/farm',
    icon: '🌾',
    name: 'Farm & Crops',
    whatItDoes:
      'Manages your active farm and every crop cycle — planting, harvesting, segregating into quality grades, and recording crop sales.',
    howToNavigate: [
      { text: 'Tap "Manage farms" on the top card to add, edit, archive, or restore farms.', tourStepIndex: 0 },
      { text: 'Use Active / Archived chips to toggle between growing crops and completed seasons.', tourStepIndex: 2 },
      { text: 'Tap any crop card to open Harvest, Segregate, and Sell actions.', tourStepIndex: 3 },
    ],
    howToMakeEntries: [
      { text: 'Step 1: Tap "+ Add crop" to register a crop with harvest unit and planting date (DD-MM-YYYY).', tourStepIndex: 1 },
      { text: 'Step 2: Open the crop card → tap "+ Harvest" when picking produce.', tourStepIndex: 3 },
      { text: 'Step 3: Tap "Segregate" to sort grades, record drying shrinkage, or dehusk/convert units (e.g. pieces → kg), then tap "Sell" from any (grade, unit) bucket.', tourStepIndex: 3 },
    ],
    components: [
      { name: '🏡 Active Farm Card', desc: 'Shows current farm location and area, with quick access to Manage Farms.', tourStepIndex: 0 },
      { name: '+ Add Crop Button', desc: 'Opens the form to add a seasonal or perennial crop.', tourStepIndex: 1 },
      { name: 'Active / Archived Tabs', desc: 'Switch between currently active crops and archived past seasons.', tourStepIndex: 2 },
      { name: '🌾 Crop Cards', desc: 'Tap a crop to view stock by grade, record harvests, segregate grades, and sell produce.', tourStepIndex: 3 },
    ],
    tourSteps: [
      {
        target: 'farm-card',
        preview: 'farm-card',
        emptyNote: 'Appears once you add a farm.',
        category: '📌 Farm Overview',
        title: '1. Active Farm & Manage Farms',
        content: 'Displays your selected farm’s name, location, and area. Tap "Manage farms" to add another farm or edit/archive this one.',
        tip: 'Archived farms keep all history intact and can be restored anytime.',
      },
      {
        target: 'farm-add-crop',
        preview: 'farm-add-crop',
        emptyNote: 'Appears once you add a farm.',
        category: '✍️ Add Entry',
        title: '2. Add a New Crop',
        content: 'Tap "+ Add crop" to enter Crop Name, Variety, Seasonal/Perennial type, Harvest Unit (kg, bags), and Planting Date (DD-MM-YYYY).',
        tip: 'You can edit crop details or archive a finished season anytime.',
      },
      {
        target: 'farm-tabs',
        preview: 'farm-add-crop',
        emptyNote: 'Appears once you add a farm.',
        category: '🧭 Filter',
        title: '3. Active vs Archived Crops',
        content: 'Switch between crops currently growing on the farm and completed archived seasons.',
        tip: 'Archiving hides old seasons without deleting their sales or harvest history.',
      },
      {
        target: 'farm-first-crop',
        preview: 'farm-crop-card',
        emptyNote: 'No crops added yet — here is how a crop card works:',
        category: '💰 Harvest & Sell',
        title: '4. Crop Card: Harvest, Grades & Sales',
        content: 'Tap any crop card to record Harvests, Segregate/Process (grade sorting, coffee drying shrinkage, or coconut dehusking pieces → kg), and record bucket-locked Sales into Finance.',
        tip: 'Stock is tracked per (grade, unit) bucket so you can sell raw pieces and dehusked kg independently.',
      },
    ],
  },

  workers: {
    id: 'workers',
    route: '/workers',
    icon: '👷',
    name: 'Workers & Payroll',
    whatItDoes:
      'Manages your farm crew, daily attendance (P / H / A), effective-dated wage history, advances, bonuses, adjustments, and Settle-and-Lock salary payouts.',
    howToNavigate: [
      { text: 'Top stat cards summarize Active workers, Working today, Unpaid wages, and Advances owed.', tourStepIndex: 0 },
      { text: 'Switch between Today & Overview, Monthly Grid, Payroll Ledger, and Archived.', tourStepIndex: 1 },
      { text: 'Tap any worker card to open Settle & Pay Salary, Advances, Bonuses, Adjustments, and Wage History.', tourStepIndex: 3 },
    ],
    howToMakeEntries: [
      { text: 'Step 1: Tap "+ Add worker" to register a worker with their daily wage (₹).', tourStepIndex: 2 },
      { text: 'Step 2: Tap P (Full), H (Half), or A (Absent) on a worker card to mark today’s attendance; tap "Tag / Details" to link Crop & Activity.', tourStepIndex: 3 },
      { text: 'Step 3: Open the worker → tap "Pay & Settle Salary" to deduct advances, pay cash, carry forward any remainder, and lock settled dates.', tourStepIndex: 3 },
    ],
    components: [
      { name: '📊 Workforce Summary Cards', desc: 'Live count of active workers, who is working today, unpaid balance, and advances.', tourStepIndex: 0 },
      { name: '🗂️ View Switcher', desc: 'Jump between Today roll-call, Monthly Calendar Grid (with 🔒 locked dates), Payroll Ledger, and Archived workers.', tourStepIndex: 1 },
      { name: '+ Add Worker Button', desc: 'Adds a worker and seeds their initial wage in wage history.', tourStepIndex: 2 },
      { name: 'P / H / A & Worker Card', desc: '1-tap attendance buttons for today; tap the card for Settle & Lock payouts, advances, bonuses, and wage changes.', tourStepIndex: 3 },
    ],
    tourSteps: [
      {
        target: 'workers-stats',
        preview: 'workers-stats',
        emptyNote: 'Appears once you add a farm.',
        category: '📊 Workforce KPIs',
        title: '1. Live Workforce & Payroll Totals',
        content: 'See how many workers are active, working today, total unpaid wages due, and total cash advances outstanding.',
        tip: 'Every attendance mark updates unpaid wages and Finance labor expense immediately.',
      },
      {
        target: 'workers-tabs',
        preview: 'workers-tabs',
        emptyNote: 'Appears once you add a farm.',
        category: '🧭 Views',
        title: '2. Roll-Call, Monthly Grid & Ledger',
        content: 'Use "Today & Overview" for quick daily marking, "Monthly Grid" to view/edit any date in a month, and "Payroll Ledger" for payout history.',
        tip: 'Dates on or before a salary settlement show 🔒 and cannot be edited accidentally.',
      },
      {
        target: 'workers-add-btn',
        preview: 'workers-add',
        emptyNote: 'Appears once you add a farm.',
        category: '✍️ Add Worker',
        title: '3. Add a Worker',
        content: 'Tap "+ Add worker" to enter Name, Role, Phone, and Daily Wage (₹). Later wage raises use an Effective From date and never re-price settled days.',
        tip: 'Duplicate active phone numbers on the same farm are prevented automatically.',
      },
      {
        target: 'workers-first-card',
        preview: 'workers-card',
        emptyNote: 'No workers added yet — here is how a worker card works:',
        category: '💸 Attendance & Payouts',
        title: '4. Mark P/H/A or Open for Salary Payout',
        content: 'Tap P, H, or A for today’s attendance, or "Wage / Tag" to set Daily vs Piece-Rate wage (qty × rate, e.g. 50 kg @ ₹12/kg) and assign Crop & Activity. Tap the worker card to Pay & Settle Salary, give Advances/Bonuses, or post Adjustments.',
        tip: 'Unpaid balances after a partial payout automatically carry forward into the next cycle.',
      },
    ],
  },

  inventory: {
    id: 'inventory',
    route: '/inventory',
    icon: '📦',
    name: 'Inventory / Stock',
    whatItDoes:
      'Tracks seeds, fertilisers, pesticides, fuel, tools, and packaging — maintaining live stock levels, weighted-average purchase cost, and crop usage tagging.',
    howToNavigate: [
      { text: 'Top KPIs show total Items, Out-of-stock count, and total Stock Value.', tourStepIndex: 0 },
      { text: 'Use Search and Category chips to filter stock items.', tourStepIndex: 1 },
      { text: 'Tap any item card to record Buy, Use, or Sell transactions.', tourStepIndex: 3 },
    ],
    howToMakeEntries: [
      { text: 'Step 1: Tap "+ Add item", choose a category (13 defaults + custom), enter Name and Unit.', tourStepIndex: 2 },
      { text: 'Step 2: Open the item → tap "Buy" when purchasing stock (updates Avg Cost and posts Finance Expense).', tourStepIndex: 3 },
      { text: 'Step 3: Tap "Use" when applying on the farm and tag Crop + Activity so Crop P&L includes material cost.', tourStepIndex: 3 },
    ],
    components: [
      { name: '📦 Stock KPIs', desc: 'Total items, out-of-stock alerts, and total value (quantity × average purchase cost).', tourStepIndex: 0 },
      { name: '🔍 Search & Categories', desc: 'Quickly find items by name or category.', tourStepIndex: 1 },
      { name: '+ Add Item Button', desc: 'Creates a new inventory item under any default or custom category.', tourStepIndex: 2 },
      { name: '📋 Item Card (Buy / Use / Sell)', desc: 'Tap an item to buy stock, log on-farm usage tagged to a crop, or resell surplus.', tourStepIndex: 3 },
    ],
    tourSteps: [
      {
        target: 'inv-stats',
        preview: 'inv-stats',
        emptyNote: 'Appears once you add a farm.',
        category: '📦 Stock Health',
        title: '1. Stock Summary & Value',
        content: 'Track total items, how many are out of stock, and your total inventory value based on weighted-average purchase cost.',
        tip: 'Out-of-stock items also appear on your Dashboard.',
      },
      {
        target: 'inv-search',
        preview: 'inv-stats',
        emptyNote: 'Appears once you add a farm.',
        category: '🧭 Filter',
        title: '2. Search & Category Chips',
        content: 'Type to search items by name or tap a category chip (Fertiliser, Pesticides, Seeds, Fuel, etc.) to filter.',
        tip: 'You can add custom categories inside the "+ Add item" form.',
      },
      {
        target: 'inv-add-btn',
        preview: 'inv-add',
        emptyNote: 'Appears once you add a farm.',
        category: '✍️ Add Item',
        title: '3. Add a Stock Item',
        content: 'Tap "+ Add item" to register any input you buy or consume (e.g. Urea, Neem Oil, Bags) with its unit (kg, litre, piece).',
        tip: 'New items start at 0 stock until you record your first Buy.',
      },
      {
        target: 'inv-first-card',
        preview: 'inv-card',
        emptyNote: 'No stock items added yet — here is how an item card works:',
        category: '🛒 Buy, Use & Sell',
        title: '4. Record Buy, Use, or Sell',
        content: 'Tap an item card to Buy (adds stock + Finance expense), Use (reduces stock + tags crop/activity for P&L), or Sell (reduces stock + Finance income).',
        tip: 'You can also re-tag Crop/Activity on any past Use transaction.',
      },
    ],
  },

  finance: {
    id: 'finance',
    route: '/finance',
    icon: '💰',
    name: 'Farm Finance',
    whatItDoes:
      'Brings together crop sales, inventory buys/sells, material usage, and worker labor wages into one automatic ledger — with Per-Crop P&L and Labor Activity breakdowns.',
    howToNavigate: [
      { text: 'Filter by Date Range and Crop (All crops, Untagged, or a single crop) at the top.', tourStepIndex: 0 },
      { text: 'Check Income, Total Expense, Net Profit, plus Labor Wages vs Inventory/Material split.', tourStepIndex: 1 },
      { text: 'Switch between Transactions, Crop P&L, and Labor Activities.', tourStepIndex: 2 },
    ],
    howToMakeEntries: [
      { text: 'Sales, stock purchases, and worker wages flow here automatically — and tap "+ Log Machine Rental / Expense" to record tractor/harvester rentals or hired services.', tourStepIndex: 1 },
      { text: 'Income comes from Crop Sales (Farm tab) and Inventory Sales (Stock tab); Expenses come from Inventory Purchases, Worker Attendance, and Machine Rentals.', tourStepIndex: 2 },
    ],
    components: [
      { name: '📅 Date & Crop Filters', desc: 'Filter all KPIs and lists by time period and crop.', tourStepIndex: 0 },
      { name: '💵 Financial KPIs & Cost Split', desc: 'Shows Income, Expense, Net Profit, and separates Labor Wages from Inventory/Material cost.', tourStepIndex: 1 },
      { name: '📊 Ledger / Crop P&L / Activities', desc: 'Switch between full transaction list, per-crop profit & margin %, and labor cost by activity.', tourStepIndex: 2 },
    ],
    tourSteps: [
      {
        target: 'fin-filters',
        preview: 'fin-filters',
        emptyNote: 'Appears once you add a farm.',
        category: '🧭 Filters',
        title: '1. Date & Crop Filters',
        content: 'Filter by This month, 3 months, This FY, or All time — and inspect either All crops, Untagged items, or a specific crop.',
        tip: 'For a single crop, expenses show Materials Used + Tagged Labor so bulk purchases are never double-counted.',
      },
      {
        target: 'fin-kpis',
        preview: 'fin-kpis',
        emptyNote: 'Appears once you add a farm.',
        category: '💵 P&L Summary',
        title: '2. Income, Expenses & Labor Split',
        content: 'See Total Income, Total Expense, and Net Profit/Loss, plus an immediate breakdown of Labor Wages vs Inventory/Material costs.',
        tip: 'Worker wages are priced accurately from each worker’s effective-dated wage history.',
      },
      {
        target: 'fin-views',
        preview: 'fin-views',
        emptyNote: 'Appears once you add a farm.',
        category: '📊 Detailed Views',
        title: '3. Transactions, Crop P&L & Labor Activities',
        content: 'Switch between the full chronological Ledger, per-crop Profit & Margin %, and Labor Cost grouped by farm activity (Plucking, Spray, etc.).',
        tip: 'Tap any crop in Crop P&L to open its harvest and sales details.',
      },
    ],
  },

  more: {
    id: 'more',
    route: '/more',
    icon: '⚙️',
    name: 'Settings & Guides',
    whatItDoes:
      'Manage your local farmer profile, farms, optional PIN/fingerprint app lock, relaunch interactive tours for any screen, and preview future modules.',
    howToNavigate: [
      { text: 'Use Account items to edit your Farmer Profile, manage My Farms, or configure App Lock.', tourStepIndex: 0 },
      { text: 'Use Interactive Guides to launch the spotlight tour on any tab or reset first-time tips.', tourStepIndex: 1 },
      { text: 'Scroll down to preview future-scope Demo screens (Service Providers, Bills, Marketplace, Cloud Sync).', tourStepIndex: 2 },
    ],
    howToMakeEntries: [
      { text: 'Tap "Farmer profile" to save your name, phone, email, and village locally.', tourStepIndex: 0 },
      { text: 'Tap "App lock" to set a 4–6 digit PIN and optional fingerprint unlock.', tourStepIndex: 0 },
    ],
    components: [
      { name: '👤 Account & Security', desc: 'Local profile, farm switcher/manager, and optional PIN + biometric app lock.', tourStepIndex: 0 },
      { name: '🎯 Interactive App Guides', desc: 'Launch the step-by-step spotlight tour for any screen or reset first-time prompts.', tourStepIndex: 1 },
      { name: '🚀 Future Scope (Demo)', desc: 'Preview-only screens for upcoming Service Provider, Billing, Marketplace, and Cloud Sync modules.', tourStepIndex: 2 },
    ],
    tourSteps: [
      {
        target: 'more-account',
        category: '👤 Account',
        title: '1. Profile, Farms & App Lock',
        content: 'Update your local farmer profile, manage multiple farms, or enable a 4–6 digit PIN and fingerprint lock.',
        tip: 'All data stays offline on this device.',
      },
      {
        target: 'more-guides',
        category: '🎯 Guides',
        title: '2. Relaunch Any Spotlight Tour',
        content: 'Tap any screen below to jump there and run its interactive spotlight tour pointing to every button and card.',
        tip: 'You can also tap "? Guide" in the top-left header of any screen anytime.',
      },
      {
        target: 'more-future',
        category: '🚀 Roadmap',
        title: '3. Future Scope Previews',
        content: 'Service Providers, Bills & Payments, Nursery Marketplace, and Cloud Sync are shown as demo previews for future releases.',
        tip: 'They never touch your local farm database.',
      },
    ],
  },
};
