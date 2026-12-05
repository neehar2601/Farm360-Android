export type GuideId = 'dashboard' | 'farm' | 'workers' | 'inventory' | 'finance' | 'more';

export interface GuideStep {
  category: string;
  title: string;
  content: string;
  tip: string;
}

export interface PageGuide {
  id: GuideId;
  icon: string;
  name: string;
  whatItDoes: string;
  howToNavigate: string[];
  howToMakeEntries: string[];
  components: { name: string; desc: string }[];
  tourSteps: GuideStep[];
}

export const PAGE_GUIDES: Record<GuideId, PageGuide> = {
  dashboard: {
    id: 'dashboard',
    icon: '📊',
    name: 'Farm Dashboard',
    whatItDoes:
      'Gives you a single-screen overview of your active farm — income, expenses (inventory + worker wages), net profit, stock value, workers present today, 6-month trends, and out-of-stock alerts.',
    howToNavigate: [
      'Tap the farm name in the top-right header (🌾) anytime to switch farms or add a new farm.',
      'Use the date-range chips at the top (This month, 3 months, This FY, All time) to filter KPIs and recent activity.',
      'Tap "Workers today", "All crops", "Out of stock", or "Finance" to jump straight to that module.',
    ],
    howToMakeEntries: [
      'The dashboard calculates everything automatically from your Farm, Workers, Stock, and Finance entries.',
      'New to Farm360? Tap "Load Demo Farm (Sample Data)" on the empty screen or in the More tab to see a full working example right away.',
      'To enter your own data: add a Farm → add Crops & Workers → record Harvests, Stock buys/uses, and Daily Attendance.',
    ],
    components: [
      { name: '📈 KPI Cards', desc: 'Shows Income (green), Expense (red, including inventory buys & worker wages), Net Profit/Loss, and current Stock Value.' },
      { name: '👷 Workers Today', desc: 'Shows how many active workers are marked Present or Half-day today, plus total labor wage cost for the period.' },
      { name: '📊 6-Month Income vs Expense', desc: 'Green bars are monthly income (crop & inventory sales); red bars are monthly expenses (inventory buys & worker wages).' },
      { name: '🌾 Harvest Trend & Active Crops', desc: 'Tracks monthly harvest weight and lets you tap any active crop to record harvests, grades, or sales.' },
      { name: '⚠️ Out of Stock', desc: 'Highlights inventory items at 0 stock so you know what to restock next.' },
    ],
    tourSteps: [
      {
        category: '📌 Getting Started',
        title: '1. Switch or Create a Farm',
        content: 'Tap the farm name (🌾) in the top-right corner to add your farm, edit its area/location, or switch between multiple farms.',
        tip: 'All data stays 100% offline in your phone’s local SQLite database.',
      },
      {
        category: '📈 Farm Health',
        title: '2. Read Your KPIs & Date Filters',
        content: 'Pick "This month", "3 months", "This FY" (Apr–Mar), or "All time". Income, Expenses (Inventory + Labor), and Net Profit update immediately.',
        tip: 'Every sale, purchase, and attendance entry you record automatically updates these numbers.',
      },
      {
        category: '📊 Trends & Alerts',
        title: '3. Track Trends & Low Stock',
        content: 'Scroll down to compare 6-month income vs expenses, see monthly harvests, check who is working today, and spot out-of-stock items.',
        tip: 'Tap any crop or recent transaction card to jump straight to its details.',
      },
    ],
  },

  farm: {
    id: 'farm',
    icon: '🌾',
    name: 'Farm & Crops',
    whatItDoes:
      'Manages your farms and every crop cycle — from planting and area tracking to recording harvests, segregating into quality grades, and recording crop sales.',
    howToNavigate: [
      'Top card shows your active farm; tap "Manage farms" to add, edit, archive, or restore farms.',
      'Switch between "Active" and "Archived" crops using the chips.',
      'Tap any crop card to open its full detail screen (Harvest, Segregate, Sell, and stock by grade).',
    ],
    howToMakeEntries: [
      'Step 1: Tap "+ Add crop", enter Name, Variety, Seasonal/Perennial, Harvest Unit (kg, quintal, bags), and Planting Date in DD-MM-YYYY.',
      'Step 2: Open the crop and tap "+ Harvest" when you pick produce. Stock starts as "Unsegregated".',
      'Step 3 (Optional): Tap "Segregate" to sort Unsegregated stock into grades like Grade A, Grade B, or Bold.',
      'Step 4: Tap "Sell", pick the grade, quantity, and price per unit. Revenue is automatically added to Finance!',
    ],
    components: [
      { name: '🌾 Stock by Grade', desc: 'Live balance per grade = Harvested + Segregated In − Segregated Out − Sold. Prevents overselling.' },
      { name: '+ Harvest', desc: 'Records a harvest batch with quantity, DD-MM-YYYY date, and notes.' },
      { name: '🗂️ Segregate', desc: 'Moves quantity from Unsegregated (or any grade) into a target quality grade.' },
      { name: '💰 Sell', desc: 'Records a buyer sale; automatically credits income to Farm Finance and Crop P&L.' },
    ],
    tourSteps: [
      {
        category: '✍️ Step 1',
        title: 'Add a Crop',
        content: 'Tap "+ Add crop" to register what you are growing, its harvest unit (e.g. kg), and planting date (DD-MM-YYYY).',
        tip: 'Use Perennial for coffee/pepper/orchards and Seasonal for paddy/vegetables.',
      },
      {
        category: '✍️ Step 2',
        title: 'Record Harvests & Sort Grades',
        content: 'Open any crop and tap "+ Harvest". If you sort produce into Grade A / Grade B, tap "Segregate" to split the stock.',
        tip: 'Deleting a sale automatically returns that quantity back to stock.',
      },
      {
        category: '💰 Step 3',
        title: 'Sell Produce',
        content: 'Tap "Sell", choose the grade, quantity, and price per unit. The total is calculated automatically and posted to Finance.',
        tip: 'All dates use DD-MM-YYYY format (e.g. 05-12-2026).',
      },
    ],
  },

  workers: {
    id: 'workers',
    icon: '👷',
    name: 'Workers & Payroll',
    whatItDoes:
      'Tracks your farm workers, daily attendance (Present / Half-day / Absent), effective-dated wage history, advances, bonuses, adjustments, and Settle-and-Lock salary payouts.',
    howToNavigate: [
      'Top cards show Active workers, Working today, Total unpaid wages, and Advances owed.',
      'Use the 4 tabs: "Today & Overview" (quick daily roll-call), "Monthly Grid" (full calendar), "Payroll Ledger", and "Archived".',
      'Tap any worker card to open their detail page for Payouts, Advances, Bonuses, Adjustments, and Wage History.',
    ],
    howToMakeEntries: [
      'Step 1: Tap "+ Add worker" and enter Name, Role, Phone, and Daily Wage (₹).',
      'Step 2: On "Today & Overview", tap P (Full), H (Half), or A (Absent) to mark today’s attendance. Tap "Tag / Details" to link an Activity (Plucking, Spray, etc.) and Crop.',
      'Step 3: Use "Monthly Grid" to mark or edit past unsettled days. Locked settled days show 🔒.',
      'Step 4: Open a worker → tap "Pay & Settle Salary" to deduct advances, pay cash, carry forward any unpaid balance, and lock all attendance up to the payout date.',
    ],
    components: [
      { name: 'P / H / A Quick Buttons', desc: 'Marks today’s attendance in 1 tap (P = 1.0 day wage, H = 0.5 day wage, A = ₹0).' },
      { name: '🔒 Settle & Lock Payout', desc: 'Closes the cycle through the payment date, locks past attendance so numbers never shift, deducts advances, and carries unpaid balance into the next cycle.' },
      { name: '📈 Effective-Dated Wage History', desc: 'When you edit a worker’s daily wage, pick an Effective From date (DD-MM-YYYY). Past settled days keep their historical rate!' },
      { name: '± Adjustments, Advances & Bonuses', desc: 'Give cash advances (tracked in Advance balance), award bonuses, or post +/- adjustments for next-cycle corrections.' },
    ],
    tourSteps: [
      {
        category: '✍️ Daily Roll-Call',
        title: '1. Mark Attendance in 1 Tap',
        content: 'Tap P, H, or A right on each worker’s card for today. Tap "Tag / Details" to assign the work to a specific Crop and Activity (like Plucking or Spray).',
        tip: 'Tagging a crop feeds directly into that crop’s Profit & Loss in Finance!',
      },
      {
        category: '📅 Monthly Grid',
        title: '2. Back-Date or Review Any Month',
        content: 'Switch to "Monthly Grid" and tap any date cell to mark or change attendance. Days already paid & settled show a 🔒 lock.',
        tip: 'Future dates and settled dates are protected from accidental edits.',
      },
      {
        category: '💸 Settle & Lock',
        title: '3. Pay Salary & Carry Forward',
        content: 'Tap a worker → "Pay & Settle Salary". Review Unsettled Gross + Bonus + Carry-in, choose how much Advance to deduct, and enter Cash Paid.',
        tip: 'Any remaining unpaid amount automatically carries forward to the next cycle as Carry-in.',
      },
    ],
  },

  inventory: {
    id: 'inventory',
    icon: '📦',
    name: 'Inventory / Stock',
    whatItDoes:
      'Tracks seeds, fertilisers, pesticides, fuel, tools, and packaging — maintaining live stock quantities, weighted-average unit cost, and crop/activity usage tagging.',
    howToNavigate: [
      'Top cards show total Items, Out of stock count, and total Stock Value.',
      'Use Search or Category chips to filter items quickly.',
      'Tap any item to open its detail page for Buy, Use, Sell, and full transaction history.',
    ],
    howToMakeEntries: [
      'Step 1: Tap "+ Add item", choose a category (or create your own), enter Name and Unit (kg, litre, bag, piece).',
      'Step 2: Open the item → tap "Buy" when purchasing stock. This increases stock, updates Avg Cost, and posts an Expense in Finance.',
      'Step 3: Tap "Use" when applying material on the farm (e.g. fertiliser on Coffee). Stock decreases (no duplicate cash expense), and the material cost is attributed to that crop’s P&L.',
      'Step 4: Tap "Sell" if you resell surplus stock — reduces stock and posts Income to Finance.',
    ],
    components: [
      { name: '🛒 Buy', desc: 'Adds stock, recalculates weighted-average purchase cost, and records an Inventory Purchase expense in Finance.' },
      { name: '🌱 Use', desc: 'Records on-farm consumption with optional Crop & Activity tags. Reduces stock without double-counting cash expense.' },
      { name: '🏷️ Tag Usage', desc: 'On any Use row in history, tap "Tag to crop" later to link or update its crop and activity.' },
      { name: '💰 Sell', desc: 'Records resale of stock and credits income to Finance.' },
    ],
    tourSteps: [
      {
        category: '✍️ Step 1',
        title: 'Add Stock Items',
        content: 'Tap "+ Add item" to register fertilisers, sprays, seeds, or fuel. 13 standard farm categories are preloaded, and you can add custom ones.',
        tip: 'Pick the unit you buy and use in (e.g. kg, litre, bag).',
      },
      {
        category: '🛒 Step 2',
        title: 'Record Purchases (Buy)',
        content: 'Tap an item → "Buy". Enter quantity, price per unit, and DD-MM-YYYY date. Farm360 automatically calculates your weighted-average cost.',
        tip: 'Purchases automatically appear as Expenses on Finance and Dashboard.',
      },
      {
        category: '🌱 Step 3',
        title: 'Record On-Farm Usage (Use)',
        content: 'When applying inputs to a crop, tap "Use" and pick the Crop and Activity (e.g. Fertilisation).',
        tip: 'Crop P&L prices your used materials at the item’s average cost so you know true per-crop profitability.',
      },
    ],
  },

  finance: {
    id: 'finance',
    icon: '💰',
    name: 'Farm Finance',
    whatItDoes:
      'Combines all crop sales, inventory purchases/sales, material usage, and worker labor wages into one ledger — with per-crop Profit & Loss and per-activity labor breakdowns.',
    howToNavigate: [
      'Filter by Date Range (This month, 3 months, This FY, All time) and by Crop (All crops, Untagged, or a specific crop).',
      'Switch between 3 views: "Transactions" (full ledger), "Crop P&L" (profit & margin per crop), and "Labor Activities" (days & cost by activity).',
    ],
    howToMakeEntries: [
      'Finance is completely automatic — you never have to double-enter numbers here!',
      'To add Income: sell a crop (Farm tab) or sell stock (Stock tab).',
      'To add Expenses: buy stock (Stock tab) or mark worker attendance (Workers tab).',
    ],
    components: [
      { name: '💵 Summary & Expense Split', desc: 'Shows Income, Total Expense, Net Profit/Loss, plus a direct split between Labor Wages and Inventory/Material costs.' },
      { name: '📜 Transactions Ledger', desc: 'Chronological list of every Crop Sale, Inventory Buy/Sell, Material Use, and Daily Labor Wage.' },
      { name: '🌾 Crop P&L', desc: 'Per-crop Revenue minus Material Used (at avg cost) minus Tagged Labor Wages = Net Profit & Margin %.' },
      { name: '🛠️ Labor Activities', desc: 'Shows total worker-days and wage cost grouped by activity (Plucking, Spray, Fertilisation, etc.) and crop.' },
    ],
    tourSteps: [
      {
        category: '📊 Overview',
        title: '1. Farm-Wide vs Single-Crop View',
        content: 'On "All crops", Expenses = Inventory Purchases + Worker Wages. Pick a single crop to see that crop’s exact Revenue, Materials Used, and Tagged Labor.',
        tip: 'This avoids double-counting bulk stock purchases when viewing one crop.',
      },
      {
        category: '🌾 Profitability',
        title: '2. Check Crop P&L',
        content: 'Switch to "Crop P&L" to compare every crop’s revenue, material cost, labor wages, net profit, and margin %.',
        tip: 'Tap any crop card in Crop P&L to open its harvest and sales history.',
      },
      {
        category: '🛠️ Cost Drivers',
        title: '3. Inspect Labor Activities',
        content: 'Switch to "Labor Activities" to see which farm operations (Plucking, Spraying, Irrigation) cost the most in labor.',
        tip: 'Tag attendance with activities in the Workers tab for accurate breakdowns.',
      },
    ],
  },

  more: {
    id: 'more',
    icon: '⚙️',
    name: 'Profile, Farms & Guides',
    whatItDoes:
      'Manage your farmer profile, add/switch/archive farms, enable PIN or fingerprint app lock, load the 1-click Demo Farm, and preview upcoming modules.',
    howToNavigate: [
      'Use Account items for Farmer profile, My farms, and App lock.',
      'Use Help & Demo to open any page guide, reset first-time tips, or load sample Demo Farm data.',
      'Scroll down to preview Demo-only future modules (Service providers, Bills, Marketplace, Cloud sync).',
    ],
    howToMakeEntries: [
      'Tap "Farmer profile" to save your name, phone, email, and village locally.',
      'Tap "App lock" to set a 4–6 digit PIN and optional fingerprint unlock.',
      'Tap "Load Demo Farm" to try the entire app with realistic coffee & pepper plantation data.',
    ],
    components: [
      { name: '👤 Farmer Profile', desc: 'Stores your local farmer details (no login required).' },
      { name: '🔒 App Lock', desc: 'Optional PIN + biometric lock whenever you reopen the app.' },
      { name: '🌾 Load Demo Farm', desc: 'Creates a sample farm with crops, workers, attendance, payroll, and stock so you can explore every screen.' },
      { name: '🚀 Future Scope (Demo)', desc: 'Preview-only screens for Service Providers, Billing, Nursery Marketplace, and Cloud Sync.' },
    ],
    tourSteps: [
      {
        category: '💡 Try Sample Data',
        title: '1. Load the Demo Farm',
        content: 'Tap "Load Demo Farm (Sample Data)" to create a realistic sample plantation with crops, workers, inventory, and finances.',
        tip: 'You can switch back to your real farm or archive the demo farm anytime under "My farms".',
      },
      {
        category: '🔒 Security',
        title: '2. Optional PIN & Fingerprint',
        content: 'Open "App lock" to protect your farm records with a 4–6 digit PIN and your phone’s fingerprint/face unlock.',
        tip: 'All data is stored privately on your device.',
      },
    ],
  },
};
