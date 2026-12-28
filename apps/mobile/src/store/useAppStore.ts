import { create } from 'zustand';
import {
  DEFAULT_SETTINGS,
  loadAppSnapshot,
  persistProfileAndEvents,
  resetLocalData,
  saveSetting,
  saveToastHistory,
  updateProfileAvatar,
  updateProfileDisplayName,
} from '@/src/db/repository';
import {
  recordToastShown,
  type ToastHistoryMap,
} from '@/src/domain/toastPolicyEngine';
import { generateUuid } from '@/src/db/uuid';
import {
  computeBadgeFreezeReward,
  evaluateAchievements,
  type AchievementStatus,
} from '@/src/domain/achievementsEngine';
import {
  isCloudProgressDifferent,
  summarizeProgressForComparison,
  type ProgressComparisonSummary,
  type RemoteProgressInput,
} from '@/src/domain/cloudSyncEngine';
import {
  DEFAULT_CLOUD_FLAGS,
  type RemoteCloudFlags,
} from '@/src/domain/contentSyncEngine';
import { toLocalDateString } from '@/src/domain/dateUtils';
import {
  reconcileStreakOnOpen,
  recordLessonCompletionForStreak,
} from '@/src/domain/streakEngine';
import { calculateLessonXp, type LessonXpBreakdown } from '@/src/domain/xpEngine';
import type {
  AppSettings,
  AvatarType,
  LessonCompletion,
  StreakEvent,
  TrailBundle,
  TrailCategory,
  UserProfile,
} from '@/src/domain/types';
import {
  pickCompressAndUploadAvatar,
  type AvatarUploadResult,
} from '@/src/services/avatarService';
import {
  applyRemoteCloudProgressOnly,
  deleteRemoteAccount,
  fetchRemoteProgressSnapshot,
  getCurrentAuthAccount,
  signInWithEmailPassword,
  signInWithGoogleOAuth,
  signOutAccount,
  signUpWithEmailPassword,
  syncUserProgressWithCloud,
  type AuthAccount,
  type AuthActionResult,
  type CloudSyncResult,
} from '@/src/services/cloudSyncService';
import { getAllTrails } from '@/src/services/contentService';
import {
  loadLocalTrailCatalog,
  syncRemoteTrailCatalog,
  type ContentSyncResult,
} from '@/src/services/contentSyncService';
import type { FriendsOverview } from '@/src/domain/friendsEngine';
import {
  addFriendFromInviteLink as addFriendFromInviteLinkApi,
  endDuoStreak as endDuoStreakApi,
  fetchFriendsOverview,
  markReceivedInteractionsRead,
  removeOrBlockFriend as removeOrBlockFriendApi,
  requestDuoStreak as requestDuoStreakApi,
  respondDuoStreak as respondDuoStreakApi,
  respondFriendRequest as respondFriendRequestApi,
  sendFriendRequestByCode as sendFriendRequestByCodeApi,
  sendGentleNudge as sendGentleNudgeApi,
  type FriendActionResult,
} from '@/src/services/friendsService';

import {
  configureNotificationHandler,
  syncLocalNotifications,
} from '@/src/services/notifications';
import {
  sendRemoteFriendPush,
  syncDevicePushToken,
  unregisterDevicePushToken,
} from '@/src/services/pushTokenService';

export type MainTabKey = 'index' | 'seasonal' | 'friends' | 'profile';

const AUTO_CLOUD_SYNC_MIN_INTERVAL_MS = 60_000;
const AUTO_FRIENDS_REFRESH_MIN_INTERVAL_MS = 45_000;

let lastAutoCloudSyncMs = 0;
let lastAutoFriendsRefreshMs = 0;
let cloudSyncInFlight = false;

export interface StreakNotice {
  type: 'freeze_used' | 'streak_reset';
  title: string;
  message: string;
}

export interface PendingCloudConflict {
  account: AuthAccount;
  remote: RemoteProgressInput;
  localSummary: ProgressComparisonSummary;
  cloudSummary: ProgressComparisonSummary;
}

export interface LastCompletionSummary {
  trailId: string;
  lessonId: string;
  firstTryCorrectCount: number;
  totalQuestions: number;
  xpBreakdown: LessonXpBreakdown;
  streakIncremented: boolean;
  newStreak: number;
  earnedNewFreeze: boolean;
  freezesGrantedByBadges: number;
  newlyUnlockedBadges: AchievementStatus[];
  isFirstCompletion: boolean;
}

