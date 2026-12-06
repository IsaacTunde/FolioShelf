import React, { useRef, useState } from 'react';
import { Camera, ImagePlus, Save, Trash2, User, WifiOff, X } from 'lucide-react';
import {
  getTimeOfDayGreeting,
  resizeImageFileToDataUrl,
  type UserProfile,
} from '../../lib/profile';

interface ProfileModalProps {
  profile: UserProfile;
  onSave: (updated: UserProfile) => void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ profile, onSave, onClose }) => {
  const [name, setName] = useState(profile.name);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | undefined>(profile.avatarDataUrl);
  const [bannerDataUrl, setBannerDataUrl] = useState<string | undefined>(profile.bannerDataUrl);
  const [processing, setProcessing] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const previewGreeting = getTimeOfDayGreeting(name || 'Reader');

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessing(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 320, 320, 0.84);
      setAvatarDataUrl(dataUrl);
    } finally {
      setProcessing(false);
    }
  };

  const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessing(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1080, 480, 0.8);
      setBannerDataUrl(dataUrl);
    } finally {
      setProcessing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      name: name.trim(),
      avatarDataUrl,
      bannerDataUrl,
      updatedAt: Date.now(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#23160f] border border-amber-200/15 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden text-amber-50 max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-amber-200/10 shrink-0">
          <div>
            <h2
              className="text-xl font-bold text-amber-100"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Personalize Your Library
            </h2>
            <p className="text-xs text-amber-200/60 mt-0.5">
              Set your name and upload any photo of your choice
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-amber-200/70 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* Live Greeting Card Preview */}
          <div className="relative rounded-xl overflow-hidden border border-amber-300/20 bg-[#1a100a] p-4">
            {bannerDataUrl && (
              <img
                src={bannerDataUrl}
                alt="Library banner preview"
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#1a100a]/90 via-[#1a100a]/70 to-[#1a100a]/45" />
            <div className="relative flex items-center gap-3">
              <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-amber-400/55 bg-amber-900/50 flex items-center justify-center shrink-0 shadow">
                {avatarDataUrl ? (
                  <img
                    src={avatarDataUrl}
                    alt="Profile preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-6 h-6 text-amber-200/80" />
                )}
              </div>
              <div className="min-w-0">
                <p
                  className="text-base font-bold text-amber-100 leading-snug"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {previewGreeting.headline}
                </p>
                <p className="text-xs text-amber-200/75 mt-0.5">{previewGreeting.prompt}</p>
              </div>
            </div>
          </div>

          {/* Name input */}
          <div>
            <label className="block text-xs font-medium text-amber-200/80 mb-1.5">
              Your Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Tunde"
              maxLength={40}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/35 border border-amber-200/15 text-sm text-amber-50 placeholder:text-amber-200/40 focus:outline-none focus:border-amber-400"
            />
          </div>

          {/* Profile Photo Picker */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-amber-200/80">
              Profile Photo (Optional)
            </label>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarChange}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={processing}
                onClick={() => avatarInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-amber-200/15 text-xs font-medium text-amber-100 transition"
              >
                <Camera className="w-4 h-4 text-amber-300" />
                {avatarDataUrl ? 'Change Profile Photo' : 'Upload Profile Photo'}
              </button>
              {avatarDataUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarDataUrl(undefined)}
                  aria-label="Remove profile photo"
                  className="p-2.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 border border-rose-500/20 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Shelf Welcome Banner Image Picker */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-amber-200/80">
              Welcome Banner Photo (Optional)
            </label>
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleBannerChange}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={processing}
                onClick={() => bannerInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-amber-200/15 text-xs font-medium text-amber-100 transition"
              >
                <ImagePlus className="w-4 h-4 text-amber-300" />
                {bannerDataUrl ? 'Change Banner Photo' : 'Upload Banner Image'}
              </button>
              {bannerDataUrl && (
                <button
                  type="button"
                  onClick={() => setBannerDataUrl(undefined)}
                  aria-label="Remove banner image"
                  className="p-2.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 border border-rose-500/20 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <p className="text-[11px] text-amber-200/55 flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-400/75" />
            Saved 100% offline on your device — no internet connection required.
          </p>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-amber-100 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={processing}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold shadow transition disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {processing ? 'Processing...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
