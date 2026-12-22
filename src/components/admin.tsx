import React, { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Activity,
  BadgeCheck,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LayoutDashboard,
  KeyRound,
  LoaderCircle,
  LogOut,
  Menu,
  Megaphone,
  OctagonAlert,
  Percent,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Footprints,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { getApiBaseUrl } from '../services/api';
import type { RunnerPrice, RunnerRules } from '../services/api';
import { DEFAULT_ANNOUNCEMENT, type AnnouncementContent } from '../types/announcement';
import {
  DEFAULT_TELEGRAM_ANNOUNCEMENT,
  TELEGRAM_ANNOUNCEMENT_INTERVAL_OPTIONS,
  type TelegramAnnouncementDestination,
  type TelegramAnnouncementSettings,
} from '../types/telegramAnnouncement';

type AdminScreen = 'login' | 'setup' | 'verify' | 'dashboard';
type TransactionType = 'deposit' | 'withdrawal';
type DateRange = '24h' | '7d' | '30d' | 'all';
type AdminRole = 'admin' | 'staff';
type AdminView = 'overview' | TransactionType | 'runner-purchases' | 'profile' | 'security' | 'staff-team' | 'runner-pricing' | 'runner' | 'announcement' | 'telegram-announcement' | 'vrs' | 'runner-cooldowns';

interface AdminTransaction {
  id: string;
  type: TransactionType;
  status: string;
  amount: number;
  method: string;
  createdAt: string;
  userId: string;
  username: string;
  phoneNumber: string;
  steporaId: string;
  fee?: number;
  payoutAmount?: number;
  totalDeducted?: number;
  accountHolder?: string;
  accountNumber?: string;
  referenceNo?: string;
}

interface AdminTeamMember {
  email: string;
  role: AdminRole;
  status: 'active' | 'disabled';
  createdAt: string;
}

interface AdminRunnerPurchase {
  id: string;
  runnerName: string;
  serial: string;
  createdAt: string;
  amount: number;
  username: string;
  phoneNumber: string;
  steporaId: string;
}

interface AdminUserProfile {
  username: string;
  userId: string;
  steporaId: string;
  referralCode: string;
  invitedBy: {
    username: string;
    userId: string;
    steporaId: string;
  } | null;
  directReferrals: Array<{
    userId: string;
    username: string;
    steporaId: string;
    createdAt: string;
  }>;
  referralRewards: Array<{
    id: string;
    referredUserId: string;
    referredUsername: string;
    referredSteporaId: string;
    runnerId: string;
    generation: number;
    amount: number;
    createdAt: string;
  }>;
  status: string;
  ownedRunners: Array<{ id: string; runnerId: string; serial: string; purchasedAt: number }>;
  transactions: Array<{
    id: string;
    type: 'deposit' | 'withdrawal';
    status: string;
    amount: number;
    createdAt: string;
    method: string;
  }>;
  activeWorkout: {
    status: string;
    isTracking: boolean;
    isPaused: boolean;
    pendingFinish: boolean;
    distanceKm: number;
    elapsedSeconds: number;
    tokensEarned: number;
    lastUpdated: number;
    runnerIds?: string[];
    runners?: string[];
  } | null;
  pastTracks: Array<{
    id: string;
    startedAt: string;
    completedAt: string;
    distanceKm: number;
    earned: number;
    claimed: boolean;
    runnerIds?: string[];
    runners?: string[];
  }>;
}

interface AdminActiveWorkout {
  userId: string;
  username: string;
  steporaId: string;
  status: string;
  isTracking: boolean;
  isPaused: boolean;
  pendingFinish: boolean;
  distanceKm: number;
  elapsedSeconds: number;
  tokensEarned: number;
  lastUpdated: number;
}

interface AdminVrsStake {
  userId: string;
  username: string;
  steporaId: string;
  runners: string[];
  dailyReward: number;
  startedAt: string;
  nextRewardAt: string;
}

interface AdminVrsReward {
  id: string;
  userId: string;
  username: string;
  steporaId: string;
  runners: string[];
  amount: number;
  periods: number;
  createdAt: string;
}

interface AdminRunnerCooldown {
  id: string;
  userId: string;
  username: string;
  steporaId: string;
  runnerId: string;
  runnerName: string;
  serial: string;
  cooldownKey: string;
  expiresAt: number;
}

interface AdminApiResponse {
  success: boolean;
  message?: string;
}

const SESSION_KEY = 'stepora_admin_session';
const currency = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const getTelegramDestinationKey = (destination: TelegramAnnouncementDestination) => (
  `${destination.chatId}\u0000${destination.topicId}`
);
const getTelegramDestinationLabel = (destination: TelegramAnnouncementDestination) => (
  destination.topicId
    ? `${destination.chatId} · Topic ${destination.topicId}`
    : destination.chatId
);
const runnerNames: Record<string, string> = {
  'snk-1': 'Cyber Aero Walker',
  'snk-2': 'Bio Surge Trainer',
  'snk-3': 'Cobalt Aero Jogger',
  'snk-4': 'Vortex Blaze Sprint',
  '1': 'Cyber Aero Walker',
  '2': 'Bio Surge Trainer',
  '3': 'Cobalt Aero Jogger',
  '4': 'Vortex Blaze Sprint',
};

async function adminRequest<T>(
  endpoint: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include',
  });
  const result = await response.json().catch(() => null) as (AdminApiResponse & T) | null;
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || `Request failed (${response.status}).`);
  }
  return result as T;
}

function isSuccessfulStatus(status: string): boolean {
  return ['paid', 'completed', 'success', 'successful'].includes(status.toLowerCase());
}

function StatusPill({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const style = isSuccessfulStatus(normalized)
    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
    : ['failed', 'rejected', 'cancelled', 'expired'].includes(normalized)
      ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
      : 'border-amber-500/30 bg-amber-500/10 text-amber-300';

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${style}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

function getImageTypeLabel(url: string): string {
  if (!url) return '';
  if (url.startsWith('data:image/gif')) return 'GIF (Animated)';
  if (url.startsWith('data:image/png')) return 'PNG Image';
  if (url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg')) return 'JPEG Image';
  if (url.startsWith('data:image/webp')) return 'WebP Image';
  if (url.startsWith('data:image/svg+xml')) return 'SVG Vector';
  if (/\.gif($|\?)/i.test(url)) return 'GIF (Animated)';
  if (/\.png($|\?)/i.test(url)) return 'PNG Image';
  if (/\.(jpe?g)($|\?)/i.test(url)) return 'JPEG Image';
  if (/\.webp($|\?)/i.test(url)) return 'WebP Image';
  if (/\.svg($|\?)/i.test(url)) return 'SVG Vector';
  if (url.startsWith('http')) return 'Web URL';
  if (url.startsWith('/')) return 'Local Path';
  return 'Custom Image';
}

function TrendChart({ transactions }: { transactions: AdminTransaction[] }) {
  const series = useMemo(() => {
    const today = new Date();
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (6 - index));
      date.setHours(0, 0, 0, 0);
      return { date, deposits: 0, withdrawals: 0 };
    });

    for (const transaction of transactions) {
      const timestamp = Date.parse(transaction.createdAt);
      if (!Number.isFinite(timestamp)) continue;
      const bucket = days.find((day, index) => {
        const nextDay = days[index + 1]?.date.getTime() ?? Date.now() + 86_400_000;
        return timestamp >= day.date.getTime() && timestamp < nextDay;
      });
      if (!bucket) continue;
      if (transaction.type === 'deposit') bucket.deposits += transaction.amount;
      else bucket.withdrawals += transaction.amount;
    }

    const max = Math.max(1, ...days.flatMap((day) => [day.deposits, day.withdrawals]));
    return days.map((day, index) => ({
      ...day,
      x: 40 + index * 100,
      depositY: 166 - (day.deposits / max) * 130,
      withdrawalY: 166 - (day.withdrawals / max) * 130,
    }));
  }, [transactions]);

  const depositPath = series.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.depositY}`).join(' ');
  const withdrawalPath = series.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.withdrawalY}`).join(' ');

  return (
    <div className="min-w-0 rounded-xl border border-[#1e3a78] bg-[#081b3d] p-4">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">Transaction volume</h3>
          <p className="mt-1 text-[11px] text-[#817c79]">Last 7 days · PHP</p>
        </div>
        <ChartNoAxesCombined className="h-4 w-4 text-[#f15408]" />
      </div>
      <svg className="h-48 w-full overflow-visible" viewBox="0 0 680 210" role="img" aria-label="Deposit and withdrawal volume over the last seven days">
        {[36, 79, 122, 165].map((y) => (
          <line key={y} x1="40" x2="640" y1={y} y2={y} stroke="#352a26" strokeDasharray="4 5" />
        ))}
        <path d={depositPath} fill="none" stroke="#15965b" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        <path d={withdrawalPath} fill="none" stroke="#ef4b05" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {series.map((point) => (
          <text key={point.date.toISOString()} x={point.x} y="195" textAnchor="middle" fill="#817c79" fontSize="10">
            {point.date.toLocaleDateString(undefined, { weekday: 'short' })}
          </text>
        ))}
      </svg>
      <div className="mt-1 flex justify-center gap-5 text-xs">
        <span className="flex items-center gap-2 text-emerald-400"><i className="h-2 w-2 rounded-full bg-emerald-500" />Deposits</span>
        <span className="flex items-center gap-2 text-orange-500"><i className="h-2 w-2 rounded-full bg-orange-500" />Withdrawals</span>
      </div>
    </div>
  );
}