interface AppStoreState {
  initialized: boolean;
  loading: boolean;
  activeMainTab: MainTabKey;
  todayLocal: string;
  profile: UserProfile | null;
  completions: LessonCompletion[];
  streakEvents: StreakEvent[];
  settings: AppSettings;
  toastHistory: ToastHistoryMap;
  trails: TrailBundle[];
  contentSyncing: boolean;
  lastContentSyncResult: ContentSyncResult | null;
  contentUpdateBanner: string | null;
  cloudFlags: RemoteCloudFlags;
  authAccount: AuthAccount | null;
  cloudSyncing: boolean;
  lastCloudSyncedAt: string | null;
  pendingCloudConflict: PendingCloudConflict | null;
  friendsOverview: FriendsOverview | null;
  friendsLoading: boolean;
  pendingInviteCode: string | null;
  streakNotice: StreakNotice | null;
  lastCompletionSummary: LastCompletionSummary | null;

  bootstrap: () => Promise<void>;
  setActiveMainTab: (tab: MainTabKey) => void;
  refreshForForeground: () => Promise<void>;
  checkForNewTrails: (silent?: boolean) => Promise<ContentSyncResult>;
  dismissContentUpdateBanner: () => void;
  syncCloudProgress: (silent?: boolean, force?: boolean) => Promise<CloudSyncResult>;
  syncAfterAuthCallback: () => Promise<void>;
  resolveCloudConflict: (
    choice: 'use_cloud' | 'merge' | 'cancel'
  ) => Promise<CloudSyncResult>;
  refreshFriends: (silent?: boolean, force?: boolean) => Promise<void>;
  setPendingInviteCode: (code: string | null) => void;
  acceptFriendInviteLink: (code: string) => Promise<FriendActionResult>;
  sendFriendRequest: (
    code: string,
    recipientUserId?: string
  ) => Promise<FriendActionResult>;
  respondFriendRequest: (friendshipId: string, accept: boolean) => Promise<FriendActionResult>;
  removeOrBlockFriend: (friendshipId: string, block: boolean) => Promise<FriendActionResult>;
  requestDuoStreak: (friendshipId: string) => Promise<FriendActionResult>;
  respondDuoStreak: (duoId: string, accept: boolean) => Promise<FriendActionResult>;
  endDuoStreak: (duoId: string) => Promise<FriendActionResult>;
  sendNudge: (recipientId: string) => Promise<FriendActionResult>;
  markInteractionsAsRead: () => Promise<void>;
  updateDisplayName: (displayName: string | null) => Promise<void>;
  updateAvatar: (avatarType: AvatarType, avatarValue: string | null) => Promise<void>;
  uploadProfilePhoto: (source: 'library' | 'camera') => Promise<AvatarUploadResult>;
  signInEmail: (
    email: string,
    password: string,
    captchaToken?: string | null
  ) => Promise<AuthActionResult>;
  signUpEmail: (
    email: string,
    password: string,
    displayName?: string | null,
    captchaToken?: string | null
  ) => Promise<AuthActionResult>;
  signInGoogle: (captchaToken?: string | null) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<AuthActionResult>;
  completeLesson: (params: {
    trailId: string;
    trailCategory: TrailCategory;
    lessonId: string;
    firstTryCorrectCount: number;
    totalQuestions: number;
  }) => Promise<LastCompletionSummary>;
  updateSetting: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ) => Promise<void>;
  dismissStreakNotice: () => void;
  recordToastDisplay: (toastKey: string, nowMs?: number) => void;
  resetAllProgress: () => Promise<void>;
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  initialized: false,
  loading: false,
  activeMainTab: 'index',
  todayLocal: toLocalDateString(),
  profile: null,
  completions: [],
  streakEvents: [],
  settings: { ...DEFAULT_SETTINGS },
  toastHistory: {},
  trails: getAllTrails(),
  contentSyncing: false,
  lastContentSyncResult: null,
  contentUpdateBanner: null,
  cloudFlags: { ...DEFAULT_CLOUD_FLAGS },
  authAccount: null,
  cloudSyncing: false,
  lastCloudSyncedAt: null,
  pendingCloudConflict: null,
  friendsOverview: null,
  friendsLoading: false,
  pendingInviteCode: null,
  streakNotice: null,
  lastCompletionSummary: null,

  setActiveMainTab: (tab) => set({ activeMainTab: tab }),

  bootstrap: async () => {
    if (get().initialized || get().loading) return;
    set({ loading: true });

    const [snap, localTrails, restoredAccount] = await Promise.all([
      loadAppSnapshot(),
      loadLocalTrailCatalog(),
      getCurrentAuthAccount(),
    ]);
    const todayLocal = toLocalDateString();
    const nowUtcIso = new Date().toISOString();

    const reconciled = reconcileStreakOnOpen(snap.profile, todayLocal, nowUtcIso);
    let finalProfile = snap.profile;
    let finalEvents = snap.streakEvents;
    let notice: StreakNotice | null = null;

    if (reconciled.status === 'freeze_used' || reconciled.status === 'streak_reset') {
      const createdEvents = await persistProfileAndEvents(
        reconciled.profile,
        reconciled.events,
        nowUtcIso
      );
      finalProfile = reconciled.profile;
      finalEvents = [...createdEvents, ...snap.streakEvents];

      if (reconciled.status === 'freeze_used') {
        notice = {
          type: 'freeze_used',
          title: 'Congelamento de ofensiva usado!',
          message:
            reconciled.freezesConsumed === 1
              ? `Sua sequência de ${reconciled.profile.current_streak} dia(s) foi protegida ontem. Leia hoje para continuar crescendo!`
              : `Foram usados ${reconciled.freezesConsumed} congelamentos para proteger sua sequência de ${reconciled.profile.current_streak} dias.`,
        };
      } else if (reconciled.previousStreak > 0) {
        notice = {
          type: 'streak_reset',
          title: 'Hora de recomeçar!',
          message: `Sua ofensiva anterior de ${reconciled.previousStreak} dia(s) foi reiniciada, mas seu recorde continua salvo. Faça a leitura de hoje para iniciar uma nova sequência!`,
        };
      }
    }

    set({
      initialized: true,
      loading: false,
      todayLocal,
      profile: finalProfile,
      completions: snap.completions,
      streakEvents: finalEvents,
      settings: snap.settings,
      toastHistory: snap.toastHistory,
      trails: localTrails,
      authAccount: restoredAccount,
      lastCloudSyncedAt: finalProfile.synced_at,
      streakNotice: notice,
    });

    configureNotificationHandler();
    syncLocalNotifications(finalProfile, snap.completions, snap.settings).catch(() => {});
    // Verifica o manifesto remoto primeiro (atualiza trilhas e respeita eventual botão de pânico)
    get()
      .checkForNewTrails(true)
      .catch(() => {})
      .finally(() => {
        if (restoredAccount && get().cloudFlags.sync_enabled) {
          syncDevicePushToken(get().settings.social_push_enabled, false).catch(() => {});
          get()
            .syncCloudProgress(true)
            .then(() => get().refreshFriends(true))
            .catch(() => {});
        }
      });
  },

  refreshForForeground: async () => {
    const state = get();
    if (!state.initialized || !state.profile) return;

    const currentDate = toLocalDateString();
    if (currentDate === state.todayLocal) {
      if (state.authAccount && state.cloudFlags.sync_enabled) {
        syncDevicePushToken(state.settings.social_push_enabled, false).catch(() => {});
        get().refreshFriends(true).catch(() => {});
      }
      return;
    }

    const nowUtcIso = new Date().toISOString();
    const reconciled = reconcileStreakOnOpen(state.profile, currentDate, nowUtcIso);
    let finalProfile = state.profile;
    let finalEvents = state.streakEvents;
    let notice = state.streakNotice;

    if (reconciled.status === 'freeze_used' || reconciled.status === 'streak_reset') {
      const createdEvents = await persistProfileAndEvents(
        reconciled.profile,
        reconciled.events,
        nowUtcIso
      );
      finalProfile = reconciled.profile;
      finalEvents = [...createdEvents, ...state.streakEvents];

      if (reconciled.status === 'freeze_used') {
        notice = {
          type: 'freeze_used',
          title: 'Congelamento de ofensiva usado!',
          message:
            reconciled.freezesConsumed === 1
              ? `Sua sequência de ${reconciled.profile.current_streak} dia(s) foi protegida ontem. Leia hoje para continuar crescendo!`
              : `Foram usados ${reconciled.freezesConsumed} congelamentos para proteger sua sequência de ${reconciled.profile.current_streak} dias.`,
        };
      } else if (reconciled.previousStreak > 0) {
        notice = {
          type: 'streak_reset',
          title: 'Hora de recomeçar!',
          message: `Sua ofensiva anterior de ${reconciled.previousStreak} dia(s) foi reiniciada, mas seu recorde continua salvo. Faça a leitura de hoje para iniciar uma nova sequência!`,
        };
      }
    }

    set({
      todayLocal: currentDate,
      profile: finalProfile,
      streakEvents: finalEvents,
      streakNotice: notice,
    });

    syncLocalNotifications(finalProfile, state.completions, state.settings).catch(() => {});
    get().checkForNewTrails(true).catch(() => {});
    if (state.authAccount) {
      get().syncCloudProgress(true).catch(() => {});
    }
  },

  checkForNewTrails: async (silent = false) => {
    set({ contentSyncing: true });
    try {
      const result = await syncRemoteTrailCatalog(get().trails);
      const nextBanner =
        silent && result.status === 'updated' && result.downloadedCount > 0
          ? result.downloadedCount === 1
            ? '1 trilha nova ou atualizada já está disponível offline!'
            : `${result.downloadedCount} trilhas novas ou atualizadas já estão disponíveis offline!`
          : get().contentUpdateBanner;

      set({
        trails: result.trails,
        contentSyncing: false,
        lastContentSyncResult: result,
        cloudFlags: result.cloudFlags ?? get().cloudFlags,
        contentUpdateBanner: nextBanner,
      });

      if (result.status === 'updated') {
        syncLocalNotifications(get().profile, get().completions, get().settings).catch(() => {});
      }
      return result;
    } finally {
      set({ contentSyncing: false });
    }
  },

  dismissContentUpdateBanner: () => set({ contentUpdateBanner: null }),

  syncCloudProgress: async (silent = false, force = false) => {
    const state = get();
    if (!state.profile) {
      return { status: 'not_signed_in' };
    }
    if (state.pendingCloudConflict) {
      return { status: 'conflict_pending' };
    }
    if (!state.cloudFlags.sync_enabled) {
      return {
        status: 'paused',
        errorMessage:
          state.cloudFlags.maintenance_message ||
          'A sincronização em nuvem está temporariamente pausada para manutenção. Seu progresso continua salvo no aparelho.',
      };
    }
    if (cloudSyncInFlight) {
      return { status: 'throttled' };
    }
    const nowMs = Date.now();
    if (silent && !force && nowMs - lastAutoCloudSyncMs < AUTO_CLOUD_SYNC_MIN_INTERVAL_MS) {
      return { status: 'throttled' };
    }

    cloudSyncInFlight = true;
    if (!silent) {
      set({ cloudSyncing: true });
    }
    try {
      const maxDuoStreak = (state.friendsOverview?.friends ?? []).reduce(
        (max, f) =>
          Math.max(max, f.duo?.current_streak ?? 0, f.duo?.longest_streak ?? 0),
        0
      );
      const result = await syncUserProgressWithCloud(
        {
          profile: state.profile,
          completions: state.completions,
          streakEvents: state.streakEvents,
        },
        state.trails,
        toLocalDateString(),
        maxDuoStreak
      );

      lastAutoCloudSyncMs = Date.now();

      if (
        result.status === 'synced' &&
        result.profile &&
        result.completions &&
        result.streakEvents
      ) {
        const account = await getCurrentAuthAccount();
        set({
          profile: result.profile,
          completions: result.completions,
          streakEvents: result.streakEvents,
          authAccount: account ?? state.authAccount,
          lastCloudSyncedAt: result.syncedAtUtc ?? result.profile.synced_at,
        });
        syncLocalNotifications(result.profile, result.completions, get().settings).catch(() => {});
        get().refreshFriends(true).catch(() => {});
      }
      return result;
    } finally {
      cloudSyncInFlight = false;
      if (!silent) {
        set({ cloudSyncing: false });
      }
    }
  },

  refreshFriends: async (silent = false, force = false) => {
    const state = get();
    if (!state.authAccount) {
      set({ friendsOverview: null, friendsLoading: false });
      return;
    }
    if (!state.cloudFlags.sync_enabled) {
      set({ friendsLoading: false });
      return;
    }
    const nowMs = Date.now();
    if (
      silent &&
      !force &&
      nowMs - lastAutoFriendsRefreshMs < AUTO_FRIENDS_REFRESH_MIN_INTERVAL_MS
    ) {
      return;
    }
    if (!silent) {
      set({ friendsLoading: true });
    }
    try {
      const prevMaxDuo = (state.friendsOverview?.friends ?? []).reduce(
        (max, f) => Math.max(max, f.duo?.current_streak ?? 0, f.duo?.longest_streak ?? 0),
        0
      );
      const overview = await fetchFriendsOverview();
      lastAutoFriendsRefreshMs = Date.now();
      if (overview) {
        set({ friendsOverview: overview });
        const nextMaxDuo = overview.friends.reduce(
          (max, f) => Math.max(max, f.duo?.current_streak ?? 0, f.duo?.longest_streak ?? 0),
          0
        );
        // Se acabou de desbloquear "Corda de Duas Dobras" (7d em dupla) durante a sessão, concede +1 freeze se < 2
        const curProfile = get().profile;
        if (prevMaxDuo < 7 && nextMaxDuo >= 7 && curProfile && state.friendsOverview) {
          const bonus = computeBadgeFreezeReward(curProfile.streak_freezes, 1);
          if (bonus > 0) {
            const nowUtcIso = new Date().toISOString();
            const rewardedProfile: UserProfile = {
              ...curProfile,
              streak_freezes: curProfile.streak_freezes + bonus,
              updated_at: nowUtcIso,
            };
            await persistProfileAndEvents(rewardedProfile, [], nowUtcIso);
            set({ profile: rewardedProfile });
            get().syncCloudProgress(true, true).catch(() => {});
          }
        }
      }
    } finally {
      if (!silent) {
        set({ friendsLoading: false });
      }
    }
  },

  setPendingInviteCode: (code) => set({ pendingInviteCode: code }),

  acceptFriendInviteLink: async (code) => {
    const res = await addFriendFromInviteLinkApi(code);
    if (res.ok) {
      set({ pendingInviteCode: null });
      await get().refreshFriends(true, true);
    }
    return res;
  },

  sendFriendRequest: async (code, recipientUserId) => {
    const res = await sendFriendRequestByCodeApi(code);
    if (res.ok) {
      if (res.status === 'pending' && recipientUserId) {
        sendRemoteFriendPush({
          kind: 'friend_request',
          recipientId: recipientUserId,
        }).catch(() => {});
      }
      await get().refreshFriends(true, true);
    }
    return res;
  },

  respondFriendRequest: async (friendshipId, accept) => {
    const res = await respondFriendRequestApi(friendshipId, accept);
    if (res.ok) {
      await get().refreshFriends(true, true);
    }
    return res;
  },

  removeOrBlockFriend: async (friendshipId, block) => {
    const res = await removeOrBlockFriendApi(friendshipId, block);
    if (res.ok) {
      await get().refreshFriends(true, true);
    }
    return res;
  },

  requestDuoStreak: async (friendshipId) => {
    const res = await requestDuoStreakApi(friendshipId);
    if (res.ok) {
      if (res.status === 'pending') {
        sendRemoteFriendPush({ kind: 'duo_invite', friendshipId }).catch(() => {});
      }
      await get().refreshFriends(true, true);
    }
    return res;
  },

  respondDuoStreak: async (duoId, accept) => {
    const res = await respondDuoStreakApi(duoId, accept);
    if (res.ok) {
      await get().refreshFriends(true, true);
    }
    return res;
  },

  endDuoStreak: async (duoId) => {
    const res = await endDuoStreakApi(duoId);
    if (res.ok) {
      await get().refreshFriends(true, true);
    }
    return res;
  },

  sendNudge: async (recipientId) => {
    const res = await sendGentleNudgeApi(recipientId, toLocalDateString());
    if (res.ok) {
      sendRemoteFriendPush({ kind: 'gentle_nudge', recipientId }).catch(() => {});
      await get().refreshFriends(true, true);
    }
    return res;
  },

  markInteractionsAsRead: async () => {
    const state = get();
    const myId = state.authAccount?.id;
    const overview = state.friendsOverview;
    if (!myId || !overview) return;

    const unreadIds = overview.interactions
      .filter((i) => i.recipient_id === myId && !i.read_at)
      .map((i) => i.id);
    if (unreadIds.length === 0) return;

    const nowIso = new Date().toISOString();
    set({
      friendsOverview: {
        ...overview,
        interactions: overview.interactions.map((i) =>
          unreadIds.includes(i.id) ? { ...i, read_at: nowIso } : i
        ),
      },
    });
    await markReceivedInteractionsRead(unreadIds);
  },

  updateDisplayName: async (rawName) => {
    const state = get();
    if (!state.profile) return;
    const normalized = rawName?.trim().replace(/\s+/g, ' ').slice(0, 60) || null;
    const prevUpdatedMs = Date.parse(state.profile.updated_at || '');
    const nowIso = new Date(
      Math.max(Date.now(), Number.isFinite(prevUpdatedMs) ? prevUpdatedMs + 1000 : 0)
    ).toISOString();
    await updateProfileDisplayName(state.profile.id, normalized, nowIso);
    set({
      profile: {
        ...state.profile,
        display_name: normalized,
        updated_at: nowIso,
        synced_at: null,
      },
    });
    if (state.authAccount) {
      get().syncCloudProgress(true, true).catch(() => {});
    }
  },

  updateAvatar: async (avatarType, avatarValue) => {
    const state = get();
    if (!state.profile) return;
    const prevUpdatedMs = Date.parse(state.profile.updated_at || '');
    const nowIso = new Date(
      Math.max(Date.now(), Number.isFinite(prevUpdatedMs) ? prevUpdatedMs + 1000 : 0)
    ).toISOString();
    await updateProfileAvatar(state.profile.id, avatarType, avatarValue, nowIso);
    set({
      profile: {
        ...state.profile,
        avatar_type: avatarType,
        avatar_value: avatarValue,
        updated_at: nowIso,
        synced_at: null,
      },
    });
    if (state.authAccount) {
      get().syncCloudProgress(true, true).catch(() => {});
    }
  },

  uploadProfilePhoto: async (source) => {
    const res = await pickCompressAndUploadAvatar(source);
    if (res.ok && res.publicUrl) {
      await get().updateAvatar('uploaded', res.publicUrl);
    }
    return res;
  },

  syncAfterAuthCallback: async () => {
    const account = await getCurrentAuthAccount();
    if (!account) return;
    set({ authAccount: account });
    syncDevicePushToken(get().settings.social_push_enabled, false).catch(() => {});

    const state = get();
    if (!state.profile || !state.cloudFlags.sync_enabled) {
      return;
    }

    const remoteRes = await fetchRemoteProgressSnapshot();
    if (remoteRes.status === 'ok' && remoteRes.remote) {
      const localInput = {
        profile: state.profile,
        completions: state.completions,
        streakEvents: state.streakEvents,
      };
      if (isCloudProgressDifferent(localInput, remoteRes.remote)) {
        set({
          pendingCloudConflict: {
            account,
            remote: remoteRes.remote,
            localSummary: summarizeProgressForComparison(
              state.profile,
              state.completions
            ),
            cloudSummary: summarizeProgressForComparison(
              remoteRes.remote.profile,
              remoteRes.remote.completions
            ),
          },
        });
        return;
      }
    }

    await get().syncCloudProgress(false, true);
    const pending = get().pendingInviteCode;
    if (pending) {
      await get().acceptFriendInviteLink(pending);
    }
  },

  resolveCloudConflict: async (choice) => {
    const conflict = get().pendingCloudConflict;
    if (!conflict) {
      return { status: 'synced' };
    }

    if (choice === 'cancel') {
      set({ pendingCloudConflict: null });
      await get().signOut();
      return { status: 'not_signed_in' };
    }

    if (choice === 'merge') {
      set({ pendingCloudConflict: null });
      const res = await get().syncCloudProgress(false, true);
      const pending = get().pendingInviteCode;
      if (pending) {
        await get().acceptFriendInviteLink(pending);
      }
      return res;
    }

    // choice === 'use_cloud': substitui integralmente o progresso local pelo salvo na nuvem
    const state = get();
    if (!state.profile) {
      set({ pendingCloudConflict: null });
      return { status: 'not_signed_in' };
    }

    set({ cloudSyncing: true });
    try {
      const res = await applyRemoteCloudProgressOnly(
        state.profile.id,
        conflict.remote,
        state.trails,
        toLocalDateString()
      );
      if (
        res.status === 'synced' &&
        res.profile &&
        res.completions &&
        res.streakEvents
      ) {
        await saveSetting('google_avatar_prompt_dismissed', false);
        const account = await getCurrentAuthAccount();
        lastAutoCloudSyncMs = Date.now();
        set((prev) => ({
          pendingCloudConflict: null,
          profile: res.profile ?? prev.profile,
          completions: res.completions ?? prev.completions,
          streakEvents: res.streakEvents ?? prev.streakEvents,
          authAccount: account ?? conflict.account,
          lastCloudSyncedAt: res.syncedAtUtc ?? res.profile?.synced_at ?? null,
          settings: {
            ...prev.settings,
            google_avatar_prompt_dismissed: false,
          },
          streakNotice: null,
          lastCompletionSummary: null,
        }));
        syncLocalNotifications(res.profile, res.completions, get().settings).catch(() => {});
        get().refreshFriends(true, true).catch(() => {});
        const pending = get().pendingInviteCode;
        if (pending) {
          await get().acceptFriendInviteLink(pending);
        }
      }
      return res;
    } finally {
      set({ cloudSyncing: false });
    }
  },

  signInEmail: async (email, password, captchaToken) => {
    const res = await signInWithEmailPassword(email, password, captchaToken);
    if (res.ok && res.account) {
      set({ authAccount: res.account });
      syncDevicePushToken(get().settings.social_push_enabled, false).catch(() => {});
      const state = get();
      if (state.profile && state.cloudFlags.sync_enabled) {
        const remoteRes = await fetchRemoteProgressSnapshot();
        if (remoteRes.status === 'ok' && remoteRes.remote) {
          const localInput = {
            profile: state.profile,
            completions: state.completions,
            streakEvents: state.streakEvents,
          };
          if (isCloudProgressDifferent(localInput, remoteRes.remote)) {
            set({
              pendingCloudConflict: {
                account: res.account,
                remote: remoteRes.remote,
                localSummary: summarizeProgressForComparison(
                  state.profile,
                  state.completions
                ),
                cloudSummary: summarizeProgressForComparison(
                  remoteRes.remote.profile,
                  remoteRes.remote.completions
                ),
              },
            });
            return { ...res, conflictPending: true };
          }
        }
      }
      await get().syncCloudProgress(false, true);
      const pending = get().pendingInviteCode;
      if (pending) {
        await get().acceptFriendInviteLink(pending);
      }
    }
    return res;
  },

  signUpEmail: async (email, password, displayName, captchaToken) => {
    if (!get().cloudFlags.signup_enabled) {
      return {
        ok: false,
        errorMessage:
          get().cloudFlags.maintenance_message ||
          'Novos cadastros estão temporariamente pausados. Você pode usar o app normalmente sem conta.',
      };
    }
    const normalized = displayName?.trim().replace(/\s+/g, ' ').slice(0, 60) || null;
    if (normalized) {
      await get().updateDisplayName(normalized);
    }
    const res = await signUpWithEmailPassword(email, password, normalized, captchaToken);
    if (res.ok && res.account) {
      set({ authAccount: res.account });
      syncDevicePushToken(get().settings.social_push_enabled, false).catch(() => {});
      const state = get();
      if (state.profile && state.cloudFlags.sync_enabled) {
        const remoteRes = await fetchRemoteProgressSnapshot();
        if (remoteRes.status === 'ok' && remoteRes.remote) {
          const localInput = {
            profile: state.profile,
            completions: state.completions,
            streakEvents: state.streakEvents,
          };
          if (isCloudProgressDifferent(localInput, remoteRes.remote)) {
            set({
              pendingCloudConflict: {
                account: res.account,
                remote: remoteRes.remote,
                localSummary: summarizeProgressForComparison(
                  state.profile,
                  state.completions
                ),
                cloudSummary: summarizeProgressForComparison(
                  remoteRes.remote.profile,
                  remoteRes.remote.completions
                ),
              },
            });
            return { ...res, conflictPending: true };
          }
        }
      }
      await get().syncCloudProgress(false, true);
      const pending = get().pendingInviteCode;
      if (pending) {
        await get().acceptFriendInviteLink(pending);
      }
    }
    return res;
  },

  signInGoogle: async (captchaToken) => {
    const res = await signInWithGoogleOAuth(captchaToken);
    if (res.ok && res.account) {
      set({ authAccount: res.account });
      syncDevicePushToken(get().settings.social_push_enabled, false).catch(() => {});
      const state = get();
      if (state.profile && state.cloudFlags.sync_enabled) {
        const remoteRes = await fetchRemoteProgressSnapshot();
        if (remoteRes.status === 'ok' && remoteRes.remote) {
          const localInput = {
            profile: state.profile,
            completions: state.completions,
            streakEvents: state.streakEvents,
          };
          if (isCloudProgressDifferent(localInput, remoteRes.remote)) {
            set({
              pendingCloudConflict: {
                account: res.account,
                remote: remoteRes.remote,
                localSummary: summarizeProgressForComparison(
                  state.profile,
                  state.completions
                ),
                cloudSummary: summarizeProgressForComparison(
                  remoteRes.remote.profile,
                  remoteRes.remote.completions
                ),
              },
            });
            return { ...res, conflictPending: true };
          }
        }
      }
      await get().syncCloudProgress(false, true);
      const pending = get().pendingInviteCode;
      if (pending) {
        await get().acceptFriendInviteLink(pending);
      }
    }
    return res;
  },

  signOut: async () => {
    const profile = get().profile;
    lastAutoCloudSyncMs = 0;
    lastAutoFriendsRefreshMs = 0;
    await unregisterDevicePushToken();
    await signOutAccount(profile?.id);
    set({
      authAccount: null,
      lastCloudSyncedAt: null,
      pendingCloudConflict: null,
      friendsOverview: null,
      profile: profile ? { ...profile, remote_user_id: null, synced_at: null } : null,
    });
  },

  deleteAccount: async () => {
    const res = await deleteRemoteAccount();
    if (!res.ok) {
      return res;
    }
    const snap = await resetLocalData();
    await saveSetting('onboarding_completed', true);
    set({
      authAccount: null,
      lastCloudSyncedAt: null,
      friendsOverview: null,
      pendingInviteCode: null,
      profile: snap.profile,
      completions: snap.completions,
      streakEvents: snap.streakEvents,
      settings: { ...snap.settings, onboarding_completed: true },
      streakNotice: null,
      lastCompletionSummary: null,
    });
    return { ok: true };
  },

  completeLesson: async ({
    trailId,
    trailCategory,
    lessonId,
    firstTryCorrectCount,
    totalQuestions,
  }) => {
    const state = get();
    if (!state.profile) {
      throw new Error('Perfil não carregado.');
    }

    const todayLocal = toLocalDateString();
    const nowUtcIso = new Date().toISOString();

    const priorForLesson = state.completions.filter(
      (c) => c.trail_id === trailId && c.lesson_id === lessonId
    );
    const isFirstCompletion = priorForLesson.length === 0;
    const alreadyReviewedToday = priorForLesson.some(
      (c) => !c.is_first_completion && c.completed_local_date === todayLocal
    );
    const isFirstLessonToday = state.profile.last_completed_local_date !== todayLocal;

    const xpBreakdown = calculateLessonXp({
      isFirstCompletion,
      isFirstLessonToday,
      firstTryCorrectCount,
      totalQuestions,
      alreadyReviewedToday,
    });

    const streakResult = recordLessonCompletionForStreak(
      state.profile,
      todayLocal,
      nowUtcIso,
      trailCategory
    );

    const prevMaxDuo = (state.friendsOverview?.friends ?? []).reduce(
      (max, f) => Math.max(max, f.duo?.current_streak ?? 0, f.duo?.longest_streak ?? 0),
      0
    );
    const prevUnlockedIds = new Set(
      evaluateAchievements({
        profile: state.profile,
        completions: state.completions,
        trails: state.trails,
        maxDuoStreak: prevMaxDuo,
      })
        .filter((b) => b.unlocked)
        .map((b) => b.id)
    );

    const baseUpdatedProfile: UserProfile = {
      ...streakResult.profile,
      total_xp: streakResult.profile.total_xp + xpBreakdown.totalXp,
      updated_at: nowUtcIso,
    };

    const newCompletion: LessonCompletion = {
      id: generateUuid(),
      trail_id: trailId,
      trail_category: trailCategory,
      lesson_id: lessonId,
      completed_local_date: todayLocal,
      completed_at_utc: nowUtcIso,
      first_try_correct_count: firstTryCorrectCount,
      xp_earned: xpBreakdown.totalXp,
      is_first_completion: isFirstCompletion,
      synced_at: null,
    };

    const nextCompletions = [newCompletion, ...state.completions];
    const newlyUnlockedBadges = evaluateAchievements({
      profile: baseUpdatedProfile,
      completions: nextCompletions,
      trails: state.trails,
      maxDuoStreak: prevMaxDuo,
    }).filter((b) => b.unlocked && !prevUnlockedIds.has(b.id));

    // Regra: cada nova medalha desbloqueada concede +1 congelamento se o usuário tiver < 2
    const freezesGrantedByBadges = computeBadgeFreezeReward(
      baseUpdatedProfile.streak_freezes,
      newlyUnlockedBadges.length
    );

    const updatedProfile: UserProfile = {
      ...baseUpdatedProfile,
      streak_freezes: baseUpdatedProfile.streak_freezes + freezesGrantedByBadges,
    };

    const createdEvents = await persistProfileAndEvents(
      updatedProfile,
      streakResult.events,
      nowUtcIso,
      newCompletion
    );

    const summary: LastCompletionSummary = {
      trailId,
      lessonId,
      firstTryCorrectCount,
      totalQuestions,
      xpBreakdown,
      streakIncremented: streakResult.streakIncremented,
      newStreak: updatedProfile.current_streak,
      earnedNewFreeze: streakResult.earnedNewFreeze || freezesGrantedByBadges > 0,
      freezesGrantedByBadges,
      newlyUnlockedBadges,
      isFirstCompletion,
    };

    set({
      profile: updatedProfile,
      completions: nextCompletions,
      streakEvents: [...createdEvents, ...state.streakEvents],
      lastCompletionSummary: summary,
      streakNotice: null,
    });

    // Supressão imediata das notificações restantes de hoje + reagendamento para amanhã
    syncLocalNotifications(updatedProfile, nextCompletions, state.settings).catch(() => {});
    if (state.authAccount) {
      get().syncCloudProgress(true, true).catch(() => {});
    }

    return summary;
  },

  updateSetting: async (key, value) => {
    await saveSetting(key, value);
    const nextSettings: AppSettings = {
      ...get().settings,
      [key]: value,
    };
    set({ settings: nextSettings });

    if (
      key === 'reminder_enabled' ||
      key === 'reminder_time' ||
      key === 'risk_alert_enabled'
    ) {
      syncLocalNotifications(get().profile, get().completions, nextSettings).catch(() => {});
    }

    if (
      get().authAccount &&
      (key === 'social_push_enabled' || (key === 'reminder_enabled' && value === true))
    ) {
      syncDevicePushToken(
        nextSettings.social_push_enabled,
        key === 'social_push_enabled' && Boolean(value),
        true
      ).catch(() => {});
    }
  },

  dismissStreakNotice: () => set({ streakNotice: null }),

  recordToastDisplay: (toastKey, nowMs = Date.now()) => {
    const state = get();
    const nextHistory = recordToastShown(
      state.toastHistory,
      toastKey,
      state.todayLocal,
      nowMs
    );
    set({ toastHistory: nextHistory });
    saveToastHistory(nextHistory).catch(() => {});
  },

  resetAllProgress: async () => {
    const snap = await resetLocalData();
    set({
      profile: snap.profile,
      completions: snap.completions,
      streakEvents: snap.streakEvents,
      settings: snap.settings,
      toastHistory: snap.toastHistory,
      contentUpdateBanner: null,
      streakNotice: null,
      lastCompletionSummary: null,
    });
  },
}));
