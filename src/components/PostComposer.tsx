import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, X, Globe, Users, ChevronDown, Check } from 'lucide-react';
import { apiRequest, uploadImageFile, ApiError } from '../lib/api';
import { Avatar } from './Avatar';
import { AnimatedDropdown } from './AnimatedDropdown';
import type { AuthUser, PostItem } from '../types';

interface PostComposerProps {
  currentUser: AuthUser;
  onPostCreated: (post: PostItem) => void;
  placeholder?: string;
}

export function PostComposer({
  currentUser,
  onPostCreated,
  placeholder = 'Share an update, study note, or project milestone...',
}: PostComposerProps) {
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'FOLLOWERS'>('PUBLIC');
  const [visibilityMenuOpen, setVisibilityMenuOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      setImageUrl(url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!content.trim() && !imageUrl) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ post: PostItem }>('/api/posts', {
        method: 'POST',
        body: { content: content.trim(), imageUrl, visibility },
      });
      setContent('');
      setImageUrl('');
      onPostCreated(res.post);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to publish post.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-start gap-3">
        <Avatar src={currentUser.avatarUrl} name={currentUser.fullName} size="md" />
        <div className="flex-1 min-w-0 space-y-3">
          <textarea
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={2000}
            placeholder={placeholder}
            className="w-full resize-none bg-transparent text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none leading-relaxed"
          />

          {imageUrl ? (
            <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src={imageUrl}
                alt="Attached upload preview"
                referrerPolicy="no-referrer"
                className="w-full max-h-80 object-cover"
              />
              <button
                type="button"
                onClick={() => setImageUrl('')}
                aria-label="Remove attached image"
                className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="text-xs text-red-600">
              {error}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <ImagePlus className="w-4 h-4 text-slate-500" />
            <span>{uploading ? 'Uploading...' : 'Add Photo'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              aria-expanded={visibilityMenuOpen}
              onClick={() => setVisibilityMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {visibility === 'PUBLIC' ? (
                <>
                  <Globe className="w-3.5 h-3.5 text-slate-500" />
                  <span>Public</span>
                </>
              ) : (
                <>
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  <span>Followers only</span>
                </>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                  visibilityMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatedDropdown
              open={visibilityMenuOpen}
              onClose={() => setVisibilityMenuOpen(false)}
              align="left"
              widthClass="w-48"
            >
              <button
                type="button"
                onClick={() => {
                  setVisibility('PUBLIC');
                  setVisibilityMenuOpen(false);
                }}
                className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Globe className="w-3.5 h-3.5 text-slate-400" />
                  <span>Public</span>
                </span>
                {visibility === 'PUBLIC' ? <Check className="w-3.5 h-3.5 text-slate-900" /> : null}
              </button>
              <button
                type="button"
                onClick={() => {
                  setVisibility('FOLLOWERS');
                  setVisibilityMenuOpen(false);
                }}
                className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  <span>Followers only</span>
                </span>
                {visibility === 'FOLLOWERS' ? (
                  <Check className="w-3.5 h-3.5 text-slate-900" />
                ) : null}
              </button>
            </AnimatedDropdown>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {content.length > 0 ? (
            <span className="text-xs text-slate-400 tabular-nums">
              {content.length}/2000
            </span>
          ) : null}
          <button
            type="submit"
            disabled={submitting || uploading || (!content.trim() && !imageUrl)}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {submitting ? 'Publishing...' : 'Publish Post'}
          </button>
        </div>
      </div>
    </form>
  );
}
