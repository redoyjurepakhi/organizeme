export type EntryType = 'note' | 'todo' | 'earning' | 'expense' | 'emergency' | 'due';

export interface Entry {
  id: string;
  type: EntryType;
  title: string;
  content: string;
  amount?: number;
  category: string;
  date: string;
  status?: 'pending' | 'completed';
  isEmergency?: boolean;
  dueType?: 'payable' | 'receivable';
  reminderAt?: string; // ISO string
  hasNotified?: boolean;
  createdAt: string;
}

export type CurrencyCode = 'USD' | 'EUR' | 'INR' | 'BDT' | 'BRL' | 'USDT';

export type ContactType = 'customer' | 'supplier';

export interface Contact {
  id: string;
  name: string;
  phoneNumber?: string;
  type: ContactType;
  totalDue: number; // For keeping track of collective dues
}

export interface Settings {
  currency: CurrencyCode;
  notificationsEnabled: boolean;
  contacts: Contact[];
}

export interface Category {
  id: string;
  name: string;
  color: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}
