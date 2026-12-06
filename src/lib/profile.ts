export interface UserProfile {
  name: string;
  avatarDataUrl?: string;
  bannerDataUrl?: string;
  updatedAt: number;
}

const STORAGE_KEY = 'folioshelf_user_profile_v1';

export function loadUserProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserProfile>;
      return {
        name: typeof parsed.name === 'string' ? parsed.name : '',
        avatarDataUrl:
          typeof parsed.avatarDataUrl === 'string' ? parsed.avatarDataUrl : undefined,
        bannerDataUrl:
          typeof parsed.bannerDataUrl === 'string' ? parsed.bannerDataUrl : undefined,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
  } catch {
    // ignore storage parse issues
  }
  return { name: '', updatedAt: Date.now() };
}

export function saveUserProfile(profile: UserProfile): void {
  const payload: UserProfile = {
    ...profile,
    updatedAt: Date.now(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export type DayPeriod = 'morning' | 'afternoon' | 'evening' | 'night';

export interface WelcomeGreeting {
  period: DayPeriod;
  salutation: string;
  headline: string;
  prompt: string;
}

export function getTimeOfDayGreeting(name?: string, now = new Date()): WelcomeGreeting {
  const hour = now.getHours();
  let period: DayPeriod;
  let salutation: string;
  let prompt: string;

  if (hour >= 5 && hour < 12) {
    period = 'morning';
    salutation = 'good morning';
    prompt = 'What would you like to read today?';
  } else if (hour >= 12 && hour < 17) {
    period = 'afternoon';
    salutation = 'good afternoon';
    prompt = 'What would you like to read today?';
  } else if (hour >= 17 && hour < 21) {
    period = 'evening';
    salutation = 'good evening';
    prompt = 'What would you like to read today?';
  } else {
    period = 'night';
    salutation = 'good evening';
    prompt = 'What would you like to read tonight?';
  }

  const trimmed = (name ?? '').trim();
  const headline = trimmed
    ? `Welcome ${trimmed}, ${salutation}`
    : `Welcome, ${salutation}`;

  return {
    period,
    salutation,
    headline,
    prompt,
  };
}

/**
 * Resizes and compresses any user-selected image entirely offline on-device
 * so profile avatars, banners, and custom book covers load instantly without internet.
 */
export function resizeImageFileToDataUrl(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality = 0.82,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        try {
          const ratio = Math.min(1, maxWidth / (img.width || 1), maxHeight / (img.height || 1));
          const width = Math.max(1, Math.round(img.width * ratio));
          const height = Math.max(1, Math.round(img.height * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas not available'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
