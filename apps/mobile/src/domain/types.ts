export type TrailCategory = 'main_path' | 'seasonal';

export interface Verse {
  number: number;
  text: string;
}

export interface Passage {
  translation_id: string;
  reference_label: string;
  book_code: string;
  chapter: number;
  verse_start: number;
  verse_end: number;
  verses: Verse[];
}

export interface MultipleChoiceQuestion {
  id: string;
  type: 'multiple_choice';
  prompt: string;
  options: [string, string, string, string] | string[];
  correct_index: number;
  verse_reference: string;
  explanation: string;
}

export interface TrueFalseQuestion {
  id: string;
  type: 'true_false';
  prompt: string;
  options: ['Verdadeiro', 'Falso'] | string[];
  correct_index: number;
  verse_reference: string;
  explanation: string;
}

export type Question = MultipleChoiceQuestion | TrueFalseQuestion;

export interface LessonNotifications {
  daily_title: string;
  daily_body: string;
  reengage_title: string;
  reengage_body: string;
}

export interface Lesson {
  id: string;
  day_number: number;
  title: string;
  estimated_minutes: number;
  context_intro: string;
  christ_connection: string;
  notifications?: LessonNotifications;
  passage: Passage;
  questions: Question[];
}

export interface TrailBundle {
  id: string;
  version: number;
  min_app_version?: string;
  category: TrailCategory;
  order_in_main_path: number | null;
  title: string;
  subtitle: string;
  season_start_mmdd: string | null;
  season_end_mmdd: string | null;
  available_from_date?: string | null;
  theme_color: string;
  theme_color_dark?: string;
  review_status: 'draft' | 'approved';
  lessons: Lesson[];
}

export type AvatarType = 'initials' | 'preset' | 'google' | 'uploaded';

export interface UserProfile {
  id: string;
  remote_user_id: string | null;
  display_name: string | null;
  avatar_type: AvatarType;
  avatar_value: string | null;
  current_streak: number;
  longest_streak: number;
  streak_freezes: number;
  days_toward_next_freeze: number;
  total_xp: number;
  last_completed_local_date: string | null;
  streak_anchor_local_date: string | null;
  last_completed_at_utc: string | null;
  updated_at: string;
  synced_at: string | null;
}

export interface LessonCompletion {
  id: string;
  trail_id: string;
  trail_category: TrailCategory;
  lesson_id: string;
  completed_local_date: string;
  completed_at_utc: string;
  first_try_correct_count: number;
  xp_earned: number;
  is_first_completion: boolean;
  synced_at: string | null;
}

export type StreakEventType = 'completed' | 'freeze_used' | 'streak_reset';

export interface StreakEvent {
  id: string;
  event_date: string;
  event_type: StreakEventType;
  source_trail_category: TrailCategory | null;
  created_at_utc: string;
  synced_at: string | null;
}

export type ThemeMode = 'system' | 'light' | 'dark';

export interface AppSettings {
  onboarding_completed: boolean;
  font_scale: number; // 0.85 | 1.0 | 1.15 | 1.3 | 1.45
  theme_mode: ThemeMode;
  translation_id: string;
  sound_effects_enabled: boolean;
  reminder_enabled: boolean;
  reminder_time: string | null;
  risk_alert_enabled: boolean;
  social_push_enabled: boolean;
  notification_prompt_dismissed: boolean;
  google_avatar_prompt_dismissed: boolean;
}
