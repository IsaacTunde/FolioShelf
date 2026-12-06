import React, { useEffect, useState } from 'react';
import { BookOpen, Edit3, Moon, Sun, Sunrise, Sunset, User } from 'lucide-react';
import { getTimeOfDayGreeting, type DayPeriod, type UserProfile } from '../../lib/profile';
import type { BookRecord } from '../../types/library';

interface WelcomeBannerProps {
  profile: UserProfile;
  lastReadBook: BookRecord | null;
  onEditProfile: () => void;
  onContinueReading: (book: BookRecord) => void;
}

function PeriodIcon({ period }: { period: DayPeriod }) {
  switch (period) {
    case 'morning':
      return <Sunrise className="w-3.5 h-3.5 text-amber-300" />;
    case 'afternoon':
      return <Sun className="w-3.5 h-3.5 text-amber-300" />;
    case 'evening':
      return <Sunset className="w-3.5 h-3.5 text-orange-300" />;
    case 'night':
    default:
      return <Moon className="w-3.5 h-3.5 text-amber-200" />;
  }
}

export const WelcomeBanner: React.FC<WelcomeBannerProps> = ({
  profile,
  lastReadBook,
  onEditProfile,
  onContinueReading,
}) => {
  const [now, setNow] = useState(() => new Date());

  // Refresh greeting automatically if the time of day changes while app stays open
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const greeting = getTimeOfDayGreeting(profile.name, now);
  const initial = profile.name.trim().charAt(0).toUpperCase();

  return (
    <section className="max-w-6xl mx-auto px-2 sm:px-6 pt-3.5">
      <div className="relative rounded-2xl overflow-hidden border border-amber-300/18 bg-gradient-to-br from-[#2d1c13] via-[#24160e] to-[#1a100a] shadow-xl">
        {/* Optional user-uploaded custom banner image */}
        {profile.bannerDataUrl && (
          <img
            src={profile.bannerDataUrl}
            alt="Personal library banner"
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#1b110b]/92 via-[#1b110b]/75 to-[#1b110b]/50" />

        <div className="relative px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Clickable User Photo / Avatar */}
            <button
              type="button"
              onClick={onEditProfile}
              title="Edit your name or upload a photo"
              className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-full overflow-hidden border-2 border-amber-400/55 bg-gradient-to-br from-amber-700/60 to-amber-950/90 flex items-center justify-center shrink-0 shadow-md group focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              {profile.avatarDataUrl ? (
                <img
                  src={profile.avatarDataUrl}
                  alt={profile.name || 'Reader'}
                  className="w-full h-full object-cover"
                />
              ) : initial ? (
                <span
                  className="text-xl font-bold text-amber-100"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {initial}
                </span>
              ) : (
                <User className="w-6 h-6 text-amber-200/80" />
              )}
              <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                <Edit3 className="w-4 h-4 text-amber-100" />
              </span>
            </button>

            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300/85 mb-0.5">
                <PeriodIcon period={greeting.period} />
                <span className="capitalize">{greeting.period} reading</span>
              </div>
              <h2
                className="text-xl sm:text-2xl font-bold text-amber-50 leading-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {greeting.headline}
              </h2>
              <p className="text-xs sm:text-sm text-amber-200/75 mt-0.5">{greeting.prompt}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {lastReadBook && (
              <button
                type="button"
                onClick={() => onContinueReading(lastReadBook)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600/25 hover:bg-amber-600/40 border border-amber-400/35 text-amber-100 text-xs font-medium transition max-w-[230px]"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">Continue: {lastReadBook.title}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onEditProfile}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-amber-200/15 text-amber-100/90 text-xs font-medium transition"
            >
              <Edit3 className="w-3.5 h-3.5 text-amber-300" />
              <span>{profile.name.trim() ? 'Edit Profile' : 'Add Name & Photo'}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
