export interface TelegramAnnouncementDestination {
  chatId: string;
  topicId: string;
}

export interface TelegramAnnouncementSettings {
  id: string;
  enabled: boolean;
  destinations: TelegramAnnouncementDestination[];
  text: string;
  imageUrl: string;
  intervalMinutes: number;
  updatedAt: number;
  nextRunAt: number | null;
  lastSentAt: number | null;
  lastError: string;
}

export const DEFAULT_TELEGRAM_ANNOUNCEMENT: TelegramAnnouncementSettings = {
  id: 'default',
  enabled: false,
  destinations: [],
  text: [
    '🚀 NEW FEATURE ALERT! 💙',
    '',
    'You can now generate your own Referral Link QR Code, download it, and share it with anyone!',
    '',
    '💸 Share your QR code, invite friends, and earn 20% COMMISSION from every direct referral shoe purchase!',
    '',
    'The more you share, the more you earn! 💰',
    '',
    'STEPM MOVEMENT — MAKE EVERY MOVE MATTER! 👟💙',
  ].join('\n'),
  imageUrl: '',
  intervalMinutes: 60,
  updatedAt: 0,
  nextRunAt: null,
  lastSentAt: null,
  lastError: '',
};

export const TELEGRAM_ANNOUNCEMENT_INTERVAL_OPTIONS = [
  { minutes: 15, label: 'Every 15 minutes' },
  { minutes: 30, label: 'Every 30 minutes' },
  { minutes: 60, label: 'Every hour' },
  { minutes: 120, label: 'Every 2 hours' },
  { minutes: 360, label: 'Every 6 hours' },
  { minutes: 720, label: 'Every 12 hours' },
  { minutes: 1440, label: 'Every 24 hours' },
] as const;
