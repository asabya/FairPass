/**
 * PasswordList — Card-based list of password entries.
 */

import { useState, useCallback } from 'react';
import { Plus, ClipboardCopy, Copy, Pencil, Star, Trash2, Check } from 'lucide-react';
import type { PasswordEntry } from '../types/index';

interface PasswordListProps {
  passwords: PasswordEntry[];
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleStar: (id: string) => void;
  onAdd: () => void;
  syncing: boolean;
}

interface Toast {
  id: number;
  message: string;
}

let toastCounter = 0;

export default function PasswordList({
  passwords,
  onEdit,
  onDelete,
  onToggleStar,
  onAdd,
  syncing,
}: PasswordListProps) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    const id = ++toastCounter;
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const copyToClipboard = useCallback(
    async (text: string, label: string, entryId: string) => {
      await navigator.clipboard.writeText(text);
      setCopiedId(`${entryId}-${label}`);
      showToast(`Copied! Clipboard clears in 30s`);
      setTimeout(() => {
        navigator.clipboard.writeText('').catch(() => {});
      }, 30_000);
      setTimeout(() => setCopiedId(null), 2000);
    },
    [showToast],
  );

  const getFaviconUrl = (domain: string) => {
    const host = domain.replace(/^https?:\/\//, '').split('/')[0];
    return `https://www.google.com/s2/favicons?domain=${host}&sz=32`;
  };

  return (
    <div className="relative flex-1 overflow-y-auto p-4 space-y-3">
      {/* Sync status */}
      <div className="flex justify-end">
        <span
          className={`text-xs px-2 py-0.5 rounded-full font-medium ${
            syncing
              ? 'bg-yellow-900/40 text-yellow-400 border border-yellow-800'
              : 'bg-green-900/40 text-green-400 border border-green-800'
          }`}
        >
          {syncing ? 'Encrypting…' : 'Synced'}
        </span>
      </div>

      {/* Empty state */}
      {passwords.length === 0 && (
        <div className="flex flex-col items-center justify-center h-64 gap-4 text-center">
          <p className="text-gray-400 text-lg">No passwords yet</p>
          <button
            onClick={onAdd}
            className="bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl px-4 py-2 flex items-center gap-2 text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add your first password
          </button>
        </div>
      )}

      {/* Cards */}
      {passwords.map((entry) => (
        <div
          key={entry.id}
          className="bg-gray-900 rounded-xl p-4 border border-gray-800 hover:border-gray-700 transition-colors flex items-center gap-4"
        >
          {/* Favicon */}
          <img
            src={getFaviconUrl(entry.domain)}
            alt=""
            className="w-8 h-8 rounded-md shrink-0 bg-gray-800"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />

          {/* Info */}
          <div className="flex-1 min-w-0">
            <p className="text-white font-medium truncate">{entry.domain}</p>
            <p className="text-gray-400 text-sm truncate">{entry.username}</p>
            {entry.description && (
              <p className="text-gray-500 text-xs truncate mt-0.5">{entry.description}</p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Copy password */}
            <button
              onClick={() => copyToClipboard(entry.password, 'password', entry.id)}
              title="Copy password"
              className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
            >
              {copiedId === `${entry.id}-password` ? (
                <Check className="w-4 h-4 text-green-400" />
              ) : (
                <ClipboardCopy className="w-4 h-4" />
              )}
            </button>

            {/* Copy username */}
            <button
              onClick={() => copyToClipboard(entry.username, 'username', entry.id)}
              title="Copy username"
              className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
            >
              {copiedId === `${entry.id}-username` ? (
                <Check className="w-4 h-4 text-green-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>

            {/* Edit */}
            <button
              onClick={() => onEdit(entry.id)}
              title="Edit"
              className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
            >
              <Pencil className="w-4 h-4" />
            </button>

            {/* Star */}
            <button
              onClick={() => onToggleStar(entry.id)}
              title={entry.isStarred ? 'Unstar' : 'Star'}
              className="p-2 rounded-lg transition-colors"
            >
              <Star
                className={`w-4 h-4 ${
                  entry.isStarred
                    ? 'fill-yellow-400 text-yellow-400'
                    : 'text-gray-400 hover:text-yellow-400'
                }`}
              />
            </button>

            {/* Delete */}
            <button
              onClick={() => onDelete(entry.id)}
              title="Delete"
              className="p-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-gray-800 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      ))}

      {/* FAB */}
      <button
        onClick={onAdd}
        className="fixed bottom-6 right-6 bg-indigo-600 hover:bg-indigo-500 rounded-full w-14 h-14 shadow-lg flex items-center justify-center text-white transition-colors z-10"
        title="Add password"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Toasts */}
      <div className="fixed bottom-24 right-6 space-y-2 z-50 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="bg-gray-800 rounded-xl px-4 py-3 shadow-lg border border-gray-700 text-sm text-gray-100"
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