export const Admin: React.FC = () => {
  const [screen, setScreen] = useState<AdminScreen>(() => sessionStorage.getItem(SESSION_KEY) ? 'dashboard' : 'login');
  const [stageToken, setStageToken] = useState('');
  const [sessionToken, setSessionToken] = useState(() => sessionStorage.getItem(SESSION_KEY) || '');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AdminRole | null>(null);
  const [password, setPassword] = useState('');
  const [isLoginPasswordVisible, setIsLoginPasswordVisible] = useState(false);
  const [code, setCode] = useState('');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
  const [manualEntryKey, setManualEntryKey] = useState('');
  const [transactions, setTransactions] = useState<AdminTransaction[]>([]);
  const [runnerPurchases, setRunnerPurchases] = useState<AdminRunnerPurchase[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<number | null>(null);
  const [teamMembers, setTeamMembers] = useState<AdminTeamMember[]>([]);
  const [isLoadingTeam, setIsLoadingTeam] = useState(false);
  const [teamRefreshKey, setTeamRefreshKey] = useState(0);
  const [activeView, setActiveView] = useState<AdminView>('overview');
  const [dateRange, setDateRange] = useState<DateRange>('7d');
  const [depositUserIdSearch, setDepositUserIdSearch] = useState('');
  const [withdrawalUserIdSearch, setWithdrawalUserIdSearch] = useState('');
  const [runnerPurchaseUserIdSearch, setRunnerPurchaseUserIdSearch] = useState('');
  const [profileSearchInput, setProfileSearchInput] = useState('');
  const [profileLookupId, setProfileLookupId] = useState('');
  const [userProfile, setUserProfile] = useState<AdminUserProfile | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [activeWorkouts, setActiveWorkouts] = useState<AdminActiveWorkout[]>([]);
  const [isLoadingActiveWorkouts, setIsLoadingActiveWorkouts] = useState(false);
  const [activeWorkoutsError, setActiveWorkoutsError] = useState('');
  const [activeVrs, setActiveVrs] = useState<AdminVrsStake[]>([]);
  const [vrsRewardHistory, setVrsRewardHistory] = useState<AdminVrsReward[]>([]);
  const [isLoadingVrs, setIsLoadingVrs] = useState(false);
  const [vrsError, setVrsError] = useState('');
  const [vrsRefreshKey, setVrsRefreshKey] = useState(0);
  const [runnerCooldowns, setRunnerCooldowns] = useState<AdminRunnerCooldown[]>([]);
  const [isLoadingRunnerCooldowns, setIsLoadingRunnerCooldowns] = useState(false);
  const [runnerCooldownsError, setRunnerCooldownsError] = useState('');
  const [runnerCooldownsRefreshKey, setRunnerCooldownsRefreshKey] = useState(0);
  const [runnerCooldownSerialSearch, setRunnerCooldownSerialSearch] = useState('');
  const [removingRunnerCooldownId, setRemovingRunnerCooldownId] = useState('');
  const [profileRefreshKey, setProfileRefreshKey] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordCode, setPasswordCode] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState<AdminRole>('staff');
  const [staffPassword, setStaffPassword] = useState('');
  const [confirmStaffPassword, setConfirmStaffPassword] = useState('');
  const [staffCode, setStaffCode] = useState('');
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [reviewingWithdrawalId, setReviewingWithdrawalId] = useState('');
  const [withdrawalReferenceNumbers, setWithdrawalReferenceNumbers] = useState<Record<string, string>>({});
  const [runnerPrices, setRunnerPrices] = useState<Record<string, RunnerPrice>>({});
  const [selectedPriceRunner, setSelectedPriceRunner] = useState('snk-1');
  const [originalPriceInput, setOriginalPriceInput] = useState('500');
  const [newPriceInput, setNewPriceInput] = useState('500');
  const [discountInput, setDiscountInput] = useState('0');
  const [isLoadingRunnerPrices, setIsLoadingRunnerPrices] = useState(false);
  const [isSavingRunnerPrice, setIsSavingRunnerPrice] = useState(false);
  const [runnerRules, setRunnerRules] = useState<RunnerRules | null>(null);
  const [selectedRuleRunner, setSelectedRuleRunner] = useState('snk-1');
  const [runnerEarningInput, setRunnerEarningInput] = useState('8.4');
  const [runnerKmLimitInput, setRunnerKmLimitInput] = useState('6');
  const [runnerHealthLimitInput, setRunnerHealthLimitInput] = useState('10');
  const [runnerRepairCostInput, setRunnerRepairCostInput] = useState('10');
  const [isLoadingRunnerRules, setIsLoadingRunnerRules] = useState(false);
  const [isSavingRunnerRule, setIsSavingRunnerRule] = useState(false);
  const [grantRunnerUserId, setGrantRunnerUserId] = useState('');
  const [grantRunnerType, setGrantRunnerType] = useState('snk-1');
  const [isGrantingRunner, setIsGrantingRunner] = useState(false);
  const [announcement, setAnnouncement] = useState<AnnouncementContent>(DEFAULT_ANNOUNCEMENT);
  const [isLoadingAnnouncement, setIsLoadingAnnouncement] = useState(false);
  const [isSavingAnnouncement, setIsSavingAnnouncement] = useState(false);
  const announcementImageInputRef = useRef<HTMLInputElement>(null);
  const [announcementImageError, setAnnouncementImageError] = useState('');
  const [isProcessingAnnouncementImage, setIsProcessingAnnouncementImage] = useState(false);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [telegramAnnouncements, setTelegramAnnouncements] = useState<TelegramAnnouncementSettings[]>([]);
  const [persistedTelegramDestinationKeys, setPersistedTelegramDestinationKeys] = useState<string[]>([]);
  const [telegramDestinations, setTelegramDestinations] = useState<TelegramAnnouncementDestination[]>([]);
  const [newTelegramDestination, setNewTelegramDestination] = useState('');
  const [newTelegramTopicId, setNewTelegramTopicId] = useState('');
  const [isSavingTelegramDestination, setIsSavingTelegramDestination] = useState(false);
  const [activeTelegramAnnouncementId, setActiveTelegramAnnouncementId] = useState('');
  const [isLoadingTelegramAnnouncement, setIsLoadingTelegramAnnouncement] = useState(false);
  const [isSavingTelegramAnnouncement, setIsSavingTelegramAnnouncement] = useState(false);
  const [isSendingTelegramAnnouncement, setIsSendingTelegramAnnouncement] = useState(false);
  const [isTelegramBotConfigured, setIsTelegramBotConfigured] = useState(false);
  const [telegramAnnouncementImageError, setTelegramAnnouncementImageError] = useState('');
  const telegramAnnouncementImageInputRef = useRef<HTMLInputElement>(null);
  const activeTelegramAnnouncement = telegramAnnouncements.find(
    (item) => item.id === activeTelegramAnnouncementId,
  );

  const updateTelegramAnnouncement = (
    id: string,
    updates: Partial<TelegramAnnouncementSettings>,
  ) => {
    setTelegramAnnouncements((current) => current.map(
      (item) => item.id === id ? { ...item, ...updates } : item,
    ));
  };

  const addTelegramAnnouncement = () => {
    const announcement: TelegramAnnouncementSettings = {
      ...DEFAULT_TELEGRAM_ANNOUNCEMENT,
      id: crypto.randomUUID(),
      destinations: [],
      updatedAt: 0,
      nextRunAt: null,
      lastSentAt: null,
      lastError: '',
    };
    setTelegramAnnouncements((current) => [...current, announcement]);
    setActiveTelegramAnnouncementId(announcement.id);
    setTelegramAnnouncementImageError('');
  };

  const removeTelegramAnnouncement = (id: string) => {
    if (!window.confirm('Remove this Telegram announcement? Save the settings to apply the change.')) return;
    const remaining = telegramAnnouncements.filter((item) => item.id !== id);
    setTelegramAnnouncements(remaining);
    if (activeTelegramAnnouncementId === id) {
      setActiveTelegramAnnouncementId(remaining[0]?.id ?? '');
    }
    setTelegramAnnouncementImageError('');
  };

  const saveTelegramDestinationList = async (destinations: TelegramAnnouncementDestination[]) => {
    setError('');
    setIsSavingTelegramDestination(true);
    try {
      const result = await adminRequest<{
        destinations: TelegramAnnouncementDestination[];
        message: string;
      }>('/api/admin/telegram-announcement/destinations', {
        method: 'PUT',
        body: JSON.stringify({ destinations }),
      }, sessionToken);
      setTelegramDestinations(result.destinations);
      setNotice(result.message);
      return true;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save Telegram destinations.');
      return false;
    } finally {
      setIsSavingTelegramDestination(false);
    }
  };

  const addTelegramDestination = async () => {
    const chatId = newTelegramDestination.trim();
    const topicId = newTelegramTopicId.trim();
    if (!/^-?\d{1,20}$/.test(chatId) && !/^@[A-Za-z0-9_]{5,32}$/.test(chatId)) {
      setError('Enter a valid Telegram numeric chat ID or @channel username.');
      return;
    }
    if (topicId && (!/^[1-9]\d{0,9}$/.test(topicId) || Number(topicId) > 2_147_483_647)) {
      setError('Enter a valid positive topic ID, or leave it blank for the group or channel default.');
      return;
    }
    const destination = { chatId, topicId };
    const destinationKey = getTelegramDestinationKey(destination);
    if (telegramDestinations.some((item) => getTelegramDestinationKey(item) === destinationKey)) {
      setError('');
      if (activeTelegramAnnouncement && !activeTelegramAnnouncement.destinations.some(
        (item) => getTelegramDestinationKey(item) === destinationKey,
      )) {
        updateTelegramAnnouncement(activeTelegramAnnouncementId, {
          destinations: [...activeTelegramAnnouncement.destinations, destination],
        });
      }
      setNotice('That destination is already saved and has been selected for this announcement.');
      setNewTelegramDestination('');
      setNewTelegramTopicId('');
      return;
    }

    setError('');
    const saved = await saveTelegramDestinationList([...telegramDestinations, destination]);
    if (!saved) return;
    setTelegramAnnouncements((current) => current.map((item) => (
      item.id === activeTelegramAnnouncementId
        ? { ...item, destinations: item.destinations.some(
          (existing) => getTelegramDestinationKey(existing) === destinationKey,
        ) ? item.destinations : [...item.destinations, destination] }
        : item
    )));
    setNewTelegramDestination('');
    setNewTelegramTopicId('');
  };

  const removeTelegramDestination = async (destination: TelegramAnnouncementDestination) => {
    const destinationKey = getTelegramDestinationKey(destination);
    if (
      persistedTelegramDestinationKeys.includes(destinationKey)
      || telegramAnnouncements.some((announcement) => announcement.destinations.some(
        (item) => getTelegramDestinationKey(item) === destinationKey,
      ))
    ) {
      setError('First uncheck this destination from every announcement and save all announcements.');
      return;
    }
    const label = getTelegramDestinationLabel(destination);
    if (!window.confirm(`Remove ${label} from the reusable destination list?`)) return;
    await saveTelegramDestinationList(telegramDestinations.filter(
      (item) => getTelegramDestinationKey(item) !== destinationKey,
    ));
  };

  const processImageFile = async (file: File) => {
    setAnnouncementImageError('');
    if (!file.type.startsWith('image/') && !file.name.match(/\.(gif|png|jpe?g|webp|svg)$/i)) {
      setAnnouncementImageError('Please select a valid image or GIF file (PNG, JPEG, GIF, WebP, SVG).');
      return;
    }

    setIsProcessingAnnouncementImage(true);
    try {
      const isGif = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
      if (isGif) {
        if (file.size > 850 * 1024) {
          throw new Error(`The selected GIF is ${(file.size / 1024).toFixed(0)} KB. Please choose a GIF under 850 KB to ensure fast loading.`);
        }
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') resolve(reader.result);
            else reject(new Error('Failed to read the GIF file.'));
          };
          reader.onerror = () => reject(new Error('Error reading the GIF file.'));
          reader.readAsDataURL(file);
        });
        setAnnouncement((current) => ({ ...current, imageUrl: dataUrl }));
        return;
      }

      if (file.size <= 450 * 1024) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') resolve(reader.result);
            else reject(new Error('Failed to read the image file.'));
          };
          reader.onerror = () => reject(new Error('Error reading the image file.'));
          reader.readAsDataURL(file);
        });
        setAnnouncement((current) => ({ ...current, imageUrl: dataUrl }));
        return;
      }

      const bitmap = await createImageBitmap(file);
      try {
        const maxDimension = 1200;
        let { width, height } = bitmap;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Could not process the selected image.');
        ctx.drawImage(bitmap, 0, 0, width, height);

        let compressedBlob: Blob | null = null;
        for (const quality of [0.85, 0.72, 0.58]) {
          compressedBlob = await new Promise<Blob | null>((resolve) => {
            canvas.toBlob(resolve, 'image/jpeg', quality);
          });
          if (compressedBlob && compressedBlob.size <= 450 * 1024) break;
        }

        if (!compressedBlob) throw new Error('Could not optimize the selected image.');

        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') resolve(reader.result);
            else reject(new Error('Failed to read compressed image.'));
          };
          reader.onerror = () => reject(new Error('Error reading compressed image.'));
          reader.readAsDataURL(compressedBlob);
        });
        setAnnouncement((current) => ({ ...current, imageUrl: dataUrl }));
      } finally {
        bitmap.close();
      }
    } catch (err: unknown) {
      setAnnouncementImageError(err instanceof Error ? err.message : 'Could not process the image.');
    } finally {
      setIsProcessingAnnouncementImage(false);
    }
  };

  const processTelegramAnnouncementImage = async (file: File) => {
    setTelegramAnnouncementImageError('');
    const isPngOrJpeg = ['image/png', 'image/jpeg'].includes(file.type)
      || /\.(png|jpe?g)$/i.test(file.name);
    if (!isPngOrJpeg) {
      setTelegramAnnouncementImageError('Choose a PNG or JPEG image for Telegram.');
      return;
    }
    if (file.size > 650 * 1024) {
      setTelegramAnnouncementImageError('Choose an image under 650 KB so it can be stored and sent reliably.');
      return;
    }

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Failed to read the selected image.'));
        };
        reader.onerror = () => reject(new Error('Error reading the selected image.'));
        reader.readAsDataURL(file);
      });
      if (!/^data:image\/(?:png|jpeg);base64,/i.test(dataUrl)) {
        setTelegramAnnouncementImageError('The selected file is not a supported PNG or JPEG image.');
        return;
      }
      if (activeTelegramAnnouncementId) {
        updateTelegramAnnouncement(activeTelegramAnnouncementId, { imageUrl: dataUrl });
      }
    } catch (imageError: unknown) {
      setTelegramAnnouncementImageError(imageError instanceof Error ? imageError.message : 'Could not load the selected image.');
    }
  };

  const loadTransactions = async (token: string) => {
    const result = await adminRequest<{
      transactions: AdminTransaction[];
      runnerPurchases: AdminRunnerPurchase[];
      registeredUsers: number;
      email: string;
      role: AdminRole;
    }>('/api/admin/transactions', { method: 'GET' }, token);
    setTransactions(result.transactions);
    setRunnerPurchases(result.runnerPurchases);
    setRegisteredUsers(result.registeredUsers);
    setEmail(result.email);
    setRole(result.role);
  };

  useEffect(() => {
    if (!sessionToken) return;
    let isCurrent = true;
    setIsLoading(true);
    adminRequest<{
      transactions: AdminTransaction[];
      runnerPurchases: AdminRunnerPurchase[];
      registeredUsers: number;
      email: string;
      role: AdminRole;
    }>('/api/admin/transactions', { method: 'GET' }, sessionToken)
      .then((result) => {
        if (isCurrent) {
          setTransactions(result.transactions);
          setRunnerPurchases(result.runnerPurchases);
          setRegisteredUsers(result.registeredUsers);
          setEmail(result.email);
          setRole(result.role);
        }
      })
      .catch((loadError: unknown) => {
        if (!isCurrent) return;
        sessionStorage.removeItem(SESSION_KEY);
        setSessionToken('');
        setScreen('login');
        setError(loadError instanceof Error ? loadError.message : 'Could not restore administrator session.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => { isCurrent = false; };
  }, [sessionToken]);

  useEffect(() => {
    if (!sessionToken || role !== 'admin' || activeView !== 'staff-team') return;
    let isCurrent = true;
    setIsLoadingTeam(true);
    adminRequest<{ accounts: AdminTeamMember[] }>('/api/admin/accounts', { method: 'GET' }, sessionToken)
      .then((result) => {
        if (isCurrent) setTeamMembers(result.accounts);
      })
      .catch((loadError: unknown) => {
        if (isCurrent) setError(loadError instanceof Error ? loadError.message : 'Could not load the staff team.');
      })
      .finally(() => {
        if (isCurrent) setIsLoadingTeam(false);
      });
    return () => { isCurrent = false; };
  }, [activeView, role, sessionToken, teamRefreshKey]);

  useEffect(() => {
    if (!sessionToken || role !== 'admin' || activeView !== 'runner-pricing') return;
    let isCurrent = true;
    setIsLoadingRunnerPrices(true);
    adminRequest<{ prices: Record<string, RunnerPrice> }>('/api/admin/runner-prices', { method: 'GET' }, sessionToken)
      .then((result) => {
        if (isCurrent) {
          setRunnerPrices(result.prices);
          setOriginalPriceInput(String(result.prices[selectedPriceRunner]?.originalPrice ?? 500));
          setNewPriceInput(String(result.prices[selectedPriceRunner]?.newPrice ?? 500));
          setDiscountInput(String(result.prices[selectedPriceRunner]?.discountPercentage ?? 0));
        }
      })
      .catch((loadError: unknown) => {
        if (isCurrent) setError(loadError instanceof Error ? loadError.message : 'Could not load runner prices.');
      })
      .finally(() => {
        if (isCurrent) setIsLoadingRunnerPrices(false);
      });
    return () => { isCurrent = false; };
  }, [activeView, role, sessionToken]);

  useEffect(() => {
    if (!sessionToken || role !== 'admin' || activeView !== 'vrs') return;
    let isCurrent = true;
    setIsLoadingVrs(true);
    setVrsError('');
    adminRequest<{
      activeVrs: AdminVrsStake[];
      rewardHistory: AdminVrsReward[];
    }>('/api/admin/vrs', { method: 'GET' }, sessionToken)
      .then((result) => {
        if (!isCurrent) return;
        setActiveVrs(result.activeVrs);
        setVrsRewardHistory(result.rewardHistory);
      })
      .catch((loadError: unknown) => {
        if (isCurrent) {
          setVrsError(loadError instanceof Error ? loadError.message : 'Could not load VRS rewards.');
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoadingVrs(false);
      });
    return () => { isCurrent = false; };
  }, [activeView, role, sessionToken, vrsRefreshKey]);

  useEffect(() => {
    if (!sessionToken || role !== 'admin' || activeView !== 'runner-cooldowns') return;
    let isCurrent = true;
    setIsLoadingRunnerCooldowns(true);
    setRunnerCooldownsError('');
    adminRequest<{ runnerCooldowns: AdminRunnerCooldown[] }>(
      '/api/admin/runner-cooldowns',
      { method: 'GET' },
      sessionToken,
    )
      .then((result) => {
        if (isCurrent) setRunnerCooldowns(result.runnerCooldowns);
      })
      .catch((loadError: unknown) => {
        if (isCurrent) {
          setRunnerCooldownsError(loadError instanceof Error ? loadError.message : 'Could not load Runner cooldowns.');
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoadingRunnerCooldowns(false);
      });
    return () => { isCurrent = false; };
  }, [activeView, role, sessionToken, runnerCooldownsRefreshKey]);

  useEffect(() => {
    if (!sessionToken || role !== 'admin' || activeView !== 'runner') return;
    let isCurrent = true;
    setIsLoadingRunnerRules(true);
    adminRequest<{ rules: RunnerRules }>('/api/admin/runner-rules', { method: 'GET' }, sessionToken)
      .then((result) => {
        if (!isCurrent) return;
        setRunnerRules(result.rules);
        const currentRule = result.rules[selectedRuleRunner as keyof RunnerRules];
        setRunnerEarningInput(String(currentRule?.earningRate ?? 0));
        setRunnerKmLimitInput(String(currentRule?.kmLimitPerDay ?? 1));
        setRunnerHealthLimitInput(String(currentRule?.healthLimit ?? 10));
        setRunnerRepairCostInput(String(currentRule?.repairCost ?? 10));
      })
      .catch((loadError: unknown) => {
        if (isCurrent) setError(loadError instanceof Error ? loadError.message : 'Could not load Runner settings.');
      })
      .finally(() => {
        if (isCurrent) setIsLoadingRunnerRules(false);
      });
    return () => { isCurrent = false; };
  }, [activeView, role, sessionToken]);

  useEffect(() => {
    if (!sessionToken || role !== 'admin' || activeView !== 'announcement') return;
    let isCurrent = true;
    setIsLoadingAnnouncement(true);
    adminRequest<{ announcement: AnnouncementContent }>('/api/admin/announcement', { method: 'GET' }, sessionToken)
      .then((result) => {
        if (isCurrent) setAnnouncement(result.announcement);
      })
      .catch((loadError: unknown) => {
        if (isCurrent) setError(loadError instanceof Error ? loadError.message : 'Could not load the announcement.');
      })
      .finally(() => {
        if (isCurrent) setIsLoadingAnnouncement(false);
      });
    return () => { isCurrent = false; };
  }, [activeView, role, sessionToken]);

  useEffect(() => {
    if (!sessionToken || role !== 'admin' || activeView !== 'telegram-announcement') return;
    let isCurrent = true;
    setIsLoadingTelegramAnnouncement(true);
    Promise.all([
      adminRequest<{
        telegramAnnouncements: TelegramAnnouncementSettings[];
        botConfigured: boolean;
      }>('/api/admin/telegram-announcement', { method: 'GET' }, sessionToken),
      adminRequest<{ destinations: TelegramAnnouncementDestination[] }>(
        '/api/admin/telegram-announcement/destinations',
        { method: 'GET' },
        sessionToken,
      ),
    ])
      .then((result) => {
        if (!isCurrent) return;
        const [settings, destinations] = result;
        setTelegramAnnouncements(settings.telegramAnnouncements);
        setPersistedTelegramDestinationKeys(settings.telegramAnnouncements.flatMap(
          (item) => item.destinations.map(getTelegramDestinationKey),
        ));
        setActiveTelegramAnnouncementId(settings.telegramAnnouncements[0]?.id ?? '');
        setIsTelegramBotConfigured(settings.botConfigured);
        setTelegramDestinations(destinations.destinations);
      })
      .catch((loadError: unknown) => {
        if (isCurrent) setError(loadError instanceof Error ? loadError.message : 'Could not load Telegram announcement settings.');
      })
      .finally(() => {
        if (isCurrent) setIsLoadingTelegramAnnouncement(false);
      });
    return () => { isCurrent = false; };
  }, [activeView, role, sessionToken]);

  useEffect(() => {
    if (!sessionToken || activeView !== 'profile' || !profileLookupId) return;
    let isCurrent = true;
    const loadProfile = async (showLoading: boolean) => {
      if (showLoading) setIsLoadingProfile(true);
      try {
        const result = await adminRequest<{ profile: AdminUserProfile }>(
          `/api/admin/users/${encodeURIComponent(profileLookupId)}`,
          { method: 'GET' },
          sessionToken,
        );
        if (isCurrent) {
          setUserProfile(result.profile);
          setProfileError('');
        }
      } catch (loadError: unknown) {
        if (isCurrent) {
          setProfileError(loadError instanceof Error ? loadError.message : 'Could not load this user profile.');
        }
      } finally {
        if (isCurrent && showLoading) setIsLoadingProfile(false);
      }
    };

    setUserProfile(null);
    setProfileError('');
    void loadProfile(true);
    const intervalId = window.setInterval(() => void loadProfile(false), 5000);
    return () => {
      isCurrent = false;
      window.clearInterval(intervalId);
    };
  }, [activeView, profileLookupId, profileRefreshKey, sessionToken]);

  const [activeWorkoutsRefreshKey, setActiveWorkoutsRefreshKey] = useState(0);
  const [stoppingWorkoutUserId, setStoppingWorkoutUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionToken || role !== 'admin' || activeView !== 'profile') return;
    let isCurrent = true;
    const loadActiveWorkouts = async (showLoading: boolean) => {
      if (showLoading) setIsLoadingActiveWorkouts(true);
      try {
        const result = await adminRequest<{ activeWorkouts: AdminActiveWorkout[] }>(
          '/api/admin/active-workouts',
          { method: 'GET' },
          sessionToken,
        );
        if (isCurrent) {
          setActiveWorkouts(result.activeWorkouts);
          setActiveWorkoutsError('');
        }
      } catch (loadError: unknown) {
        if (isCurrent) {
          setActiveWorkoutsError(loadError instanceof Error ? loadError.message : 'Could not load active workouts.');
        }
      } finally {
        if (isCurrent && showLoading) setIsLoadingActiveWorkouts(false);
      }
    };

    void loadActiveWorkouts(true);
    const intervalId = window.setInterval(() => void loadActiveWorkouts(false), 5000);
    return () => {
      isCurrent = false;
      window.clearInterval(intervalId);
    };
  }, [activeView, role, sessionToken, activeWorkoutsRefreshKey]);

  const handleForceStopWorkout = async (target: {
    userId: string;
    username: string;
    steporaId: string;
    distanceKm: number;
    tokensEarned: number;
  }) => {
    if (!sessionToken || role !== 'admin') return;
    setStoppingWorkoutUserId(target.userId);
    setError('');
    setNotice('');
    try {
      const result = await adminRequest<{
        message: string;
        creditedReward: number;
        balance: number;
      }>(`/api/admin/users/${encodeURIComponent(target.userId)}/force-stop-workout`, {
        method: 'POST',
      }, sessionToken);

      setNotice(result.message || `Workout for ${target.username} was stopped. ₱${result.creditedReward.toFixed(2)} was credited to their balance.`);

      setActiveWorkouts((current) => current.filter((w) => w.userId !== target.userId));
      setActiveWorkoutsRefreshKey((k) => k + 1);

      if (profileLookupId === target.userId || (userProfile && userProfile.userId === target.userId)) {
        setProfileRefreshKey((key) => key + 1);
      }
    } catch (stopError: unknown) {
      setError(stopError instanceof Error ? stopError.message : 'Could not force stop the workout.');
    } finally {
      setStoppingWorkoutUserId(null);
    }
  };

  const handleRemoveRunnerCooldown = async (cooldown: AdminRunnerCooldown) => {
    if (!sessionToken || role !== 'admin') return;
    setRemovingRunnerCooldownId(cooldown.id);
    setRunnerCooldownsError('');
    setNotice('');
    try {
      const result = await adminRequest<{ message: string }>('/api/admin/runner-cooldowns', {
        method: 'DELETE',
        body: JSON.stringify({ userId: cooldown.userId, cooldownKey: cooldown.cooldownKey }),
      }, sessionToken);
      setRunnerCooldowns((current) => current.filter((entry) => entry.id !== cooldown.id));
      setNotice(result.message);
    } catch (removeError: unknown) {
      setRunnerCooldownsError(removeError instanceof Error ? removeError.message : 'Could not remove this Runner cooldown.');
    } finally {
      setRemovingRunnerCooldownId('');
    }
  };

  const filteredTransactions = useMemo(() => {
    const now = Date.now();
    const rangeMs: Record<Exclude<DateRange, 'all'>, number> = {
      '24h': 24 * 60 * 60 * 1000,
      '7d': 7 * 24 * 60 * 60 * 1000,
      '30d': 30 * 24 * 60 * 60 * 1000,
    };
    return transactions.filter((transaction) => {
      if ((activeView === 'deposit' || activeView === 'withdrawal') && transaction.type !== activeView) return false;
      if (dateRange === 'all') return true;
      const timestamp = Date.parse(transaction.createdAt);
      return Number.isFinite(timestamp) && timestamp >= now - rangeMs[dateRange];
    });
  }, [activeView, dateRange, transactions]);

  const filteredRunnerPurchases = useMemo(() => {
    if (dateRange === 'all') return runnerPurchases;
    const now = Date.now();
    const rangeMs: Record<Exclude<DateRange, 'all'>, number> = {
      '24h': 24 * 60 * 60 * 1000,
      '7d': 7 * 24 * 60 * 60 * 1000,
      '30d': 30 * 24 * 60 * 60 * 1000,
    };
    return runnerPurchases.filter((purchase) => {
      const timestamp = Date.parse(purchase.createdAt);
      return Number.isFinite(timestamp) && timestamp >= now - rangeMs[dateRange];
    });
  }, [dateRange, runnerPurchases]);

  const deposits = filteredTransactions.filter((transaction) => transaction.type === 'deposit');
  const withdrawals = filteredTransactions.filter((transaction) => transaction.type === 'withdrawal');
  const visibleDeposits = deposits.filter((transaction) =>
    transaction.steporaId.toLowerCase().includes(depositUserIdSearch.trim().toLowerCase()),
  );
  const visibleWithdrawals = withdrawals.filter((transaction) =>
    transaction.steporaId.toLowerCase().includes(withdrawalUserIdSearch.trim().toLowerCase()),
  );
  const visibleRunnerPurchases = filteredRunnerPurchases.filter((purchase) =>
    purchase.steporaId.toLowerCase().includes(runnerPurchaseUserIdSearch.trim().toLowerCase()),
  );
  const paidDeposits = deposits.filter((transaction) => isSuccessfulStatus(transaction.status));
  const successfulWithdrawals = withdrawals.filter((transaction) => isSuccessfulStatus(transaction.status));
  const depositTotal = paidDeposits.reduce((sum, transaction) => sum + transaction.amount, 0);
  const withdrawalTotal = successfulWithdrawals.reduce((sum, transaction) => sum + transaction.amount, 0);

  const startLogin = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsLoading(true);
    try {
      const result = await adminRequest<{ stageToken: string; needsSetup: boolean }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setStageToken(result.stageToken);
      setPassword('');
      if (result.needsSetup) {
        const setup = await adminRequest<{ qrCodeDataUrl: string; manualEntryKey: string }>(
          '/api/admin/auth/totp/setup',
          { method: 'POST' },
          result.stageToken,
        );
        setQrCodeDataUrl(setup.qrCodeDataUrl);
        setManualEntryKey(setup.manualEntryKey);
        setScreen('setup');
      } else {
        setScreen('verify');
      }
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Administrator sign-in failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const verifyCode = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const result = await adminRequest<{ token: string; email: string; role: AdminRole }>('/api/admin/auth/totp/verify', {
        method: 'POST',
        body: JSON.stringify({ code, setup: screen === 'setup' }),
      }, stageToken);
      sessionStorage.setItem(SESSION_KEY, result.token);
      setSessionToken(result.token);
      setEmail(result.email);
      setRole(result.role);
      setCode('');
      setScreen('dashboard');
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : 'Authenticator verification failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const refreshTransactions = async () => {
    if (!sessionToken) return;
    setError('');
    setIsRefreshing(true);
    try {
      await loadTransactions(sessionToken);
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'Could not refresh transactions.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleReviewWithdrawal = async (
    orderId: string,
    decision: 'accept' | 'reject',
    referenceNo = '',
  ) => {
    const action = decision === 'accept' ? 'accept' : 'reject and refund';
    if (!sessionToken || !window.confirm(`Are you sure you want to ${action} withdrawal ${orderId}?`)) return;
    setError('');
    setNotice('');
    setReviewingWithdrawalId(orderId);
    try {
      const result = await adminRequest<{ message: string }>(
        `/api/admin/withdrawals/${encodeURIComponent(orderId)}/review`,
        { method: 'PUT', body: JSON.stringify({ decision, referenceNo }) },
        sessionToken,
      );
      setNotice(result.message);
      await loadTransactions(sessionToken);
    } catch (reviewError) {
      const message = reviewError instanceof Error ? reviewError.message : 'Could not review this withdrawal.';
      setError(message);
      try {
        await loadTransactions(sessionToken);
      } catch (refreshError) {
        const refreshMessage = refreshError instanceof Error ? refreshError.message : 'Could not refresh transactions.';
        setError(`${message} ${refreshMessage}`);
      }
    } finally {
      setReviewingWithdrawalId('');
    }
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmNewPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setIsChangingPassword(true);
    try {
      await adminRequest<{ message: string }>('/api/admin/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword, code: passwordCode }),
      }, sessionToken);
      sessionStorage.removeItem(SESSION_KEY);
      setSessionToken('');
      setStageToken('');
      setPassword('');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordCode('');
      setEmail('');
      setRole(null);
      setScreen('login');
      setActiveView('overview');
      setNotice('Password changed successfully. Sign in again with your new password.');
    } catch (passwordError) {
      setError(passwordError instanceof Error ? passwordError.message : 'Could not change the password.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const createAccount = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (staffPassword !== confirmStaffPassword) {
      setError('The account passwords do not match.');
      return;
    }
    setIsCreatingAccount(true);
    try {
      const result = await adminRequest<{ message: string }>('/api/admin/accounts', {
        method: 'POST',
        body: JSON.stringify({
          email: staffEmail,
          password: staffPassword,
          role: staffRole,
          code: staffCode,
        }),
      }, sessionToken);
      setNotice(result.message);
      setStaffEmail('');
      setStaffPassword('');
      setConfirmStaffPassword('');
      setStaffCode('');
      setStaffRole('staff');
    } catch (accountError) {
      setError(accountError instanceof Error ? accountError.message : 'Could not create the account.');
    } finally {
      setIsCreatingAccount(false);
    }
  };

  const saveRunnerPrice = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const originalPrice = Number(originalPriceInput);
    const newPrice = Number(newPriceInput);
    const discountPercentage = Number(discountInput);
    if (!Number.isFinite(originalPrice) || originalPrice <= 0) {
      setError('Original price must be greater than ₱0.');
      return;
    }
    if (!Number.isFinite(newPrice) || newPrice < 0 || newPrice > originalPrice) {
      setError('New price must be between ₱0 and the original price.');
      return;
    }
    if (!Number.isFinite(discountPercentage) || discountPercentage < 0 || discountPercentage > 100) {
      setError('Discount must be between 0% and 100%.');
      return;
    }
    const expectedDiscount = originalPrice > 0
      ? Math.round((1 - newPrice / originalPrice) * 1_000_000) / 10_000
      : 0;
    setIsSavingRunnerPrice(true);
    try {
      const result = await adminRequest<{ prices?: Record<string, RunnerPrice>; message?: string }>(
        '/api/admin/runner-prices',
        {
          method: 'PUT',
          body: JSON.stringify({
            runnerId: selectedPriceRunner,
            originalPrice,
            newPrice,
            discountPercentage: expectedDiscount,
          }),
        },
        sessionToken,
      );
      const savedPrice = result.prices?.[selectedPriceRunner];
      if (
        !result.prices ||
        !savedPrice ||
        Math.abs(savedPrice.originalPrice - originalPrice) > 0.01 ||
        Math.abs(savedPrice.newPrice - newPrice) > 0.01
      ) {
        throw new Error('The pricing API is outdated and did not save the entered amounts. Restart the local server or deploy the latest backend, then try again.');
      }
      setRunnerPrices(result.prices);
      setOriginalPriceInput(String(savedPrice.originalPrice));
      setNewPriceInput(String(savedPrice.newPrice));
      setDiscountInput(String(savedPrice.discountPercentage));
      setNotice(result.message || 'Runner price updated successfully.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update this runner price.');
    } finally {
      setIsSavingRunnerPrice(false);
    }
  };

  const saveRunnerRule = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const earningRate = Number(runnerEarningInput);
    const kmLimitPerDay = Number(runnerKmLimitInput);
    const healthLimit = Number(runnerHealthLimitInput);
    const repairCost = Number(runnerRepairCostInput);
    if (!Number.isFinite(earningRate) || earningRate < 0 || !Number.isFinite(kmLimitPerDay) || kmLimitPerDay <= 0 ||
      !Number.isInteger(healthLimit) || healthLimit < 1 || healthLimit > 1000 ||
      !Number.isFinite(repairCost) || repairCost < 0) {
      setError('Enter a valid earning rate, positive daily distance limit, whole-number health limit, and non-negative repair cost.');
      return;
    }
    setIsSavingRunnerRule(true);
    try {
      const result = await adminRequest<{ rules: RunnerRules; message?: string }>('/api/admin/runner-rules', {
        method: 'PUT',
        body: JSON.stringify({ runnerId: selectedRuleRunner, earningRate, kmLimitPerDay, healthLimit, repairCost }),
      }, sessionToken);
      setRunnerRules(result.rules);
      setNotice(result.message || 'Runner settings updated successfully.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update Runner settings.');
    } finally {
      setIsSavingRunnerRule(false);
    }
  };

  const grantRunner = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const userId = grantRunnerUserId.trim();
    if (!userId) {
      setError('Enter the user account ID.');
      return;
    }
    setIsGrantingRunner(true);
    try {
      const result = await adminRequest<{ message: string }>('/api/admin/runners/grant', {
        method: 'POST',
        body: JSON.stringify({ steporaId: userId, runnerId: grantRunnerType }),
      }, sessionToken);
      setNotice(result.message);
      setGrantRunnerUserId('');
    } catch (grantError) {
      setError(grantError instanceof Error ? grantError.message : 'Could not give this Runner to the user.');
    } finally {
      setIsGrantingRunner(false);
    }
  };

  const saveAnnouncement = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsSavingAnnouncement(true);
    try {
      const result = await adminRequest<{
        announcement: AnnouncementContent;
        message: string;
      }>('/api/admin/announcement', {
        method: 'PUT',
        body: JSON.stringify({
          title: announcement.title,
          subtitle: announcement.subtitle,
          body: announcement.body,
          imageUrl: announcement.imageUrl,
        }),
      }, sessionToken);
      setAnnouncement(result.announcement);
      setNotice(result.message);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update the announcement.');
    } finally {
      setIsSavingAnnouncement(false);
    }
  };

  const persistTelegramAnnouncementSettings = async () => {
    const result = await adminRequest<{
      telegramAnnouncements: TelegramAnnouncementSettings[];
      message: string;
    }>('/api/admin/telegram-announcement', {
      method: 'PUT',
      body: JSON.stringify({
        announcements: telegramAnnouncements.map((item) => ({
          id: item.id,
          enabled: item.enabled,
          destinations: item.destinations,
          text: item.text,
          imageUrl: item.imageUrl,
          intervalMinutes: item.intervalMinutes,
        })),
      }),
    }, sessionToken);
    setTelegramAnnouncements(result.telegramAnnouncements);
    setPersistedTelegramDestinationKeys(result.telegramAnnouncements.flatMap(
      (item) => item.destinations.map(getTelegramDestinationKey),
    ));
    return result;
  };

  const saveTelegramAnnouncementList = async () => {
    setError('');
    setNotice('');
    setIsSavingTelegramAnnouncement(true);
    try {
      const result = await persistTelegramAnnouncementSettings();
      setNotice(result.message);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save Telegram announcement settings.');
    } finally {
      setIsSavingTelegramAnnouncement(false);
    }
  };

  const saveTelegramAnnouncement = async (event: FormEvent) => {
    event.preventDefault();
    await saveTelegramAnnouncementList();
  };

  const sendTelegramAnnouncementNow = async () => {
    if (!activeTelegramAnnouncement) return;
    setError('');
    setNotice('');
    setIsSendingTelegramAnnouncement(true);
    try {
      await persistTelegramAnnouncementSettings();
      const result = await adminRequest<{ message: string }>(
        '/api/admin/telegram-announcement/send-now',
        { method: 'POST', body: JSON.stringify({ id: activeTelegramAnnouncement.id }) },
        sessionToken,
      );
      setNotice(result.message);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Could not send the Telegram announcement.');
    } finally {
      setIsSendingTelegramAnnouncement(false);
    }
  };

  const logout = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setSessionToken('');
    setStageToken('');
    setTransactions([]);
    setRunnerPurchases([]);
    setRegisteredUsers(null);
    setUserProfile(null);
    setProfileLookupId('');
    setActiveWorkouts([]);
    setEmail('');
    setActiveView('overview');
    setRole(null);
    setScreen('login');
    setError('');
  };

  if (screen !== 'dashboard') {
    const isSetup = screen === 'setup';
    const isVerify = screen === 'verify';
    return (
      <div className="min-h-screen bg-[#010f30] px-4 py-10 text-white sm:px-6">
        <div className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center">
          <div className="mb-7 flex items-center gap-3">
            <img src="/logo.png" alt="Stepora Movement logo" className="h-12 w-12 rounded-xl border border-cyan-300/30 object-cover shadow-lg shadow-blue-950/50" />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-300">Stepora Movement</div>
              <h1 className="mt-1 text-xl font-bold text-white">Administrator portal</h1>
            </div>
          </div>

          <section className="rounded-2xl border border-[#1e3a78] bg-[#081b3d] p-6 shadow-2xl shadow-blue-950/40 sm:p-8">
            {isSetup ? (
              <>
                <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-full bg-orange-500/10 text-[#ff6923]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-bold">Secure your admin account</h2>
                <p className="mt-2 text-sm leading-6 text-[#aaa3a0]">
                  Scan this one-time QR code with Google Authenticator, then enter the current six-digit code to finish setup.
                </p>
                <div className="mx-auto my-6 w-fit rounded-xl bg-white p-3">
                  {qrCodeDataUrl ? (
                    <img className="h-52 w-52" src={qrCodeDataUrl} alt="Authenticator setup QR code" />
                  ) : (
                    <div className="grid h-52 w-52 place-items-center text-sm text-slate-500">QR code unavailable</div>
                  )}
                </div>
                <details className="mb-5 rounded-lg border border-[#24466f] px-3 py-2 text-xs text-[#c5bcb7]">
                  <summary className="cursor-pointer font-semibold">Can’t scan? Enter the setup key manually</summary>
                  <code className="mt-2 block break-all font-mono text-orange-200">{manualEntryKey}</code>
                </details>
              </>
            ) : isVerify ? (
              <>
                <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-full bg-orange-500/10 text-[#ff6923]">
                  <BadgeCheck className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-bold">Two-factor verification</h2>
                <p className="mt-2 text-sm leading-6 text-[#aaa3a0]">
                  Enter the six-digit code currently shown in Google Authenticator.
                </p>
              </>
            ) : (
              <>
                <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-full bg-orange-500/10 text-[#ff6923]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-bold">Sign in securely</h2>
                <p className="mt-2 text-sm leading-6 text-[#aaa3a0]">
                  Admin and staff access requires your email, password, and an authenticator code.
                </p>
              </>
            )}

            {isSetup || isVerify ? (
              <form onSubmit={verifyCode} className="space-y-4">
                <label className="block text-xs font-semibold text-[#d6cfcb]" htmlFor="admin-totp-code">Authenticator code</label>
                <input
                  id="admin-totp-code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-xl border border-[#24466f] bg-[#06132e] px-4 py-3 text-center font-mono text-xl tracking-[0.45em] text-white outline-none focus:border-cyan-300"
                />
                {error && <p role="alert" className="text-xs font-medium text-rose-300">{error}</p>}
                <button
                  disabled={isLoading || code.length !== 6}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e94f08] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#ff6418] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isLoading && <LoaderCircle className="h-4 w-4 animate-spin" />}
                  {isSetup ? 'Enable two-factor authentication' : 'Verify and continue'}
                </button>
              </form>
            ) : (
              <form onSubmit={startLogin} className="mt-6 space-y-4">
                {notice && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">{notice}</p>}
                <label className="block text-xs font-semibold text-[#d6cfcb]" htmlFor="admin-email">Email</label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Enter your admin or staff email"
                  className="w-full rounded-xl border border-[#24466f] bg-[#06132e] px-4 py-3 text-sm text-white outline-none focus:border-cyan-300"
                />
                <label className="block text-xs font-semibold text-[#d6cfcb]" htmlFor="admin-password">Password</label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={isLoginPasswordVisible ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full rounded-xl border border-[#24466f] bg-[#06132e] px-4 py-3 pr-11 text-sm text-white outline-none focus:border-cyan-300"
                  />
                  <button
                    type="button"
                    onClick={() => setIsLoginPasswordVisible((visible) => !visible)}
                    aria-label={isLoginPasswordVisible ? 'Hide password' : 'Show password'}
                    aria-pressed={isLoginPasswordVisible}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-[#8f9fba] hover:text-white"
                  >
                    {isLoginPasswordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {error && <p role="alert" className="text-xs font-medium text-rose-300">{error}</p>}
                <button
                  disabled={isLoading}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#e94f08] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#ff6418] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isLoading && <LoaderCircle className="h-4 w-4 animate-spin" />}
                  Continue to secure sign-in
                </button>
              </form>
            )}
            <p className="mt-6 text-center text-[10px] leading-5 text-[#817c79]">
              Protected administrator access · Never share your authenticator code
            </p>
          </section>
        </div>
      </div>
    );
  }

  const rangeLabels: Array<{ id: DateRange; label: string }> = [
    { id: '24h', label: 'Last 24h' },
    { id: '7d', label: 'Last 7d' },
    { id: '30d', label: 'Last 30d' },
    { id: 'all', label: 'All time' },
  ];

  return (
    <div className="flex min-h-screen bg-[#010f30] text-[#f8f6f4]">
      <aside className={`${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'} fixed inset-y-0 left-0 z-30 flex w-[76px] flex-col items-center border-r border-[#1e3a78] bg-[#071735] py-4 transition-transform md:static md:translate-x-0`}>
        <img src="/logo.png" alt="Stepora Movement logo" className="mb-8 h-10 w-10 rounded-lg border border-cyan-300/30 object-cover" />
        <nav aria-label="Admin navigation" className="flex flex-1 flex-col gap-3">
          {[
            { id: 'overview' as const, label: 'Overview', icon: LayoutDashboard },
            { id: 'deposit' as const, label: 'Deposits', icon: ArrowDownLeft },
            { id: 'withdrawal' as const, label: 'Withdrawals', icon: ArrowUpRight },
            { id: 'runner-purchases' as const, label: 'Runner purchases', icon: ShoppingBag },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              title={label}
              aria-label={label}
              onClick={() => { setActiveView(id); setMobileNavOpen(false); }}
              className={`grid h-11 w-11 place-items-center rounded-xl border-l-[3px] transition ${activeView === id ? 'border-cyan-300 bg-[#142b5b] text-cyan-200' : 'border-transparent text-[#c5bfbb] hover:bg-[#10234a]'}`}
            >
              <Icon className="h-5 w-5" />
            </button>
          ))}
          {role === 'admin' && (
            <>
              <div className="mt-3 h-px w-8 bg-[#24466f]" />
              <button
                title="Runner"
                aria-label="Runner"
                onClick={() => { setActiveView('runner'); setMobileNavOpen(false); }}
                className={`grid h-11 w-11 place-items-center rounded-xl border-l-[3px] transition ${activeView === 'runner' ? 'border-cyan-300 bg-[#142b5b] text-cyan-200' : 'border-transparent text-[#c5bfbb] hover:bg-[#10234a]'}`}
              >
                <Footprints className="h-5 w-5" />
              </button>
              <button
                title="Runner prices"
                aria-label="Runner prices"
                onClick={() => { setActiveView('runner-pricing'); setMobileNavOpen(false); }}
                className={`grid h-11 w-11 place-items-center rounded-xl border-l-[3px] transition ${activeView === 'runner-pricing' ? 'border-cyan-300 bg-[#142b5b] text-cyan-200' : 'border-transparent text-[#c5bfbb] hover:bg-[#10234a]'}`}
              >
                <Percent className="h-5 w-5" />
              </button>
              <button
                title="Runner cooldowns"
                aria-label="Runner cooldowns"
                onClick={() => { setActiveView('runner-cooldowns'); setMobileNavOpen(false); }}
                className={`grid h-11 w-11 place-items-center rounded-xl border-l-[3px] transition ${activeView === 'runner-cooldowns' ? 'border-cyan-300 bg-[#142b5b] text-cyan-200' : 'border-transparent text-[#c5bfbb] hover:bg-[#10234a]'}`}
              >
                <Clock3 className="h-5 w-5" />
              </button>
              <button
                title="VRS rewards"
                aria-label="VRS rewards"
                onClick={() => { setActiveView('vrs'); setMobileNavOpen(false); }}
                className={`grid h-11 w-11 place-items-center rounded-xl border-l-[3px] transition ${activeView === 'vrs' ? 'border-cyan-300 bg-[#142b5b] text-cyan-200' : 'border-transparent text-[#c5bfbb] hover:bg-[#10234a]'}`}
              >
                <CircleDollarSign className="h-5 w-5" />
              </button>
              <button
                title="User profile"
                aria-label="User profile"
                onClick={() => { setActiveView('profile'); setMobileNavOpen(false); }}
                className={`grid h-11 w-11 place-items-center rounded-xl border-l-[3px] transition ${activeView === 'profile' ? 'border-cyan-300 bg-[#142b5b] text-cyan-200' : 'border-transparent text-[#c5bfbb] hover:bg-[#10234a]'}`}
              >
                <UserRound className="h-5 w-5" />
              </button>
              <button
                title="Announcement"
                aria-label="Announcement"
                onClick={() => { setActiveView('announcement'); setMobileNavOpen(false); }}
                className={`grid h-11 w-11 place-items-center rounded-xl border-l-[3px] transition ${activeView === 'announcement' ? 'border-cyan-300 bg-[#142b5b] text-cyan-200' : 'border-transparent text-[#c5bfbb] hover:bg-[#10234a]'}`}
              >
                <Megaphone className="h-5 w-5" />
              </button>
              <button
                title="Telegram auto-announcement"
                aria-label="Telegram auto-announcement"
                onClick={() => { setActiveView('telegram-announcement'); setMobileNavOpen(false); }}
                className={`grid h-11 w-11 place-items-center rounded-xl border-l-[3px] transition ${activeView === 'telegram-announcement' ? 'border-cyan-300 bg-[#142b5b] text-cyan-200' : 'border-transparent text-[#c5bfbb] hover:bg-[#10234a]'}`}
              >
                <Send className="h-5 w-5" />
              </button>
              <button
                title="Staff team"
                aria-label="Staff team"
                onClick={() => { setActiveView('staff-team'); setMobileNavOpen(false); }}
                className={`grid h-11 w-11 place-items-center rounded-xl border-l-[3px] transition ${activeView === 'staff-team' ? 'border-cyan-300 bg-[#142b5b] text-cyan-200' : 'border-transparent text-[#c5bfbb] hover:bg-[#10234a]'}`}
              >
                <Users className="h-5 w-5" />
              </button>
              <button
                title="Security and accounts"
                aria-label="Security and accounts"
                onClick={() => { setActiveView('security'); setMobileNavOpen(false); }}
                className={`grid h-11 w-11 place-items-center rounded-xl border-l-[3px] transition ${activeView === 'security' ? 'border-cyan-300 bg-[#142b5b] text-cyan-200' : 'border-transparent text-[#c5bfbb] hover:bg-[#10234a]'}`}
              >
                <ShieldCheck className="h-5 w-5" />
              </button>
            </>
          )}
          <div className="mt-3 h-px w-8 bg-[#24466f]" />
        </nav>
        <span className="text-[10px] font-semibold text-[#817c79]">v1.0.0</span>
      </aside>

      {mobileNavOpen && <button aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} className="fixed inset-0 z-20 bg-black/60 md:hidden" />}

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex h-[62px] items-center justify-between border-b border-[#1e3a78] bg-[#071735]/95 px-4 backdrop-blur sm:px-7">
          <div className="flex items-center gap-4">
            <button className="rounded-md border border-[#24466f] p-1.5 md:hidden" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation">
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm font-semibold">
              {activeView === 'overview' ? <LayoutDashboard className="h-4 w-4 text-[#f15408]" /> : activeView === 'security' ? <ShieldCheck className="h-4 w-4 text-[#f15408]" /> : activeView === 'staff-team' ? <Users className="h-4 w-4 text-cyan-300" /> : activeView === 'runner-purchases' ? <ShoppingBag className="h-4 w-4 text-[#f15408]" /> : activeView === 'runner' ? <Footprints className="h-4 w-4 text-cyan-300" /> : activeView === 'runner-pricing' ? <Percent className="h-4 w-4 text-cyan-300" /> : activeView === 'profile' ? <UserRound className="h-4 w-4 text-[#f15408]" /> : activeView === 'announcement' ? <Megaphone className="h-4 w-4 text-cyan-300" /> : activeView === 'telegram-announcement' ? <Send className="h-4 w-4 text-cyan-300" /> : activeView === 'vrs' ? <CircleDollarSign className="h-4 w-4 text-cyan-300" /> : activeView === 'runner-cooldowns' ? <Clock3 className="h-4 w-4 text-cyan-300" /> : <ArrowLeftRight className="h-4 w-4 text-[#f15408]" />}
              {activeView === 'overview' ? 'Dashboard' : activeView === 'security' ? 'Security & accounts' : activeView === 'staff-team' ? 'Staff team' : activeView === 'deposit' ? 'Deposits' : activeView === 'withdrawal' ? 'Withdrawals' : activeView === 'runner-purchases' ? 'Runner purchases' : activeView === 'runner' ? 'Runner' : activeView === 'runner-pricing' ? 'Runner prices' : activeView === 'announcement' ? 'Announcement' : activeView === 'telegram-announcement' ? 'Telegram auto-announcement' : activeView === 'vrs' ? 'VRS rewards' : activeView === 'runner-cooldowns' ? 'Runner cooldowns' : 'User profile'}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden rounded-md border border-[#24466f] px-3 py-2 text-[11px] sm:block">
              <span className="text-[#c5bfbb]">Total deposits: </span>
              <strong className="text-emerald-400">{currency.format(depositTotal)}</strong>
            </div>
            <div className="hidden items-center gap-2 text-xs sm:flex">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-[#142b5b] text-cyan-200"><ShieldCheck className="h-4 w-4" /></span>
              <span className="max-w-[150px] truncate">{email}</span>
              {role && <span className="rounded-full bg-[#142b5b] px-2 py-1 text-[9px] font-bold uppercase text-cyan-200">{role}</span>}
              <ChevronDown className="h-3 w-3 text-[#948c87]" />
            </div>
            <button onClick={logout} title="Sign out" aria-label="Sign out" className="rounded-lg p-2 text-[#c5bfbb] hover:bg-[#10234a] hover:text-white">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-[1500px] space-y-6 p-4 sm:p-7">
          {error && (
            <div role="alert" className="flex items-center justify-between rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              <span>{error}</span>
              <button onClick={() => setError('')} aria-label="Dismiss error" className="ml-4 text-lg leading-none">×</button>
            </div>
          )}

          {notice && (
            <div role="status" className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
              <span>{notice}</span>
              <button onClick={() => setNotice('')} aria-label="Dismiss notice" className="ml-4 text-lg leading-none">×</button>
            </div>
          )}

          {activeView !== 'security' && activeView !== 'staff-team' && activeView !== 'profile' && activeView !== 'runner-pricing' && activeView !== 'runner' && activeView !== 'announcement' && activeView !== 'telegram-announcement' && activeView !== 'vrs' && activeView !== 'runner-cooldowns' && <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {rangeLabels.map(({ id, label }) => (
                <button
                  key={id}
                  onClick={() => setDateRange(id)}
                  className={`rounded-full border px-3.5 py-1.5 text-[11px] font-semibold transition ${dateRange === id ? 'border-cyan-300 bg-[#142b5b] text-white' : 'border-[#24466f] bg-[#081b3d] text-[#c0b8b3] hover:border-cyan-300'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-1.5 text-[11px] text-[#99908b] sm:flex"><CalendarDays className="h-3.5 w-3.5" /> Created time</span>
              <button
                onClick={() => void refreshTransactions()}
                disabled={isRefreshing}
                className="flex items-center gap-2 rounded-lg border border-[#24466f] bg-[#10234a] px-3 py-2 text-xs font-semibold text-white hover:border-cyan-300 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>}

          {activeView === 'security' && role === 'admin' && (
            <section className="grid gap-5 xl:grid-cols-2">
                <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-5 sm:p-6">
                <div className="mb-5 flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-500/10 text-orange-400"><KeyRound className="h-5 w-5" /></span>
                  <div>
                    <h2 className="text-base font-bold">Change your password</h2>
                    <p className="mt-1 text-xs text-[#99908b]">Requires your current password and a fresh authenticator code.</p>
                  </div>
                </div>
                <form onSubmit={changePassword} className="space-y-3">
                  <PasswordField id="current-admin-password" label="Current password" value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" />
                  <PasswordField id="new-admin-password" label="New password (12+ characters)" value={newPassword} onChange={setNewPassword} autoComplete="new-password" minLength={12} />
                  <PasswordField id="confirm-admin-password" label="Confirm new password" value={confirmNewPassword} onChange={setConfirmNewPassword} autoComplete="new-password" minLength={12} />
                  <CodeField id="password-change-code" value={passwordCode} onChange={setPasswordCode} />
                  <p className="text-[10px] leading-4 text-[#8f8985]">Authenticator codes can only be used once. Wait for a new code after signing in before confirming this change.</p>
                  <button disabled={isChangingPassword} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#e94f08] px-4 py-3 text-sm font-bold text-white hover:bg-[#ff6418] disabled:opacity-50">
                    {isChangingPassword && <LoaderCircle className="h-4 w-4 animate-spin" />}
                    Update password
                  </button>
                </form>
              </div>

              <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-5 sm:p-6">
                <div className="mb-5 flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-500/10 text-orange-400"><UserPlus className="h-5 w-5" /></span>
                  <div>
                    <h2 className="text-base font-bold">Create an admin or staff account</h2>
                    <p className="mt-1 text-xs text-[#99908b]">The new account will enroll Google Authenticator at first sign-in.</p>
                  </div>
                </div>
                <form onSubmit={createAccount} className="space-y-3">
                  <label className="block text-xs font-semibold text-[#d6cfcb]" htmlFor="new-account-email">Gmail / email</label>
                  <input id="new-account-email" type="email" required maxLength={254} autoComplete="off" value={staffEmail} onChange={(event) => setStaffEmail(event.target.value)} placeholder="person@gmail.com" className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300" />
                  <label className="block text-xs font-semibold text-[#d6cfcb]" htmlFor="new-account-role">Account role</label>
                  <select id="new-account-role" value={staffRole} onChange={(event) => setStaffRole(event.target.value as AdminRole)} className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300">
                    <option value="staff">Staff — view transactions only</option>
                    <option value="admin">Admin — manage accounts and security</option>
                  </select>
                  <PasswordField id="new-account-password" label="Initial password (12+ characters)" value={staffPassword} onChange={setStaffPassword} autoComplete="new-password" minLength={12} />
                  <PasswordField id="confirm-account-password" label="Confirm initial password" value={confirmStaffPassword} onChange={setConfirmStaffPassword} autoComplete="new-password" minLength={12} />
                  <CodeField id="create-account-code" value={staffCode} onChange={setStaffCode} />
                  <p className="text-[10px] leading-4 text-[#8f8985]">Enter a fresh code from your authenticator to confirm account creation. The new account will set up its own authenticator at first sign-in.</p>
                  <button disabled={isCreatingAccount} className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#27508d] bg-[#10234a] px-4 py-3 text-sm font-bold text-cyan-100 hover:bg-[#142b5b] disabled:opacity-50">
                    {isCreatingAccount && <LoaderCircle className="h-4 w-4 animate-spin" />}
                    Create account
                  </button>
                </form>
              </div>
            </section>
          )}

          {activeView === 'staff-team' && role === 'admin' && (
            <section className="overflow-hidden rounded-xl border border-[#1e3a78] bg-[#081b3d]">
              <div className="flex items-center justify-between gap-3 border-b border-[#1e3a78] px-4 py-4 sm:px-5">
                <div>
                  <h2 className="text-sm font-bold text-white">Staff team</h2>
                  <p className="mt-1 text-[11px] text-[#8f9fba]">Registered administrator and staff accounts</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTeamRefreshKey((key) => key + 1)}
                  disabled={isLoadingTeam}
                  className="flex items-center gap-2 rounded-lg border border-[#24466f] bg-[#10234a] px-3 py-2 text-xs font-semibold text-white hover:border-cyan-300 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoadingTeam ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left">
                  <thead className="bg-[#06132e] text-[10px] uppercase tracking-wider text-[#8f9fba]">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Email</th>
                      <th className="px-5 py-3 font-semibold">Role</th>
                      <th className="px-5 py-3 font-semibold">Status</th>
                      <th className="px-5 py-3 font-semibold">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e3a78] text-xs">
                    {isLoadingTeam ? (
                      <tr><td colSpan={4} className="px-5 py-12 text-center text-[#8f9fba]"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin text-cyan-300" />Loading staff team…</td></tr>
                    ) : teamMembers.length === 0 ? (
                      <tr><td colSpan={4} className="px-5 py-12 text-center text-[#8f9fba]">No registered admin or staff accounts found.</td></tr>
                    ) : teamMembers.map((member) => (
                      <tr key={member.email} className="hover:bg-[#10234a]">
                        <td className="px-5 py-3.5 font-medium text-white">{member.email}</td>
                        <td className="px-5 py-3.5">
                          <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${member.role === 'admin' ? 'bg-[#142b5b] text-cyan-200' : 'bg-slate-700/60 text-slate-200'}`}>{member.role}</span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${member.status === 'active' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300'}`}>{member.status}</span>
                        </td>
                        <td className="px-5 py-3.5 text-[#aab9d0]">{member.createdAt ? new Date(member.createdAt).toLocaleDateString() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeView === 'runner' && role === 'admin' && (
            <section className="grid gap-5 xl:grid-cols-2">
              <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-5 sm:p-6">
                <div className="mb-5">
                  <h2 className="text-base font-bold text-white">Runner settings</h2>
                  <p className="mt-1 text-xs leading-5 text-[#99908b]">Changes to earning, daily distance, health, and repair cost apply to every Runner of the selected type.</p>
                </div>
                {isLoadingRunnerRules ? (
                  <p className="py-8 text-center text-xs text-[#8f9fba]">
                    <LoaderCircle className="mx-auto mb-2 h-4 w-4 animate-spin text-cyan-300" />
                    Loading Runner settings…
                  </p>
                ) : (
                  <form onSubmit={saveRunnerRule} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="runner-rule-type">Runner type</label>
                      <select
                        id="runner-rule-type"
                        value={selectedRuleRunner}
                        onChange={(event) => {
                          const runnerId = event.target.value;
                          const rule = runnerRules?.[runnerId as keyof RunnerRules];
                          setSelectedRuleRunner(runnerId);
                          setRunnerEarningInput(String(rule?.earningRate ?? 0));
                          setRunnerKmLimitInput(String(rule?.kmLimitPerDay ?? 1));
                          setRunnerHealthLimitInput(String(rule?.healthLimit ?? 10));
                          setRunnerRepairCostInput(String(rule?.repairCost ?? 10));
                        }}
                        className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                      >
                        {Object.entries(runnerNames).map(([runnerId, name]) => <option key={runnerId} value={runnerId}>{name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="runner-earning-rate">Earnings per km (₱)</label>
                      <input
                        id="runner-earning-rate"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={runnerEarningInput}
                        onChange={(event) => setRunnerEarningInput(event.target.value)}
                        className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="runner-km-limit">Max km/day</label>
                        <input
                          id="runner-km-limit"
                          type="number"
                          min="0.1"
                          step="0.1"
                          required
                          value={runnerKmLimitInput}
                          onChange={(event) => setRunnerKmLimitInput(event.target.value)}
                          className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="runner-health-limit">Health limit</label>
                        <input
                          id="runner-health-limit"
                          type="number"
                          min="1"
                          max="1000"
                          step="1"
                          required
                          value={runnerHealthLimitInput}
                          onChange={(event) => setRunnerHealthLimitInput(event.target.value)}
                          className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="runner-repair-cost">Repair cost / point (₱)</label>
                        <input
                          id="runner-repair-cost"
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          value={runnerRepairCostInput}
                          onChange={(event) => setRunnerRepairCostInput(event.target.value)}
                          className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                        />
                      </div>
                    </div>
                    <button
                      disabled={isSavingRunnerRule || !runnerRules}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#e94f08] px-4 py-3 text-sm font-bold text-white hover:bg-[#ff6418] disabled:opacity-50"
                    >
                      {isSavingRunnerRule && <LoaderCircle className="h-4 w-4 animate-spin" />}
                      Save Runner settings
                    </button>
                  </form>
                )}
              </div>

              <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-5 sm:p-6">
                <div className="mb-5">
                  <h2 className="text-base font-bold text-white">Give a Runner to a user</h2>
                  <p className="mt-1 text-xs leading-5 text-[#99908b]">Enter the user’s five-digit Stepora ID. The Runner is added to their inventory without a balance charge.</p>
                </div>
                <form onSubmit={grantRunner} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="grant-runner-user-id">Stepora ID</label>
                    <input
                      id="grant-runner-user-id"
                      type="text"
                      required
                      inputMode="numeric"
                      pattern="[0-9]{5}"
                      maxLength={5}
                      value={grantRunnerUserId}
                      onChange={(event) => setGrantRunnerUserId(event.target.value)}
                      placeholder="12345"
                      className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="grant-runner-type">Runner type</label>
                    <select
                      id="grant-runner-type"
                      value={grantRunnerType}
                      onChange={(event) => setGrantRunnerType(event.target.value)}
                      className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                    >
                      {Object.entries(runnerNames).map(([runnerId, name]) => <option key={runnerId} value={runnerId}>{name}</option>)}
                    </select>
                  </div>
                  <button
                    disabled={isGrantingRunner}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#27508d] bg-[#10234a] px-4 py-3 text-sm font-bold text-cyan-100 hover:bg-[#142b5b] disabled:opacity-50"
                  >
                    {isGrantingRunner && <LoaderCircle className="h-4 w-4 animate-spin" />}
                    Give Runner
                  </button>
                </form>
              </div>
            </section>
          )}

          {activeView === 'runner-pricing' && role === 'admin' && (
            <section className="max-w-2xl rounded-xl border border-[#1e3a78] bg-[#081b3d] p-5 sm:p-6">
              <div className="mb-5">
                <h2 className="text-base font-bold text-white">Runner market pricing</h2>
                <p className="mt-1 text-xs leading-5 text-[#99908b]">
                  Set a percentage discount. The sale price is calculated from the original price and applies immediately to the market and purchases.
                </p>
              </div>
              {isLoadingRunnerPrices ? (
                <p className="py-8 text-center text-xs text-[#8f9fba]">
                  <LoaderCircle className="mx-auto mb-2 h-4 w-4 animate-spin text-cyan-300" />
                  Loading runner prices…
                </p>
              ) : (
                <form onSubmit={saveRunnerPrice} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="price-runner-type">Runner type</label>
                    <select
                      id="price-runner-type"
                      value={selectedPriceRunner}
                      onChange={(event) => {
                        const runnerId = event.target.value;
                        const price = runnerPrices[runnerId];
                        setSelectedPriceRunner(runnerId);
                        setOriginalPriceInput(String(price?.originalPrice ?? 0));
                        setNewPriceInput(String(price?.newPrice ?? 0));
                        setDiscountInput(String(price?.discountPercentage ?? 0));
                      }}
                      className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                    >
                      {Object.entries(runnerNames).map(([runnerId, name]) => (
                        <option key={runnerId} value={runnerId}>{name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="runner-original-price">Original price</label>
                      <input
                        id="runner-original-price"
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        value={originalPriceInput}
                        onChange={(event) => {
                          const value = event.target.value;
                          setOriginalPriceInput(value);
                          const originalPrice = Number(value);
                          const discountPercentage = Number(discountInput);
                          if (originalPrice > 0 && Number.isFinite(discountPercentage)) {
                            const newPrice = Math.round(originalPrice * (1 - discountPercentage / 100) * 100) / 100;
                            setNewPriceInput(String(newPrice));
                          }
                        }}
                        className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="runner-new-price">New price</label>
                      <input
                        id="runner-new-price"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={newPriceInput}
                        onChange={(event) => {
                          const value = event.target.value;
                          setNewPriceInput(value);
                          const originalPrice = Number(originalPriceInput);
                          const newPrice = Number(value);
                          if (originalPrice > 0 && Number.isFinite(newPrice)) {
                            const discountPercentage = Math.max(0, Math.min(100, (1 - newPrice / originalPrice) * 100));
                            setDiscountInput(discountPercentage.toFixed(4).replace(/\.?0+$/, ''));
                          }
                        }}
                        className="w-full rounded-lg border border-emerald-500/30 bg-[#06132e] px-3 py-2.5 text-sm font-bold text-emerald-200 outline-none focus:border-emerald-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="runner-discount">Discount percentage</label>
                    <div className="relative">
                      <input
                        id="runner-discount"
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        required
                        value={discountInput}
                        onChange={(event) => {
                          const value = event.target.value;
                          setDiscountInput(value);
                          const discountPercentage = Number(value);
                          const originalPrice = Number(originalPriceInput);
                          if (originalPrice > 0 && Number.isFinite(discountPercentage) && discountPercentage >= 0 && discountPercentage <= 100) {
                            const newPrice = Math.round(originalPrice * (1 - discountPercentage / 100) * 100) / 100;
                            setNewPriceInput(String(newPrice));
                          }
                        }}
                        className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 pr-9 text-sm text-white outline-none focus:border-cyan-300"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[#8f9fba]">%</span>
                    </div>
                    <p className="mt-1.5 text-[10px] text-[#8f9fba]">Enter 0 to remove the discount and hide the sale badge on the market.</p>
                  </div>
                  <button
                    disabled={isSavingRunnerPrice || !runnerPrices[selectedPriceRunner]}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#e94f08] px-4 py-3 text-sm font-bold text-white hover:bg-[#ff6418] disabled:opacity-50"
                  >
                    {isSavingRunnerPrice && <LoaderCircle className="h-4 w-4 animate-spin" />}
                    Save runner price
                  </button>
                </form>
              )}
            </section>
          )}

          {activeView === 'announcement' && role === 'admin' && (
            <section className="max-w-3xl rounded-xl border border-[#1e3a78] bg-[#081b3d] p-5 sm:p-6">
              <div className="mb-5 flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-500/10 text-cyan-300"><Megaphone className="h-5 w-5" /></span>
                <div>
                  <h2 className="text-base font-bold text-white">Edit user announcement</h2>
                  <p className="mt-1 text-xs leading-5 text-[#8f9fba]">Changes are saved for all users and appear in the app announcement. A new version will be shown even to users who dismissed the previous one.</p>
                </div>
              </div>
              {isLoadingAnnouncement ? (
                <p className="py-8 text-center text-xs text-[#8f9fba]">
                  <LoaderCircle className="mx-auto mb-2 h-4 w-4 animate-spin text-cyan-300" />
                  Loading announcement…
                </p>
              ) : (
                <form onSubmit={saveAnnouncement} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="announcement-title-input">Title</label>
                    <input
                      id="announcement-title-input"
                      required
                      maxLength={120}
                      value={announcement.title}
                      onChange={(event) => setAnnouncement((current) => ({ ...current, title: event.target.value }))}
                      className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="announcement-subtitle-input">Subtitle</label>
                    <input
                      id="announcement-subtitle-input"
                      maxLength={200}
                      value={announcement.subtitle}
                      onChange={(event) => setAnnouncement((current) => ({ ...current, subtitle: event.target.value }))}
                      className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="announcement-body-input">Announcement body</label>
                    <textarea
                      id="announcement-body-input"
                      required
                      maxLength={5000}
                      rows={10}
                      value={announcement.body}
                      onChange={(event) => setAnnouncement((current) => ({ ...current, body: event.target.value }))}
                      aria-describedby="announcement-body-help"
                      className="w-full resize-y rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm leading-6 text-white outline-none focus:border-cyan-300"
                    />
                    <p id="announcement-body-help" className="mt-1.5 text-[10px] text-[#8f9fba]">Separate paragraphs with a blank line. Single line breaks are preserved.</p>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-[#d6cfcb]" htmlFor="announcement-image-input">
                        Announcement image or GIF (optional)
                      </label>
                      <span className="text-[11px] text-[#8f9fba]">Supports GIF, PNG, JPEG, WebP, SVG</span>
                    </div>

                    <input
                      ref={announcementImageInputRef}
                      type="file"
                      accept="image/gif,image/png,image/jpeg,image/webp,image/svg+xml,image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) processImageFile(file);
                        e.target.value = '';
                      }}
                    />

                    {/* Drag and Drop / Choose File Zone */}
                    <div
                      onDragOver={(e) => { e.preventDefault(); setIsDraggingImage(true); }}
                      onDragLeave={() => setIsDraggingImage(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingImage(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) processImageFile(file);
                      }}
                      className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-4 text-center transition ${
                        isDraggingImage
                          ? 'border-cyan-400 bg-cyan-950/30'
                          : 'border-[#24466f] bg-[#06132e] hover:border-cyan-500/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={isProcessingAnnouncementImage}
                          onClick={() => announcementImageInputRef.current?.click()}
                          className="flex items-center gap-1.5 rounded-md bg-[#142b5b] px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-[#1a3875] disabled:opacity-50"
                        >
                          {isProcessingAnnouncementImage ? (
                            <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          <span>Choose image or GIF file</span>
                        </button>
                        <span className="text-xs text-[#8f9fba]">or drag &amp; drop here</span>
                      </div>
                      <p className="mt-1 text-[10px] text-[#8f9fba]">
                        Accepts animated GIFs, PNG, JPEG, WebP, or SVG
                      </p>
                    </div>

                    {/* URL or relative path manual input */}
                    <div className="relative">
                      <input
                        id="announcement-image-input"
                        type="text"
                        value={announcement.imageUrl.startsWith('data:') ? '' : announcement.imageUrl}
                        onChange={(event) => {
                          setAnnouncementImageError('');
                          setAnnouncement((current) => ({ ...current, imageUrl: event.target.value }));
                        }}
                        placeholder={announcement.imageUrl.startsWith('data:') ? 'Custom image / GIF inserted from file' : 'Or enter URL: https://example.com/banner.gif or /images/stepora-announcement.png'}
                        className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-xs text-white outline-none focus:border-cyan-300 placeholder:text-[#5e718d]"
                      />
                      {announcement.imageUrl && !announcement.imageUrl.startsWith('data:') && (
                        <button
                          type="button"
                          onClick={() => setAnnouncement((current) => ({ ...current, imageUrl: '' }))}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#8f9fba] hover:text-white"
                          title="Clear URL"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {announcementImageError && (
                      <p className="text-xs text-rose-300">{announcementImageError}</p>
                    )}

                    {/* Live Preview Card */}
                    {announcement.imageUrl && (
                      <div className="relative overflow-hidden rounded-lg border border-[#24466f] bg-[#050e24] p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                              <ImageIcon className="h-3.5 w-3.5" />
                              Image Preview
                            </span>
                            <span className="rounded bg-[#142b5b] px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200">
                              {getImageTypeLabel(announcement.imageUrl)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setAnnouncement((current) => ({ ...current, imageUrl: '' }));
                              setAnnouncementImageError('');
                            }}
                            className="flex items-center gap-1 rounded bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/20"
                            title="Remove image"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Remove</span>
                          </button>
                        </div>
                        <div className="relative flex max-h-56 items-center justify-center overflow-hidden rounded bg-[#020714] p-2">
                          <img
                            src={announcement.imageUrl}
                            alt="Announcement visual"
                            className="max-h-52 w-auto max-w-full object-contain"
                            onError={() => setAnnouncementImageError('Unable to load or display image from this source.')}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                  <button
                    disabled={isSavingAnnouncement}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#e94f08] px-4 py-3 text-sm font-bold text-white hover:bg-[#ff6418] disabled:opacity-50"
                  >
                    {isSavingAnnouncement && <LoaderCircle className="h-4 w-4 animate-spin" />}
                    Save announcement
                  </button>
                </form>
              )}
            </section>
          )}

          {activeView === 'telegram-announcement' && role === 'admin' && (
            <section className="max-w-3xl space-y-5">
              <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-5 sm:p-6">
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-500/10 text-cyan-300"><Send className="h-5 w-5" /></span>
                    <div>
                      <h2 className="text-base font-bold text-white">Telegram auto-announcement</h2>
                      <p className="mt-1 text-xs leading-5 text-[#8f9fba]">Send recurring text and image announcements to your Telegram group or channel.</p>
                    </div>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase ${isTelegramBotConfigured ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-amber-500/40 bg-amber-500/10 text-amber-200'}`}>
                    {isTelegramBotConfigured ? 'Bot token configured' : 'Bot token missing'}
                  </span>
                </div>

                {!isTelegramBotConfigured && (
                  <div className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs leading-5 text-amber-100">
                    Add <code>TELEGRAM_ANNOUNCEMENT_BOT_TOKEN</code> to the backend environment, then restart or redeploy the API. This is separate from the signup bot token. Never put a bot token in this admin page or a <code>VITE_</code> variable.
                  </div>
                )}

                {isLoadingTelegramAnnouncement ? (
                  <p className="py-8 text-center text-xs text-[#8f9fba]">
                    <LoaderCircle className="mx-auto mb-2 h-4 w-4 animate-spin text-cyan-300" />
                    Loading Telegram settings…
                  </p>
                ) : (
                  <div className="space-y-5">
                    <section className="space-y-3 rounded-lg border border-[#24466f] bg-[#06132e] p-4">
                      <div>
                        <h3 className="text-sm font-bold text-white">Saved group/channel destinations</h3>
                        <p className="mt-1 text-[11px] text-[#8f9fba]">Save a group/channel ID and optional forum topic ID once, then reuse that exact destination.</p>
                      </div>
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          void addTelegramDestination();
                        }}
                        className="flex flex-col gap-2 sm:flex-row"
                      >
                        <input
                          required
                          maxLength={64}
                          value={newTelegramDestination}
                          onChange={(event) => setNewTelegramDestination(event.target.value)}
                          placeholder="-1003738496440 or @yourchannel"
                          className="min-w-0 flex-1 rounded-lg border border-[#24466f] bg-[#081b3d] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                          aria-label="New Telegram group or channel chat ID"
                        />
                        <input
                          maxLength={10}
                          inputMode="numeric"
                          value={newTelegramTopicId}
                          onChange={(event) => setNewTelegramTopicId(event.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="Topic ID (optional)"
                          className="min-w-0 flex-1 rounded-lg border border-[#24466f] bg-[#081b3d] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                          aria-label="Optional Telegram forum topic ID"
                        />
                        <button
                          type="submit"
                          disabled={isSavingTelegramDestination || telegramDestinations.length >= 100}
                          className="flex items-center justify-center gap-1.5 rounded-lg bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
                        >
                          {isSavingTelegramDestination && <LoaderCircle className="h-4 w-4 animate-spin" />}
                          Save destination
                        </button>
                      </form>
                      {telegramDestinations.length > 0 ? (
                        <div className="max-h-40 space-y-1 overflow-y-auto">
                          {telegramDestinations.map((destination) => {
                            const destinationKey = getTelegramDestinationKey(destination);
                            const isInUse = persistedTelegramDestinationKeys.includes(destinationKey)
                              || telegramAnnouncements.some((announcement) => announcement.destinations.some(
                                (item) => getTelegramDestinationKey(item) === destinationKey,
                              ));
                            return (
                              <div key={destinationKey} className="flex items-center justify-between gap-2 rounded-md bg-[#081b3d] px-3 py-2">
                                <span className="break-all text-xs text-[#d6e2f5]">{getTelegramDestinationLabel(destination)}</span>
                                <button
                                  type="button"
                                  disabled={isSavingTelegramDestination || isInUse}
                                  onClick={() => void removeTelegramDestination(destination)}
                                  className="shrink-0 rounded p-1.5 text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
                                  aria-label={`Remove saved destination ${getTelegramDestinationLabel(destination)}`}
                                  title={isInUse ? 'Unselect from all announcements and save before removing' : 'Remove from reusable list'}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-[10px] text-[#8f9fba]">No saved destinations yet.</p>
                      )}
                    </section>

                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-bold text-white">Your announcements</h3>
                          <p className="mt-1 text-[11px] text-[#8f9fba]">Manage up to 10 announcements, each with its own message, destinations, and schedule.</p>
                        </div>
                        <button
                          type="button"
                          disabled={telegramAnnouncements.length >= 10}
                          onClick={addTelegramAnnouncement}
                          className="flex items-center gap-1.5 rounded-lg bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
                        >
                          <Plus className="h-4 w-4" /> Add announcement
                        </button>
                      </div>
                      {telegramAnnouncements.length > 0 && (
                        <div className="space-y-2">
                          {telegramAnnouncements.map((item, index) => (
                            <div
                              key={item.id}
                              className={`flex items-center gap-2 rounded-lg border p-2 ${item.id === activeTelegramAnnouncementId ? 'border-cyan-400/60 bg-cyan-500/10' : 'border-[#24466f] bg-[#06132e]'}`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTelegramAnnouncementId(item.id);
                                  setTelegramAnnouncementImageError('');
                                }}
                                className="min-w-0 flex-1 px-2 py-1 text-left"
                              >
                                <span className="block truncate text-xs font-semibold text-white">
                                  {item.text.split('\n').find((line) => line.trim()) || `Announcement ${index + 1}`}
                                </span>
                                <span className="mt-1 block text-[10px] text-[#8f9fba]">
                                  {item.enabled ? 'Automatic posting on' : 'Paused'} · {item.destinations.length} destination{item.destinations.length === 1 ? '' : 's'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => removeTelegramAnnouncement(item.id)}
                                className="rounded-md p-2 text-rose-300 hover:bg-rose-500/10"
                                aria-label={`Remove announcement ${index + 1}`}
                                title="Remove announcement"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {activeTelegramAnnouncement ? (
                  <form onSubmit={saveTelegramAnnouncement} className="space-y-5">
                    <label className="flex items-center justify-between gap-4 rounded-lg border border-[#24466f] bg-[#06132e] px-4 py-3">
                      <span>
                        <span className="block text-sm font-semibold text-white">Automatic posting</span>
                        <span className="mt-1 block text-[11px] text-[#8f9fba]">Posts start after the selected interval when enabled.</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={activeTelegramAnnouncement.enabled}
                        onChange={(event) => updateTelegramAnnouncement(activeTelegramAnnouncement.id, { enabled: event.target.checked })}
                        className="h-4 w-4 accent-cyan-400"
                      />
                    </label>

                    <div>
                      <p className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]">Group/channel and topic destinations</p>
                      {telegramDestinations.length > 0 ? (
                        <fieldset className="mt-3 max-h-48 space-y-2 overflow-y-auto rounded-lg border border-[#24466f] bg-[#06132e] p-3">
                          <legend className="px-1 text-[10px] font-semibold text-cyan-200">Select up to 20 saved destinations</legend>
                          {telegramDestinations.map((destination) => {
                            const destinationKey = getTelegramDestinationKey(destination);
                            const isSelected = activeTelegramAnnouncement.destinations.some(
                              (item) => getTelegramDestinationKey(item) === destinationKey,
                            );
                            return (
                              <label key={destinationKey} className="flex items-center gap-2 text-xs text-[#d6e2f5]">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  disabled={!isSelected && activeTelegramAnnouncement.destinations.length >= 20}
                                  onChange={(event) => {
                                    const nextDestinations = event.target.checked
                                      ? [...activeTelegramAnnouncement.destinations, destination]
                                      : activeTelegramAnnouncement.destinations.filter(
                                        (item) => getTelegramDestinationKey(item) !== destinationKey,
                                      );
                                    updateTelegramAnnouncement(activeTelegramAnnouncement.id, { destinations: nextDestinations });
                                  }}
                                  className="h-3.5 w-3.5 accent-cyan-400"
                                />
                                <span className="break-all">{getTelegramDestinationLabel(destination)}</span>
                              </label>
                            );
                          })}
                        </fieldset>
                      ) : (
                        <p className="rounded-lg border border-dashed border-[#24466f] px-3 py-4 text-xs text-[#8f9fba]">
                          Save a group/channel destination above before assigning it here.
                        </p>
                      )}
                      <p className="mt-1.5 text-[10px] text-[#8f9fba]">For forum topics, save the topic ID alongside its group chat ID. Leave topic ID blank for channels or the group’s default topic. Add the bot to every destination and grant it permission to post.</p>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="telegram-interval">Posting interval</label>
                      <select
                        id="telegram-interval"
                        value={activeTelegramAnnouncement.intervalMinutes}
                        onChange={(event) => {
                          const option = TELEGRAM_ANNOUNCEMENT_INTERVAL_OPTIONS.find(
                            ({ minutes }) => String(minutes) === event.target.value,
                          );
                          if (option) updateTelegramAnnouncement(activeTelegramAnnouncement.id, { intervalMinutes: option.minutes });
                        }}
                        className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                      >
                        {TELEGRAM_ANNOUNCEMENT_INTERVAL_OPTIONS.map(({ minutes, label }) => (
                          <option key={minutes} value={minutes}>{label}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#d6cfcb]" htmlFor="telegram-announcement-text">Announcement text / photo caption</label>
                      <textarea
                        id="telegram-announcement-text"
                        required
                        maxLength={1024}
                        rows={8}
                        value={activeTelegramAnnouncement.text}
                        onChange={(event) => updateTelegramAnnouncement(activeTelegramAnnouncement.id, { text: event.target.value })}
                        className="w-full resize-y rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-sm leading-6 text-white outline-none focus:border-cyan-300"
                      />
                      <p className="mt-1.5 text-[10px] text-[#8f9fba]">{activeTelegramAnnouncement.text.length}/1,024 characters. Text is sent as plain text; line breaks and emoji are supported.</p>
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="block text-xs font-semibold text-[#d6cfcb]" htmlFor="telegram-announcement-image-url">Announcement image (optional)</label>
                        <span className="text-[10px] text-[#8f9fba]">PNG or JPEG upload, or HTTPS image URL</span>
                      </div>
                      <input
                        ref={telegramAnnouncementImageInputRef}
                        type="file"
                        accept="image/png,image/jpeg"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void processTelegramAnnouncementImage(file);
                          event.target.value = '';
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => telegramAnnouncementImageInputRef.current?.click()}
                          className="flex items-center gap-1.5 rounded-md bg-[#142b5b] px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-[#1a3875]"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Upload image
                        </button>
                        <span className="text-[10px] text-[#8f9fba]">Max 650 KB</span>
                      </div>
                      <input
                        id="telegram-announcement-image-url"
                        type="url"
                        value={activeTelegramAnnouncement.imageUrl.startsWith('data:') ? '' : activeTelegramAnnouncement.imageUrl}
                        onChange={(event) => {
                          setTelegramAnnouncementImageError('');
                          updateTelegramAnnouncement(activeTelegramAnnouncement.id, { imageUrl: event.target.value });
                        }}
                        placeholder={activeTelegramAnnouncement.imageUrl.startsWith('data:') ? 'Custom image uploaded' : 'https://example.com/announcement.jpg'}
                        className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-xs text-white outline-none focus:border-cyan-300"
                      />
                      {telegramAnnouncementImageError && (
                        <p role="alert" className="text-xs text-rose-300">{telegramAnnouncementImageError}</p>
                      )}
                      {activeTelegramAnnouncement.imageUrl && (
                        <div className="overflow-hidden rounded-lg border border-[#24466f] bg-[#050e24] p-3">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                              <ImageIcon className="h-3.5 w-3.5" /> Image preview
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                updateTelegramAnnouncement(activeTelegramAnnouncement.id, { imageUrl: '' });
                                setTelegramAnnouncementImageError('');
                              }}
                              className="flex items-center gap-1 rounded bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                            >
                              <X className="h-3 w-3" /> Remove
                            </button>
                          </div>
                          <div className="flex max-h-64 justify-center overflow-hidden rounded bg-[#020714] p-2">
                            <img
                              src={activeTelegramAnnouncement.imageUrl}
                              alt="Telegram announcement preview"
                              className="max-h-60 max-w-full object-contain"
                              onError={() => setTelegramAnnouncementImageError('Unable to load this image. Use a valid PNG or JPEG URL.')}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="rounded-lg border border-[#24466f] bg-[#06132e] px-4 py-3 text-[11px] leading-5 text-[#aebbd0]">
                      <p>
                        {activeTelegramAnnouncement.enabled
                          ? `Automatic posting is enabled. Next scheduled post: ${activeTelegramAnnouncement.nextRunAt ? new Date(activeTelegramAnnouncement.nextRunAt).toLocaleString() : 'after saving these settings'}.`
                          : 'Automatic posting is paused.'}
                      </p>
                      <p className="mt-1">
                        Last sent: {activeTelegramAnnouncement.lastSentAt ? new Date(activeTelegramAnnouncement.lastSentAt).toLocaleString() : 'Never'}
                      </p>
                      {activeTelegramAnnouncement.lastError && (
                        <p className="mt-2 text-rose-300">Last delivery error: {activeTelegramAnnouncement.lastError}</p>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="submit"
                        disabled={isSavingTelegramAnnouncement || isSendingTelegramAnnouncement}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#e94f08] px-4 py-3 text-sm font-bold text-white hover:bg-[#ff6418] disabled:opacity-50"
                      >
                        {isSavingTelegramAnnouncement && <LoaderCircle className="h-4 w-4 animate-spin" />}
                        Save all announcements
                      </button>
                      <button
                        type="button"
                        disabled={!isTelegramBotConfigured || isSendingTelegramAnnouncement || isSavingTelegramAnnouncement || !activeTelegramAnnouncement}
                        onClick={() => void sendTelegramAnnouncementNow()}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-4 py-3 text-sm font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
                      >
                        {isSendingTelegramAnnouncement ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        Save &amp; send now
                      </button>
                    </div>
                    <p className="text-[10px] leading-5 text-[#8f9fba]">“Save &amp; send now” sends the selected announcement to all its destinations immediately. Automatic posting remains scheduled at its selected interval.</p>
                  </form>
                    ) : (
                      <div className="space-y-3">
                        <p className="rounded-lg border border-dashed border-[#24466f] px-4 py-8 text-center text-xs text-[#8f9fba]">
                          Add an announcement to configure its message, destinations, and schedule.
                        </p>
                        <button
                          type="button"
                          disabled={isSavingTelegramAnnouncement || isSendingTelegramAnnouncement}
                          onClick={() => void saveTelegramAnnouncementList()}
                          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#e94f08] px-4 py-3 text-sm font-bold text-white hover:bg-[#ff6418] disabled:opacity-50"
                        >
                          {isSavingTelegramAnnouncement && <LoaderCircle className="h-4 w-4 animate-spin" />}
                          Save all announcements
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeView === 'vrs' && role === 'admin' && (
            <VrsSection
              activeVrs={activeVrs}
              rewardHistory={vrsRewardHistory}
              isLoading={isLoadingVrs}
              error={vrsError}
              onRefresh={() => setVrsRefreshKey((key) => key + 1)}
            />
          )}

          {activeView === 'runner-cooldowns' && role === 'admin' && (
            <RunnerCooldownSection
              cooldowns={runnerCooldowns}
              isLoading={isLoadingRunnerCooldowns}
              error={runnerCooldownsError}
              serialSearch={runnerCooldownSerialSearch}
              onSerialSearchChange={(value) => setRunnerCooldownSerialSearch(value.replace(/\D/g, '').slice(0, 4))}
              removingId={removingRunnerCooldownId}
              onRemove={handleRemoveRunnerCooldown}
              onRefresh={() => setRunnerCooldownsRefreshKey((key) => key + 1)}
            />
          )}

          {activeView === 'overview' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard
                  title="Registered users"
                  value={registeredUsers === null ? '—' : registeredUsers.toLocaleString()}
                  detail="Total accounts registered"
                  icon={Users}
                  accent="emerald"
                />
                <SummaryCard
                  title="Total deposit amount"
                  value={currency.format(depositTotal)}
                  detail={`${paidDeposits.length} successful deposits in selected range`}
                  icon={ArrowDownLeft}
                  accent="emerald"
                />
                <SummaryCard
                  title="Total withdrawal amount"
                  value={currency.format(withdrawalTotal)}
                  detail={withdrawals.length ? `${successfulWithdrawals.length} completed withdrawals` : 'No withdrawal records are currently stored'}
                  icon={ArrowUpRight}
                  accent="orange"
                />
                <SummaryCard
                  title="Fees earned"
                  value="Not tracked"
                  detail="A fee ledger has not been configured"
                  icon={CircleDollarSign}
                  accent="amber"
                />
              </div>

              <section>
                <h2 className="mb-3 text-lg font-semibold">Trend</h2>
                <div className="grid gap-4 xl:grid-cols-2">
                  <TrendChart transactions={transactions} />
                  <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-4">
                    <div className="mb-5 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-white">Transaction success</h3>
                        <p className="mt-1 text-[11px] text-[#817c79]">Successful payments in selected range</p>
                      </div>
                      <BadgeCheck className="h-4 w-4 text-[#f15408]" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg border border-emerald-900/60 bg-[#071f2d] p-4">
                        <p className="text-xs text-[#a8a09b]">Deposits</p>
                        <p className="mt-2 text-2xl font-semibold text-emerald-400">{paidDeposits.length}</p>
                      </div>
                      <div className="rounded-lg border border-[#24466f] bg-[#10234a] p-4">
                        <p className="text-xs text-[#a8a09b]">Withdrawals</p>
                        <p className="mt-2 text-2xl font-semibold text-orange-400">{successfulWithdrawals.length}</p>
                      </div>
                      <div className="col-span-2 flex items-start gap-2 rounded-lg border border-[#24466f] bg-[#06132e] p-3 text-xs leading-5 text-[#aaa3a0]">
                        <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-[#f15408]" />
                        Accepted requests stay in processing until TurboPay confirms payment. Rejected requests are automatically refunded.
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <TransactionTable
                transactions={filteredTransactions.slice(0, 8)}
                isLoading={isLoading}
                onShowDeposits={() => setActiveView('deposit')}
                title="Recent transactions"
              />
            </>
          )}

          {activeView === 'deposit' && (
            <TransactionTable
              transactions={visibleDeposits}
              isLoading={isLoading}
              title="Deposits"
              userIdSearch={depositUserIdSearch}
              onUserIdSearchChange={setDepositUserIdSearch}
            />
          )}
          {activeView === 'withdrawal' && (
            <>
              <TransactionTable
                transactions={visibleWithdrawals}
                isLoading={isLoading}
                title="Withdrawals"
                userIdSearch={withdrawalUserIdSearch}
                onUserIdSearchChange={setWithdrawalUserIdSearch}
                onReviewWithdrawal={handleReviewWithdrawal}
                reviewingWithdrawalId={reviewingWithdrawalId}
                withdrawalReferenceNumbers={withdrawalReferenceNumbers}
                onWithdrawalReferenceNoChange={(orderId, value) => {
                  setWithdrawalReferenceNumbers((current) => ({ ...current, [orderId]: value }));
                }}
              />
              {!isLoading && withdrawals.length === 0 && (
                <p className="-mt-3 text-xs text-[#908984]">
                  No withdrawal requests found for this date range.
                </p>
              )}
            </>
          )}
          {activeView === 'runner-purchases' && (
            <RunnerPurchaseTable
              purchases={visibleRunnerPurchases}
              isLoading={isLoading}
              userIdSearch={runnerPurchaseUserIdSearch}
              onUserIdSearchChange={setRunnerPurchaseUserIdSearch}
            />
          )}
          {activeView === 'profile' && (
            <UserProfileSection
              searchInput={profileSearchInput}
              onSearchInputChange={setProfileSearchInput}
              onSearch={(event) => {
                event.preventDefault();
                const searchId = profileSearchInput.trim();
                if (!searchId) {
                  setProfileError('Enter a Stepora ID or full account ID.');
                  setUserProfile(null);
                  return;
                }
                setProfileLookupId(searchId);
              }}
              profile={userProfile}
              isLoading={isLoadingProfile}
              error={profileError}
              activeWorkouts={activeWorkouts}
              isLoadingActiveWorkouts={isLoadingActiveWorkouts}
              activeWorkoutsError={activeWorkoutsError}
              onSelectActiveWorkout={(workout) => {
                setProfileSearchInput(workout.steporaId);
                setProfileLookupId(workout.userId);
                setUserProfile(null);
                setProfileRefreshKey((key) => key + 1);
              }}
              onForceStopWorkout={handleForceStopWorkout}
              stoppingWorkoutUserId={stoppingWorkoutUserId}
            />
          )}
        </div>
      </main>
    </div>
  );
};

function UserProfileSection({
  searchInput,
  onSearchInputChange,
  onSearch,
  profile,
  isLoading,
  error,
  activeWorkouts,
  isLoadingActiveWorkouts,
  activeWorkoutsError,
  onSelectActiveWorkout,
  onForceStopWorkout,
  stoppingWorkoutUserId,
}: {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onSearch: (event: FormEvent<HTMLFormElement>) => void;
  profile: AdminUserProfile | null;
  isLoading: boolean;
  error: string;
  activeWorkouts: AdminActiveWorkout[];
  isLoadingActiveWorkouts: boolean;
  activeWorkoutsError: string;
  onSelectActiveWorkout: (workout: AdminActiveWorkout) => void;
  onForceStopWorkout?: (workout: {
    userId: string;
    username: string;
    steporaId: string;
    distanceKm: number;
    tokensEarned: number;
  }) => Promise<void>;
  stoppingWorkoutUserId?: string | null;
}) {
  const [clock, setClock] = useState(Date.now());
  const [confirmTarget, setConfirmTarget] = useState<{
    userId: string;
    username: string;
    steporaId: string;
    distanceKm: number;
    tokensEarned: number;
  } | null>(null);
  useEffect(() => {
    if (!profile?.activeWorkout && activeWorkouts.length === 0) return;
    const intervalId = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, [activeWorkouts.length, profile?.activeWorkout]);

  const activeWorkout = profile?.activeWorkout;
  const elapsedSeconds = activeWorkout
    ? activeWorkout.elapsedSeconds + (
      activeWorkout.isTracking &&
      !activeWorkout.isPaused &&
      !activeWorkout.pendingFinish &&
      activeWorkout.lastUpdated > 0
        ? Math.floor(Math.max(0, clock - activeWorkout.lastUpdated) / 1000)
        : 0
    )
    : 0;
  const pendingCount = profile?.transactions.filter((transaction) => transaction.status.toLowerCase() === 'pending').length || 0;
  const deposits = profile?.transactions.filter((transaction) => transaction.type === 'deposit') || [];
  const withdrawals = profile?.transactions.filter((transaction) => transaction.type === 'withdrawal') || [];

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-white">Find a user</h2>
          <p className="mt-1 text-[11px] text-[#8f9fba]">Search by Stepora ID or full account ID.</p>
        </div>
        <form onSubmit={onSearch} className="flex flex-col gap-2 sm:flex-row">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 focus-within:border-cyan-300">
            <Search className="h-4 w-4 shrink-0 text-[#8f9fba]" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => onSearchInputChange(event.target.value)}
              placeholder="Enter user ID"
              aria-label="Search user by ID"
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-[#64748b]"
            />
          </label>
          <button
            type="submit"
            disabled={isLoading}
            className="flex items-center justify-center gap-2 rounded-lg bg-[#e94f08] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#ff6418] disabled:opacity-60"
          >
            {isLoading && <LoaderCircle className="h-4 w-4 animate-spin" />}
            Search
          </button>
        </form>
        {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}

        <section className="mt-5 border-t border-[#1e3a78] pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Activity className="h-4 w-4 text-cyan-300" />
                Users with active workouts
              </h3>
              <p className="mt-1 text-[10px] text-[#8f9fba]">Includes paused workouts. Updates automatically every 5 seconds.</p>
            </div>
            <span className="rounded-full bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold text-cyan-200">
              {activeWorkouts.length} workouts
            </span>
          </div>
          {activeWorkoutsError && <p role="alert" className="mb-3 text-xs text-rose-300">{activeWorkoutsError}</p>}
          {isLoadingActiveWorkouts ? (
            <p className="py-5 text-center text-xs text-[#8f9fba]"><LoaderCircle className="mx-auto mb-2 h-4 w-4 animate-spin text-cyan-300" />Loading active workouts…</p>
          ) : activeWorkouts.length === 0 ? (
            <p className="rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-5 text-center text-xs text-[#8f9fba]">No users are currently tracking a workout.</p>
          ) : (
            <ul className="grid gap-2 lg:grid-cols-2">
              {activeWorkouts.map((workout) => {
                const liveElapsed = workout.elapsedSeconds + (
                  workout.isTracking &&
                  !workout.isPaused &&
                  !workout.pendingFinish &&
                  workout.lastUpdated > 0
                    ? Math.floor(Math.max(0, clock - workout.lastUpdated) / 1000)
                    : 0
                );
                return (
                  <li key={workout.userId} className="group relative overflow-hidden rounded-lg border border-[#24466f] bg-[#06132e] p-3 transition hover:border-cyan-300 hover:bg-[#10234a]">
                    <div
                      onClick={() => onSelectActiveWorkout(workout)}
                      className="cursor-pointer"
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSelectActiveWorkout(workout); }}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <span>
                          <span className="block text-xs font-semibold text-white">{workout.username}</span>
                          <span className="mt-1 block font-mono text-[10px] text-cyan-200">ID {workout.steporaId}</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[9px] font-bold uppercase text-cyan-200">{workout.status}</span>
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-[10px]">
                        <span className="text-[#8f9fba]">KM <strong className="block mt-1 text-xs text-white">{workout.distanceKm.toFixed(2)}</strong></span>
                        <span className="text-[#8f9fba]">Time <strong className="block mt-1 text-xs text-white">{formatWorkoutDuration(liveElapsed)}</strong></span>
                        <span className="text-[#8f9fba]">Earned <strong className="block mt-1 text-xs font-bold text-emerald-400">{currency.format(workout.tokensEarned)}</strong></span>
                      </div>
                    </div>
                    {onForceStopWorkout && (
                      <div className="mt-2.5 flex items-center justify-between border-t border-[#1e3a78]/60 pt-2">
                        <span className="text-[10px] text-[#8f9fba]">Earned before stop: <strong className="text-emerald-300">{currency.format(workout.tokensEarned)}</strong></span>
                        <button
                          type="button"
                          disabled={stoppingWorkoutUserId === workout.userId}
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmTarget(workout);
                          }}
                          className="flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300 transition hover:bg-rose-500/30 hover:text-white disabled:opacity-50"
                          title="Force stop workout and reward current earnings"
                        >
                          {stoppingWorkoutUserId === workout.userId ? (
                            <LoaderCircle className="h-3 w-3 animate-spin" />
                          ) : (
                            <OctagonAlert className="h-3 w-3" />
                          )}
                          <span>Force stop &amp; reward</span>
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </section>

      {isLoading && !profile && (
        <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] px-4 py-12 text-center text-sm text-[#8f9fba]">
          <LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin text-cyan-300" />
          Loading user profile…
        </div>
      )}

      {profile && (
        <>
          <section className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#142b5b] text-cyan-200"><UserRound className="h-6 w-6" /></span>
                <div>
                  <h2 className="text-lg font-bold text-white">{profile.username}</h2>
                  <p className="mt-1 font-mono text-xs text-cyan-200">ID {profile.steporaId}</p>
                  <p className="mt-1 text-[10px] text-[#8f9fba]">Account ID: {profile.userId}</p>
                </div>
              </div>
              <span className={`rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase ${profile.status.toLowerCase() === 'active' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-rose-500/30 bg-rose-500/10 text-rose-300'}`}>
                {profile.status}
              </span>
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Referral details</h2>
              <p className="mt-1 text-[11px] text-[#8f9fba]">Invitation relationship and rewards credited to this user</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-4">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#8f9fba]">Referral code</p>
                <p className="mt-2 font-mono text-sm font-bold text-cyan-200">{profile.referralCode || '—'}</p>
              </div>
              <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-4">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#8f9fba]">Invited by</p>
                {profile.invitedBy ? (
                  <>
                    <p className="mt-2 text-sm font-bold text-white">{profile.invitedBy.username}</p>
                    <p className="mt-1 font-mono text-[10px] text-cyan-200">ID {profile.invitedBy.steporaId}</p>
                  </>
                ) : <p className="mt-2 text-sm text-[#8f9fba]">No referrer recorded</p>}
              </div>
              <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-4">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#8f9fba]">Total referral rewards</p>
                <p className="mt-2 text-sm font-bold text-emerald-300">
                  {currency.format(profile.referralRewards.reduce((total, reward) => total + reward.amount, 0))}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-[#1e3a78] bg-[#081b3d]">
              <div className="border-b border-[#1e3a78] px-4 py-3">
                <h3 className="text-xs font-semibold text-white">Users invited ({profile.directReferrals.length})</h3>
              </div>
              {profile.directReferrals.length === 0 ? (
                <p className="px-4 py-5 text-xs text-[#8f9fba]">No direct referrals found.</p>
              ) : (
                <ul className="divide-y divide-[#1e3a78]">
                  {profile.directReferrals.map((referral) => (
                    <li key={referral.userId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                      <div>
                        <p className="text-xs font-semibold text-white">{referral.username}</p>
                        <p className="mt-1 font-mono text-[10px] text-cyan-200">ID {referral.steporaId}</p>
                      </div>
                      <span className="text-[10px] text-[#8f9fba]">
                        Joined {referral.createdAt ? new Date(referral.createdAt).toLocaleDateString() : '—'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-[#1e3a78] bg-[#081b3d]">
              <div className="border-b border-[#1e3a78] px-4 py-3">
                <h3 className="text-xs font-semibold text-white">Referral rewards received ({profile.referralRewards.length})</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left">
                  <thead className="bg-[#06132e] text-[10px] uppercase tracking-wider text-[#8f9fba]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Referred member</th>
                      <th className="px-4 py-3 font-semibold">Generation</th>
                      <th className="px-4 py-3 font-semibold">Runner</th>
                      <th className="px-4 py-3 text-right font-semibold">Reward</th>
                      <th className="px-4 py-3 font-semibold">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e3a78] text-xs">
                    {profile.referralRewards.length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-6 text-center text-[#8f9fba]">No referral rewards received.</td></tr>
                    ) : profile.referralRewards.map((reward) => (
                      <tr key={reward.id} className="hover:bg-[#10234a]">
                        <td className="px-4 py-3">
                          <span className="font-semibold text-white">{reward.referredUsername}</span>
                          {reward.referredSteporaId && <span className="mt-1 block font-mono text-[10px] text-[#8f9fba]">ID {reward.referredSteporaId}</span>}
                        </td>
                        <td className="px-4 py-3 text-[#c5bfbb]">{reward.generation || '—'}</td>
                        <td className="px-4 py-3 text-[#c5bfbb]">{runnerNames[reward.runnerId] || reward.runnerId || '—'}</td>
                        <td className="px-4 py-3 text-right font-semibold text-emerald-300">{currency.format(reward.amount)}</td>
                        <td className="px-4 py-3 text-[#a39b96]">{reward.createdAt ? new Date(reward.createdAt).toLocaleString() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[#1e3a78] bg-[#081b3d]">
            <div className="border-b border-[#1e3a78] px-4 py-4 sm:px-5">
              <h2 className="text-sm font-semibold text-white">Runner Inventory</h2>
              <p className="mt-1 text-[11px] text-[#817c79]">{profile.ownedRunners.length} runners owned</p>
            </div>
            {profile.ownedRunners.length === 0 ? (
              <p className="px-5 py-6 text-xs text-[#8f9fba]">No runners in this user’s inventory.</p>
            ) : (
              <ul className="divide-y divide-[#1e3a78]">
                {profile.ownedRunners.map((runner) => (
                  <li key={runner.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
                    <span className="text-xs font-semibold text-white">{runnerNames[runner.runnerId] || `Runner (${runner.runnerId})`}</span>
                    <span className="font-mono text-[10px] text-[#8f9fba]">
                      {runner.serial ? `Serial #${runner.serial}` : 'Serial unavailable'}
                      {runner.purchasedAt > 0 ? ` · Purchased ${new Date(runner.purchasedAt).toLocaleDateString()}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Transactions</h2>
              <p className="mt-1 text-[11px] text-[#8f9fba]">Deposits, withdrawals, and pending requests</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <ProfileCountCard title="Deposits" count={deposits.length} accent="emerald" />
              <ProfileCountCard title="Withdrawals" count={withdrawals.length} accent="orange" />
              <ProfileCountCard title="Pending" count={pendingCount} accent="amber" />
            </div>
            <div className="overflow-hidden rounded-xl border border-[#1e3a78] bg-[#081b3d]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-left">
                  <thead className="bg-[#06132e] text-[10px] uppercase tracking-wider text-[#8f9fba]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Type / ID</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 text-right font-semibold">Amount</th>
                      <th className="px-4 py-3 font-semibold">Time / Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e3a78] text-xs">
                    {profile.transactions.length === 0 ? (
                      <tr><td colSpan={4} className="px-4 py-8 text-center text-[#8f9fba]">No deposit or withdrawal records found.</td></tr>
                    ) : profile.transactions.map((transaction) => (
                      <tr key={`${transaction.type}:${transaction.id}`} className="hover:bg-[#10234a]">
                        <td className="px-4 py-3">
                          <span className="font-semibold capitalize text-white">{transaction.type}</span>
                          <span className="mt-1 block font-mono text-[10px] text-[#8f9fba]">{transaction.id}</span>
                        </td>
                        <td className="px-4 py-3"><StatusPill status={transaction.status} /></td>
                        <td className="px-4 py-3 text-right font-semibold text-white">{currency.format(transaction.amount)}</td>
                        <td className="px-4 py-3 text-[#a39b96]">{transaction.createdAt ? new Date(transaction.createdAt).toLocaleString() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Track Status</h2>
              <p className="mt-1 text-[11px] text-[#8f9fba]">Ongoing workout progress and past claimed tracks</p>
            </div>
            {activeWorkout ? (
              <div className="rounded-xl border border-cyan-500/30 bg-[#081b3d] p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-cyan-300" />
                    <h3 className="text-sm font-bold text-white">Ongoing workout</h3>
                    <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-[10px] font-bold uppercase text-cyan-200">{activeWorkout.status}</span>
                  </div>
                  {onForceStopWorkout && (
                    <button
                      type="button"
                      disabled={stoppingWorkoutUserId === profile.userId}
                      onClick={() => setConfirmTarget({
                        userId: profile.userId,
                        username: profile.username,
                        steporaId: profile.steporaId,
                        distanceKm: activeWorkout.distanceKm,
                        tokensEarned: activeWorkout.tokensEarned,
                      })}
                      className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-300 transition hover:bg-rose-500/30 hover:text-white disabled:opacity-50"
                      title="Force stop workout and credit current earnings"
                    >
                      {stoppingWorkoutUserId === profile.userId ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <OctagonAlert className="h-3.5 w-3.5" />
                      )}
                      <span>Force Stop &amp; Reward</span>
                    </button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <ProfileMetric label="KM" value={`${activeWorkout.distanceKm.toFixed(2)} km`} />
                  <ProfileMetric label="Time" value={formatWorkoutDuration(elapsedSeconds)} />
                  <ProfileMetric label="Earned" value={currency.format(activeWorkout.tokensEarned)} />
                </div>
                {activeWorkout.runners && activeWorkout.runners.length > 0 && (
                  <div className="mt-3 flex items-center gap-2 text-xs text-[#8f9fba]">
                    <span>Runner:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {activeWorkout.runners.map((name, idx) => (
                        <span key={idx} className="rounded-md border border-cyan-500/30 bg-cyan-950/50 px-2 py-0.5 text-[11px] font-medium text-cyan-200">
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <p className="mt-3 text-[10px] text-[#8f9fba]">Live updates every 5 seconds.</p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] px-4 py-5 text-xs text-[#8f9fba]">No active workout.</div>
            )}

            <div className="overflow-hidden rounded-xl border border-[#1e3a78] bg-[#081b3d]">
              <div className="border-b border-[#1e3a78] px-4 py-4 sm:px-5">
                <h3 className="text-sm font-semibold text-white">Past Track</h3>
                <p className="mt-1 text-[11px] text-[#817c79]">{profile.pastTracks.length} completed tracks</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left">
                  <thead className="bg-[#06132e] text-[10px] uppercase tracking-wider text-[#8f9fba]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Time / Date</th>
                      <th className="px-4 py-3 font-semibold">Runner</th>
                      <th className="px-4 py-3 text-right font-semibold">KM</th>
                      <th className="px-4 py-3 text-right font-semibold">Earned</th>
                      <th className="px-4 py-3 font-semibold">Claimed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e3a78] text-xs">
                    {profile.pastTracks.length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-[#8f9fba]">No past tracks found.</td></tr>
                    ) : profile.pastTracks.map((track) => {
                      const displayRunners = (track.runners && track.runners.length > 0)
                        ? track.runners
                        : (track.runnerIds && track.runnerIds.length > 0)
                          ? track.runnerIds.map((id) => runnerNames[id] || `Runner (${id})`)
                          : [];
                      return (
                        <tr key={track.id} className="hover:bg-[#10234a]">
                          <td className="px-4 py-3 text-[#a39b96]">{track.completedAt ? new Date(track.completedAt).toLocaleString() : track.startedAt ? new Date(track.startedAt).toLocaleString() : '—'}</td>
                          <td className="px-4 py-3 font-medium text-white">
                            {displayRunners.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {displayRunners.map((runnerName, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center rounded-md border border-cyan-500/30 bg-cyan-950/50 px-2 py-0.5 text-[11px] font-medium text-cyan-200"
                                  >
                                    {runnerName}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[#8f9fba]">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-white">{track.distanceKm.toFixed(2)} km</td>
                          <td className="px-4 py-3 text-right font-semibold text-white">{currency.format(track.earned)}</td>
                          <td className="px-4 py-3">
                            <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${track.claimed ? 'bg-emerald-500/10 text-emerald-300' : 'bg-slate-700/60 text-slate-300'}`}>
                              {track.claimed ? 'Claimed' : 'Not claimed'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}

      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#08132b] p-6 text-white shadow-2xl animate-scale-up">
            <div className="mb-4 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-rose-500/20 text-rose-400">
                <OctagonAlert className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-white">Force Stop Workout</h3>
                <p className="text-xs text-[#8f9fba]">User: <strong className="text-cyan-200">{confirmTarget.username}</strong> ({confirmTarget.steporaId})</p>
              </div>
            </div>

            <div className="mb-5 space-y-2 rounded-xl border border-[#24466f] bg-[#061027] p-4 text-xs">
              <div className="flex justify-between text-[#8f9fba]">
                <span>Distance Recorded:</span>
                <strong className="text-white">{confirmTarget.distanceKm.toFixed(2)} km</strong>
              </div>
              <div className="flex justify-between text-[#8f9fba]">
                <span>Accrued Earnings:</span>
                <strong className="text-sm font-bold text-emerald-400">{currency.format(confirmTarget.tokensEarned)}</strong>
              </div>
              <div className="mt-2 border-t border-[#1e3a78] pt-2 text-[11px] leading-5 text-[#8f9fba]">
                Stopping this workout will immediately finish tracking. The user will be rewarded <strong className="text-emerald-300">{currency.format(confirmTarget.tokensEarned)}</strong> credited directly to their balance based on their progress before stop.
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={stoppingWorkoutUserId === confirmTarget.userId}
                onClick={() => setConfirmTarget(null)}
                className="rounded-lg border border-[#24466f] bg-[#0c224a] px-4 py-2 text-xs font-semibold text-[#c5bfbb] hover:bg-[#142b5b] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={stoppingWorkoutUserId === confirmTarget.userId}
                onClick={async () => {
                  if (onForceStopWorkout) {
                    await onForceStopWorkout(confirmTarget);
                    setConfirmTarget(null);
                  }
                }}
                className="flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
              >
                {stoppingWorkoutUserId === confirmTarget.userId && (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Confirm Force Stop &amp; Reward</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileCountCard({ title, count, accent }: { title: string; count: number; accent: 'emerald' | 'orange' | 'amber' }) {
  const color = accent === 'emerald' ? 'text-emerald-300' : accent === 'orange' ? 'text-orange-300' : 'text-amber-200';
  return (
    <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-4">
      <p className="text-xs text-[#8f9fba]">{title}</p>
      <p className={`mt-2 text-2xl font-semibold ${color}`}>{count}</p>
    </div>
  );
}

function ProfileMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[#24466f] bg-[#06132e] p-3">
      <p className="text-[10px] uppercase tracking-wide text-[#8f9fba]">{label}</p>
      <p className="mt-1 text-lg font-semibold text-white">{value}</p>
    </div>
  );
}

function formatWorkoutDuration(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainingSeconds = safeSeconds % 60;
  return [hours, minutes, remainingSeconds].map((part) => String(part).padStart(2, '0')).join(':');
}

function VrsSection({
  activeVrs,
  rewardHistory,
  isLoading,
  error,
  onRefresh,
}: {
  activeVrs: AdminVrsStake[];
  rewardHistory: AdminVrsReward[];
  isLoading: boolean;
  error: string;
  onRefresh: () => void;
}) {
  const [steporaIdSearch, setSteporaIdSearch] = useState('');
  const normalizedSearch = steporaIdSearch.trim().toLowerCase();
  const totalRewards = rewardHistory.reduce((total, reward) => total + reward.amount, 0);
  const matchingActiveVrs = activeVrs.filter((stake) =>
    stake.steporaId.toLowerCase().includes(normalizedSearch),
  );
  const matchingRewardHistory = rewardHistory.filter((reward) =>
    reward.steporaId.toLowerCase().includes(normalizedSearch),
  );
  const visibleActiveVrs = normalizedSearch ? matchingActiveVrs : matchingActiveVrs.slice(0, 5);
  const visibleRewardHistory = normalizedSearch ? matchingRewardHistory : matchingRewardHistory.slice(0, 5);

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-xl border border-[#1e3a78] bg-[#081b3d]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e3a78] px-4 py-4 sm:px-5">
          <div>
            <h2 className="text-sm font-bold text-white">VRS overview</h2>
            <p className="mt-1 text-[11px] text-[#8f9fba]">
              {activeVrs.length} active stake{activeVrs.length === 1 ? '' : 's'} · {rewardHistory.length} rewards · {currency.format(totalRewards)} issued
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2 focus-within:border-cyan-300">
              <Search className="h-3.5 w-3.5 shrink-0 text-[#8f9fba]" />
              <input
                type="search"
                value={steporaIdSearch}
                onChange={(event) => setSteporaIdSearch(event.target.value)}
                placeholder="Search Stepora ID"
                aria-label="Search VRS by Stepora ID"
                className="w-40 bg-transparent text-xs text-white outline-none placeholder:text-[#64748b]"
              />
            </label>
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="flex items-center gap-2 rounded-lg border border-[#24466f] bg-[#10234a] px-3 py-2 text-xs font-semibold text-white hover:border-cyan-300 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
        {error && <p role="alert" className="border-b border-rose-500/30 bg-rose-500/10 px-5 py-3 text-xs text-rose-200">{error}</p>}
      </section>

      <section className="overflow-hidden rounded-xl border border-[#1e3a78] bg-[#081b3d]">
        <div className="border-b border-[#1e3a78] px-4 py-4 sm:px-5">
          <h2 className="text-sm font-bold text-white">Active VRS</h2>
          <p className="mt-1 text-[11px] text-[#8f9fba]">
            Users currently earning daily rewards from staked Runners. {normalizedSearch ? `${matchingActiveVrs.length} matching stakes` : `Showing ${visibleActiveVrs.length} of ${matchingActiveVrs.length} stakes`}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left">
            <thead className="bg-[#06132e] text-[10px] uppercase tracking-wider text-[#8f9fba]">
              <tr>
                <th className="px-5 py-3 font-semibold">User</th>
                <th className="px-5 py-3 font-semibold">Staked Runners</th>
                <th className="px-5 py-3 text-right font-semibold">Daily reward</th>
                <th className="px-5 py-3 font-semibold">Started</th>
                <th className="px-5 py-3 font-semibold">Next reward</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e3a78] text-xs">
              {isLoading ? (
                <tr><td colSpan={5} className="px-5 py-12 text-center text-[#8f9fba]"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin text-cyan-300" />Loading active VRS…</td></tr>
              ) : matchingActiveVrs.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-12 text-center text-[#8f9fba]">{normalizedSearch ? 'No active VRS stakes found for this Stepora ID.' : 'No active VRS stakes found.'}</td></tr>
              ) : visibleActiveVrs.map((stake) => (
                <tr key={stake.userId} className="hover:bg-[#10234a]">
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-white">{stake.username}</div>
                    <div className="mt-1 text-[10px] text-[#8f9fba]">Stepora ID: {stake.steporaId}</div>
                  </td>
                  <td className="px-5 py-3.5 text-[#c5bfbb]">{stake.runners.join(', ') || '—'}</td>
                  <td className="px-5 py-3.5 text-right font-semibold text-emerald-300">{currency.format(stake.dailyReward)}</td>
                  <td className="px-5 py-3.5 text-[#aab9d0]">{stake.startedAt ? new Date(stake.startedAt).toLocaleString() : '—'}</td>
                  <td className="px-5 py-3.5 text-[#aab9d0]">{stake.nextRewardAt ? new Date(stake.nextRewardAt).toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#1e3a78] bg-[#081b3d]">
        <div className="border-b border-[#1e3a78] px-4 py-4 sm:px-5">
          <h2 className="text-sm font-bold text-white">Reward history</h2>
          <p className="mt-1 text-[11px] text-[#8f9fba]">
            VRS rewards already credited to users, newest first. {normalizedSearch ? `${matchingRewardHistory.length} matching rewards` : `Showing ${visibleRewardHistory.length} of ${matchingRewardHistory.length} rewards`}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left">
            <thead className="bg-[#06132e] text-[10px] uppercase tracking-wider text-[#8f9fba]">
              <tr>
                <th className="px-5 py-3 font-semibold">User</th>
                <th className="px-5 py-3 font-semibold">Runners</th>
                <th className="px-5 py-3 text-right font-semibold">Reward</th>
                <th className="px-5 py-3 text-right font-semibold">Days earned</th>
                <th className="px-5 py-3 font-semibold">Given at</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e3a78] text-xs">
              {isLoading ? (
                <tr><td colSpan={5} className="px-5 py-12 text-center text-[#8f9fba]"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin text-cyan-300" />Loading reward history…</td></tr>
              ) : matchingRewardHistory.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-12 text-center text-[#8f9fba]">{normalizedSearch ? 'No VRS rewards found for this Stepora ID.' : 'No VRS rewards have been recorded yet.'}</td></tr>
              ) : visibleRewardHistory.map((reward) => (
                <tr key={reward.id} className="hover:bg-[#10234a]">
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-white">{reward.username}</div>
                    <div className="mt-1 text-[10px] text-[#8f9fba]">Stepora ID: {reward.steporaId}</div>
                  </td>
                  <td className="px-5 py-3.5 text-[#c5bfbb]">{reward.runners.join(', ') || '—'}</td>
                  <td className="px-5 py-3.5 text-right font-semibold text-emerald-300">{currency.format(reward.amount)}</td>
                  <td className="px-5 py-3.5 text-right text-[#c5bfbb]">{reward.periods}</td>
                  <td className="px-5 py-3.5 text-[#aab9d0]">{reward.createdAt ? new Date(reward.createdAt).toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function RunnerCooldownSection({
  cooldowns,
  isLoading,
  error,
  serialSearch,
  onSerialSearchChange,
  removingId,
  onRemove,
  onRefresh,
}: {
  cooldowns: AdminRunnerCooldown[];
  isLoading: boolean;
  error: string;
  serialSearch: string;
  onSerialSearchChange: (value: string) => void;
  removingId: string;
  onRemove: (cooldown: AdminRunnerCooldown) => void;
  onRefresh: () => void;
}) {
  const visibleCooldowns = cooldowns.filter((cooldown) =>
    cooldown.serial.includes(serialSearch),
  );

  return (
    <section className="overflow-hidden rounded-xl border border-[#1e3a78] bg-[#081b3d]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e3a78] px-4 py-4 sm:px-5">
        <div>
          <h2 className="text-sm font-bold text-white">Runner cooldowns</h2>
          <p className="mt-1 text-[11px] text-[#8f9fba]">
            {visibleCooldowns.length} Runner{visibleCooldowns.length === 1 ? '' : 's'} on cooldown. Search by the Runner’s four-digit serial number.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2 focus-within:border-cyan-300">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#8f9fba]" />
            <input
              type="search"
              inputMode="numeric"
              maxLength={4}
              value={serialSearch}
              onChange={(event) => onSerialSearchChange(event.target.value)}
              placeholder="4-digit Runner #"
              aria-label="Search cooldowns by Runner four-digit serial number"
              className="w-36 bg-transparent text-xs text-white outline-none placeholder:text-[#64748b]"
            />
          </label>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="flex items-center gap-2 rounded-lg border border-[#24466f] bg-[#10234a] px-3 py-2 text-xs font-semibold text-white hover:border-cyan-300 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>
      {error && <p role="alert" className="border-b border-rose-500/30 bg-rose-500/10 px-5 py-3 text-xs text-rose-200">{error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left">
          <thead className="bg-[#06132e] text-[10px] uppercase tracking-wider text-[#8f9fba]">
            <tr>
              <th className="px-5 py-3 font-semibold">User</th>
              <th className="px-5 py-3 font-semibold">Runner</th>
              <th className="px-5 py-3 font-semibold">Serial number</th>
              <th className="px-5 py-3 font-semibold">Cooldown ends</th>
              <th className="px-5 py-3 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e3a78] text-xs">
            {isLoading ? (
              <tr><td colSpan={5} className="px-5 py-12 text-center text-[#8f9fba]"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin text-cyan-300" />Loading Runner cooldowns…</td></tr>
            ) : visibleCooldowns.length === 0 ? (
              <tr><td colSpan={5} className="px-5 py-12 text-center text-[#8f9fba]">{serialSearch ? 'No cooldowns found for that Runner serial number.' : 'No Runners are currently on cooldown.'}</td></tr>
            ) : visibleCooldowns.map((cooldown) => (
              <tr key={cooldown.id} className="hover:bg-[#10234a]">
                <td className="px-5 py-3.5">
                  <div className="font-semibold text-white">{cooldown.username}</div>
                  <div className="mt-1 text-[10px] text-[#8f9fba]">Stepora ID: {cooldown.steporaId}</div>
                </td>
                <td className="px-5 py-3.5 text-[#c5bfbb]">{cooldown.runnerName}</td>
                <td className="px-5 py-3.5 font-mono text-cyan-200">{cooldown.serial ? `#${cooldown.serial}` : 'Unavailable'}</td>
                <td className="px-5 py-3.5 text-[#aab9d0]">{new Date(cooldown.expiresAt).toLocaleString()}</td>
                <td className="px-5 py-3.5 text-right">
                  <button
                    type="button"
                    disabled={removingId === cooldown.id}
                    onClick={() => onRemove(cooldown)}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[10px] font-bold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    {removingId === cooldown.id ? 'Removing…' : 'Remove cooldown'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RunnerPurchaseTable({
  purchases,
  isLoading,
  userIdSearch,
  onUserIdSearchChange,
}: {
  purchases: AdminRunnerPurchase[];
  isLoading: boolean;
  userIdSearch: string;
  onUserIdSearchChange: (value: string) => void;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-[#1e3a78] bg-[#081b3d]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e3a78] px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-white">Runner purchases</h2>
        <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto">
          <p className="text-[11px] text-[#817c79]">{purchases.length} records</p>
          <UserIdSearch value={userIdSearch} onChange={onUserIdSearchChange} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] border-collapse text-left">
          <thead className="bg-[#06132e] text-[10px] uppercase tracking-wider text-[#8f9fba]">
            <tr>
              <th className="px-5 py-3 font-semibold">ID</th>
              <th className="px-5 py-3 font-semibold">What Runner buy</th>
              <th className="px-5 py-3 font-semibold">Time / Date</th>
              <th className="px-5 py-3 text-right font-semibold">How much</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e3a78] text-xs">
            {isLoading ? (
              <tr><td colSpan={4} className="px-5 py-12 text-center text-[#948c87]"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin text-[#f15408]" />Loading runner purchases…</td></tr>
            ) : purchases.length === 0 ? (
              <tr><td colSpan={4} className="px-5 py-12 text-center text-[#948c87]">No runner purchases found for this date range.</td></tr>
            ) : purchases.map((purchase) => (
              <tr key={purchase.id} className="hover:bg-[#10234a]">
                <td className="px-5 py-3.5">
                  <div className="font-mono text-[11px] text-cyan-200">{purchase.steporaId}</div>
                  <div className="mt-1 font-semibold text-[#e3dedb]">{purchase.username}</div>
                  {purchase.phoneNumber && <div className="mt-1 text-[10px] text-[#817c79]">{purchase.phoneNumber}</div>}
                </td>
                <td className="px-5 py-3.5">
                  <div className="font-semibold text-white">{purchase.runnerName}</div>
                  {purchase.serial && <div className="mt-1 font-mono text-[10px] text-[#8f9fba]">Serial #{purchase.serial}</div>}
                </td>
                <td className="px-5 py-3.5 text-[#a39b96]">
                  {purchase.createdAt ? new Date(purchase.createdAt).toLocaleString() : '—'}
                </td>
                <td className="px-5 py-3.5 text-right font-semibold text-white">{currency.format(purchase.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SummaryCard({
  title,
  value,
  detail,
  icon: Icon,
  accent,
}: {
  title: string;
  value: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: 'emerald' | 'orange' | 'amber';
}) {
  const iconColor = accent === 'emerald' ? 'text-emerald-400 bg-emerald-500/10' : accent === 'orange' ? 'text-orange-400 bg-orange-500/10' : 'text-amber-300 bg-amber-400/10';
  return (
    <div className="rounded-xl border border-[#1e3a78] bg-[#081b3d] p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-[#f1eeec]">{title}</p>
        <span className={`grid h-8 w-8 place-items-center rounded-lg ${iconColor}`}><Icon className="h-4 w-4" /></span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-white">{value}</p>
      <p className="mt-2 text-[10px] text-[#8f8985]">{detail}</p>
    </div>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  minLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  minLength?: number;
}) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <>
      <label className="block text-xs font-semibold text-[#d6cfcb]" htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          id={id}
          type={isVisible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          minLength={minLength}
          maxLength={128}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 pr-10 text-sm text-white outline-none focus:border-cyan-300"
        />
        <button
          type="button"
          onClick={() => setIsVisible((visible) => !visible)}
          aria-label={isVisible ? 'Hide password' : 'Show password'}
          aria-pressed={isVisible}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-[#8f9fba] hover:text-white"
        >
          {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </>
  );
}

function CodeField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <>
      <label className="block text-xs font-semibold text-[#d6cfcb]" htmlFor={id}>Fresh authenticator code</label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
        placeholder="000000"
        className="w-full rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2.5 text-center font-mono text-base tracking-[0.4em] text-white outline-none focus:border-cyan-300"
      />
    </>
  );
}

function TransactionTable({
  transactions,
  isLoading,
  title,
  onShowDeposits,
  onReviewWithdrawal,
  reviewingWithdrawalId,
  withdrawalReferenceNumbers,
  onWithdrawalReferenceNoChange,
  userIdSearch,
  onUserIdSearchChange,
}: {
  transactions: AdminTransaction[];
  isLoading: boolean;
  title: string;
  onShowDeposits?: () => void;
  onReviewWithdrawal?: (orderId: string, decision: 'accept' | 'reject', referenceNo?: string) => void;
  reviewingWithdrawalId?: string;
  withdrawalReferenceNumbers?: Record<string, string>;
  onWithdrawalReferenceNoChange?: (orderId: string, value: string) => void;
  userIdSearch?: string;
  onUserIdSearchChange?: (value: string) => void;
}) {
  const withdrawalTable = Boolean(onReviewWithdrawal);
  const columnCount = withdrawalTable ? 9 : 7;
  return (
    <section className="overflow-hidden rounded-xl border border-[#1e3a78] bg-[#081b3d]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e3a78] px-4 py-4 sm:px-5">
        <div>
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          <p className="mt-1 text-[11px] text-[#817c79]">{transactions.length} records</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {onShowDeposits && (
            <button onClick={onShowDeposits} className="text-xs font-semibold text-orange-400 hover:text-orange-300">View deposits</button>
          )}
          {userIdSearch !== undefined && onUserIdSearchChange && (
            <UserIdSearch value={userIdSearch} onChange={onUserIdSearchChange} />
          )}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse text-left">
          <thead className="bg-[#06132e] text-[10px] uppercase tracking-wider text-[#8f9fba]">
            <tr>
              <th className="px-5 py-3 font-semibold">Transaction</th>
              <th className="px-5 py-3 font-semibold">ID</th>
              <th className="px-5 py-3 font-semibold">User</th>
              <th className="px-5 py-3 font-semibold">Method</th>
              <th className="px-5 py-3 font-semibold">Status</th>
              <th className="px-5 py-3 text-right font-semibold">{onReviewWithdrawal ? 'Payout' : 'Amount'}</th>
              <th className="px-5 py-3 font-semibold">Created</th>
              {onReviewWithdrawal && <th className="px-5 py-3 font-semibold">Ref. No</th>}
              {onReviewWithdrawal && <th className="px-5 py-3 font-semibold">Review</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e3a78] text-xs">
            {isLoading ? (
              <tr><td colSpan={columnCount} className="px-5 py-12 text-center text-[#948c87]"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin text-[#f15408]" />Loading transaction records…</td></tr>
            ) : transactions.length === 0 ? (
              <tr><td colSpan={columnCount} className="px-5 py-12 text-center text-[#948c87]">No transactions found for this date range.</td></tr>
            ) : transactions.map((transaction) => (
              <tr key={`${transaction.type}:${transaction.id}`} className="hover:bg-[#10234a]">
                <td className="px-5 py-3.5">
                  <div className="font-mono text-[11px] text-white">{transaction.id}</div>
                  <div className="mt-1 text-[10px] capitalize text-[#817c79]">{transaction.type}</div>
                </td>
                <td className="px-5 py-3.5 font-mono text-[11px] text-cyan-200">{transaction.steporaId}</td>
                <td className="px-5 py-3.5">
                  <div className="font-semibold text-[#e3dedb]">{transaction.username}</div>
                  <div className="mt-1 text-[10px] text-[#817c79]">{transaction.phoneNumber || '—'}</div>
                </td>
                <td className="px-5 py-3.5 text-[#c0b8b3]">
                  <div className="capitalize">{transaction.method}</div>
                  {transaction.type === 'withdrawal' && transaction.accountHolder && (
                    <div className="mt-1 text-[10px] leading-4 text-[#8f9fba]">
                      {transaction.accountHolder}<br />{transaction.accountNumber}
                    </div>
                  )}
                </td>
                <td className="px-5 py-3.5"><StatusPill status={transaction.status} /></td>
                <td className="px-5 py-3.5 text-right font-semibold text-white">
                  {currency.format(transaction.amount)}
                  {transaction.type === 'withdrawal' && (
                    <div className="mt-1 text-[10px] font-normal leading-4 text-[#8f9fba]">
                      Payout · Fee {currency.format(transaction.fee || 0)}<br />
                      Balance debit {currency.format(transaction.totalDeducted ?? transaction.amount + (transaction.fee || 0))}
                    </div>
                  )}
                </td>
                <td className="px-5 py-3.5 text-[#a39b96]">
                  {transaction.createdAt ? new Date(transaction.createdAt).toLocaleString() : '—'}
                </td>
                {onReviewWithdrawal && (
                  <td className="px-5 py-3.5">
                    {transaction.type === 'withdrawal' && transaction.status === 'pending' ? (
                      <input
                        type="text"
                        maxLength={100}
                        value={withdrawalReferenceNumbers?.[transaction.id] ?? ''}
                        onChange={(event) => onWithdrawalReferenceNoChange?.(transaction.id, event.target.value)}
                        placeholder="Optional"
                        aria-label={`Reference number for ${transaction.id}`}
                        disabled={reviewingWithdrawalId === transaction.id}
                        className="w-32 rounded-lg border border-[#24466f] bg-[#06132e] px-2 py-2 text-[10px] text-white outline-none placeholder:text-[#64748b] focus:border-cyan-300 disabled:opacity-50"
                      />
                    ) : transaction.type === 'withdrawal' && transaction.referenceNo ? (
                      <span className="break-all font-mono text-[10px] text-[#c0b8b3]">{transaction.referenceNo}</span>
                    ) : transaction.type === 'withdrawal' ? (
                      <span className="text-[10px] text-[#64748b]">—</span>
                    ) : null}
                  </td>
                )}
                {onReviewWithdrawal && (
                  <td className="px-5 py-3.5">
                    {transaction.type === 'withdrawal' && transaction.status === 'pending' ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={reviewingWithdrawalId === transaction.id}
                          onClick={() => onReviewWithdrawal(
                            transaction.id,
                            'accept',
                            withdrawalReferenceNumbers?.[transaction.id] ?? '',
                          )}
                          className="rounded-lg bg-emerald-500/15 px-3 py-2 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          {reviewingWithdrawalId === transaction.id ? 'Working…' : 'Accept'}
                        </button>
                        <button
                          type="button"
                          disabled={reviewingWithdrawalId === transaction.id}
                          onClick={() => onReviewWithdrawal(transaction.id, 'reject')}
                          className="rounded-lg bg-rose-500/15 px-3 py-2 text-[10px] font-bold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    ) : transaction.type === 'withdrawal' ? (
                      <span className="text-[10px] text-[#8f9fba]">Reviewed</span>
                    ) : null}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function UserIdSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center gap-2 rounded-lg border border-[#24466f] bg-[#06132e] px-3 py-2 focus-within:border-cyan-300">
      <Search className="h-3.5 w-3.5 shrink-0 text-[#8f9fba]" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search user ID"
        aria-label="Search table by user ID"
        className="w-40 bg-transparent text-xs text-white outline-none placeholder:text-[#64748b]"
      />
    </label>
  );
}

export default Admin;
