export interface FutureModule {
  slug: string; icon: string; title: string; summary: string; description: string;
  sample: { title: string; subtitle: string; value?: string }[];
}

/** Demo-only modules: static sample data, clearly labelled, no database access. */
export const FUTURE_MODULES: FutureModule[] = [
  {
    slug: 'workers', icon: '👷', title: 'Workers & attendance', summary: 'Daily attendance, wages and payouts',
    description: 'Track workers, mark daily attendance, accrue wages per day and settle payouts or advances.',
    sample: [
      { title: 'Ramesh K.', subtitle: 'Present 22/26 days · ₹500/day', value: '₹11,000' },
      { title: 'Lakshmi B.', subtitle: 'Present 25/26 days · ₹450/day', value: '₹11,250' },
      { title: 'Suresh M.', subtitle: 'Advance ₹2,000 pending', value: '₹8,500' },
    ],
  },
  {
    slug: 'service-providers', icon: '🚜', title: 'Service providers', summary: 'Book tractors, sprayers and labour teams',
    description: 'Browse nearby service providers, hold a booking slot and confirm with the provider.',
    sample: [
      { title: 'Green Fields Tractors', subtitle: 'Ploughing · 4.6★ · 8 km', value: '₹900/hr' },
      { title: 'AgroSpray Co.', subtitle: 'Drone spraying · 4.8★ · 12 km', value: '₹350/acre' },
      { title: 'Harvest Hands', subtitle: 'Labour team of 10 · 4.4★ · 5 km', value: '₹6,000/day' },
    ],
  },
  {
    slug: 'billing', icon: '🧾', title: 'Bills & payments', summary: 'Service invoices, approvals and receipts',
    description: 'Review invoices raised by providers, approve or dispute them and pay in cash or online.',
    sample: [
      { title: 'INV-2026-0042', subtitle: 'Green Fields Tractors · Issued', value: '₹7,200' },
      { title: 'INV-2026-0039', subtitle: 'AgroSpray Co. · Paid', value: '₹4,550' },
    ],
  },
  {
    slug: 'marketplace', icon: '🌿', title: 'Nursery & input marketplace', summary: 'Buy saplings, seeds and inputs',
    description: 'Order quality saplings and inputs from verified nurseries and depots.',
    sample: [
      { title: 'Arabica S795 saplings', subtitle: 'Coorg Nursery · min 100', value: '₹14/plant' },
      { title: 'Neem cake 50kg', subtitle: 'Kisan Depot', value: '₹1,150' },
    ],
  },
  {
    slug: 'cloud-sync', icon: '☁️', title: 'Cloud backup & sync', summary: 'Back up and use on several devices',
    description: 'Planned: sign in, back up the local database and sync changes across devices with the Farm360 cloud.',
    sample: [
      { title: 'Last backup', subtitle: 'Not available in the standalone version' },
      { title: 'Devices', subtitle: 'This device only' },
    ],
  },
];
