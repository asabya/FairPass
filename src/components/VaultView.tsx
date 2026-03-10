/**
 * VaultView — Main vault layout with sidebar (desktop) and bottom tab bar (mobile).
 *
 * Manages sections (passwords | notes | starred), search, and CRUD modals.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { Key, FileText, Star, Search, LogOut, ChevronLeft, ChevronRight, Settings } from 'lucide-react';
import type { Vault, PasswordEntry, NoteEntry } from '../types/index';
import PasswordList from './PasswordList';
import PasswordForm from './PasswordForm';
import NoteList from './NoteList';
import NoteForm from './NoteForm';
import StorachaSettings from './StorachaSettings';

// ── Types ──────────────────────────────────────────────────────────────────────

type Section = 'passwords' | 'notes' | 'starred';

interface VaultViewProps {
  vault: Vault;
  onLogout: () => void;
  syncing: boolean;
  storachaConfigured: boolean;
  storachaConnected: boolean;
  storachaConnecting: boolean;
  storachaError: string | null;
  lastSyncTime: number | null;
  onStorachaConnect: (key: string, proof: string, spaceDID: string) => Promise<void>;
  onStorachaDisconnect: () => void;
  onSyncNow: () => void;
  addPassword: (entry: Omit<PasswordEntry, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updatePassword: (id: string, updates: Partial<PasswordEntry>) => Promise<void>;
  deletePassword: (id: string) => Promise<void>;
  addNote: (entry: Omit<NoteEntry, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateNote: (id: string, updates: Partial<NoteEntry>) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
}

// ── Nav config ────────────────────────────────────────────────────────────────

const NAV_ITEMS: { section: Section; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { section: 'passwords', label: 'Passwords', Icon: Key      },
  { section: 'notes',     label: 'Notes',     Icon: FileText },
  { section: 'starred',   label: 'Starred',   Icon: Star     },
];

// ── Component ─────────────────────────────────────────────────────────────────

export default function VaultView({
  vault,
  onLogout,
  syncing,
  storachaConfigured,
  storachaConnected,
  storachaConnecting,
  storachaError,
  lastSyncTime,
  onStorachaConnect,
  onStorachaDisconnect,
  onSyncNow,
  addPassword,
  updatePassword,
  deletePassword,
  addNote,
  updateNote,
  deleteNote,
}: VaultViewProps) {
  const [section, setSection] = useState<Section>('passwords');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [query, setQuery] = useState('');

  // Modal state
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [editingPassword, setEditingPassword]   = useState<PasswordEntry | undefined>();
  const [showNoteForm, setShowNoteForm]         = useState(false);
  const [editingNote, setEditingNote]           = useState<NoteEntry | undefined>();
  const [showStorachaSettings, setShowStorachaSettings] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);

  // Cmd+K shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // ── Data helpers ─────────────────────────────────────────────────────────────

  const allPasswords = Object.values(vault.passwords);
  const allNotes     = Object.values(vault.notes);

  const filterPasswords = useCallback(
    (entries: PasswordEntry[]) => {
      if (!query.trim()) return entries;
      const q = query.toLowerCase();
      return entries.filter(
        (e) =>
          e.domain.toLowerCase().includes(q) ||
          e.username.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q),
      );
    },
    [query],
  );

  const filterNotes = useCallback(
    (entries: NoteEntry[]) => {
      if (!query.trim()) return entries;
      const q = query.toLowerCase();
      return entries.filter(
        (e) =>
          e.title.toLowerCase().includes(q) || e.message.toLowerCase().includes(q),
      );
    },
    [query],
  );

  const visiblePasswords =
    section === 'starred'
      ? filterPasswords(allPasswords.filter((p) => p.isStarred))
      : section === 'passwords'
      ? filterPasswords(allPasswords)
      : [];

  const visibleNotes =
    section === 'starred'
      ? filterNotes(allNotes.filter((n) => n.isStarred))
      : section === 'notes'
      ? filterNotes(allNotes)
      : [];

  // ── Password handlers ────────────────────────────────────────────────────────

  const handleAddPassword = () => {
    setEditingPassword(undefined);
    setShowPasswordForm(true);
  };

  const handleEditPassword = (id: string) => {
    setEditingPassword(vault.passwords[id]);
    setShowPasswordForm(true);
  };

  const handleSavePassword = async (
    data: Omit<PasswordEntry, 'id' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (editingPassword) {
      await updatePassword(editingPassword.id, data);
    } else {
      await addPassword(data);
    }
    setShowPasswordForm(false);
    setEditingPassword(undefined);
  };

  const handleToggleStarPassword = async (id: string) => {
    const entry = vault.passwords[id];
    if (!entry) return;
    await updatePassword(id, { isStarred: !entry.isStarred });
  };

  // ── Note handlers ────────────────────────────────────────────────────────────

  const handleAddNote = () => {
    setEditingNote(undefined);
    setShowNoteForm(true);
  };

  const handleEditNote = (id: string) => {
    setEditingNote(vault.notes[id]);
    setShowNoteForm(true);
  };

  const handleSaveNote = async (
    data: Omit<NoteEntry, 'id' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (editingNote) {
      await updateNote(editingNote.id, data);
    } else {
      await addNote(data);
    }
    setShowNoteForm(false);
    setEditingNote(undefined);
  };

  const handleToggleStarNote = async (id: string) => {
    const entry = vault.notes[id];
    if (!entry) return;
    await updateNote(id, { isStarred: !entry.isStarred });
  };

  // ── Content area ─────────────────────────────────────────────────────────────

  const renderContent = () => {
    if (section === 'passwords') {
      return (
        <PasswordList
          passwords={visiblePasswords}
          onEdit={handleEditPassword}
          onDelete={deletePassword}
          onToggleStar={handleToggleStarPassword}
          onAdd={handleAddPassword}
          syncing={syncing}
        />
      );
    }

    if (section === 'notes') {
      return (
        <NoteList
          notes={visibleNotes}
          onEdit={handleEditNote}
          onDelete={deleteNote}
          onToggleStar={handleToggleStarNote}
          onAdd={handleAddNote}
        />
      );
    }

    // Starred — show both passwords and notes
    return (
      <div className="flex-1 overflow-y-auto">
        {visiblePasswords.length > 0 && (
          <div>
            <p className="px-4 pt-4 pb-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Passwords
            </p>
            <PasswordList
              passwords={visiblePasswords}
              onEdit={handleEditPassword}
              onDelete={deletePassword}
              onToggleStar={handleToggleStarPassword}
              onAdd={handleAddPassword}
              syncing={syncing}
            />
          </div>
        )}
        {visibleNotes.length > 0 && (
          <div>
            <p className="px-4 pt-4 pb-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Notes
            </p>
            <NoteList
              notes={visibleNotes}
              onEdit={handleEditNote}
              onDelete={deleteNote}
              onToggleStar={handleToggleStarNote}
              onAdd={handleAddNote}
            />
          </div>
        )}
        {visiblePasswords.length === 0 && visibleNotes.length === 0 && (
          <div className="flex items-center justify-center h-64">
            <p className="text-gray-400">No starred items yet</p>
          </div>
        )}
      </div>
    );
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-screen bg-gray-950 text-white overflow-hidden">
      {/* ── Desktop sidebar ── */}
      <aside
        className={`hidden md:flex flex-col bg-gray-900 border-r border-gray-800 transition-all duration-200 shrink-0 ${
          sidebarOpen ? 'w-60' : 'w-16'
        }`}
      >
        {/* Logo / collapse toggle */}
        <div className="flex items-center justify-between px-3 py-4 border-b border-gray-800">
          {sidebarOpen && (
            <span className="font-bold text-white text-lg pl-1">FairPass</span>
          )}
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="ml-auto text-gray-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-gray-800"
          >
            {sidebarOpen ? (
              <ChevronLeft className="w-5 h-5" />
            ) : (
              <ChevronRight className="w-5 h-5" />
            )}
          </button>
        </div>

        {/* Nav items */}
        <nav className="flex-1 py-3 space-y-1 px-2">
          {NAV_ITEMS.map(({ section: s, label, Icon }) => (
            <button
              key={s}
              onClick={() => setSection(s)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors text-left ${
                section === s
                  ? 'bg-indigo-600 text-white'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              {sidebarOpen && <span className="text-sm font-medium">{label}</span>}
            </button>
          ))}
        </nav>

        {/* Settings + Logout */}
        <div className="p-2 border-t border-gray-800 space-y-1">
          <button
            onClick={() => setShowStorachaSettings(true)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-gray-400 hover:text-white hover:bg-gray-800 transition-colors text-left"
          >
            <Settings className="w-5 h-5 shrink-0" />
            {sidebarOpen && <span className="text-sm font-medium">Settings</span>}
          </button>
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-gray-400 hover:text-red-400 hover:bg-gray-800 transition-colors text-left"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            {sidebarOpen && <span className="text-sm font-medium">Logout</span>}
          </button>
        </div>
      </aside>

      {/* ── Main area ── */}
      <div className="flex flex-col flex-1 min-w-0">
        {/* Search bar */}
        <header className="shrink-0 px-4 py-3 border-b border-gray-800 bg-gray-950">
          <div className="relative max-w-2xl mx-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search… (Cmd+K)"
              className="w-full bg-gray-800 border border-gray-700 rounded-xl pl-10 pr-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
          </div>
        </header>

        {/* Section heading */}
        <div className="shrink-0 px-6 py-3 flex items-center gap-2">
          <h1 className="text-xl font-semibold text-white capitalize">{section}</h1>
          <span className="ml-auto flex items-center gap-1.5">
            {syncing && (
              <span className="text-xs text-yellow-400">Syncing...</span>
            )}
            <button
              onClick={() => setShowStorachaSettings(true)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium cursor-pointer hover:opacity-80 transition-opacity ${
                !storachaConfigured
                  ? 'bg-gray-800 text-gray-400'
                  : storachaConnected
                  ? 'bg-green-900/50 text-green-400'
                  : 'bg-amber-900/50 text-amber-400'
              }`}
            >
              <span
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  !storachaConfigured
                    ? 'bg-gray-500'
                    : storachaConnected
                    ? 'bg-green-400'
                    : 'bg-amber-400'
                }`}
              />
              {!storachaConfigured
                ? 'Storage: Not configured'
                : storachaConnected
                ? 'Storage: Connected'
                : 'Storage: Disconnected'}
            </button>
          </span>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden flex flex-col">{renderContent()}</div>

        {/* ── Mobile bottom tab bar ── */}
        <nav className="md:hidden shrink-0 flex border-t border-gray-800 bg-gray-900">
          {NAV_ITEMS.map(({ section: s, label, Icon }) => (
            <button
              key={s}
              onClick={() => setSection(s)}
              className={`flex-1 flex flex-col items-center gap-1 py-3 text-xs transition-colors ${
                section === s ? 'text-indigo-400' : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              <Icon className="w-5 h-5" />
              {label}
            </button>
          ))}
          <button
            onClick={() => setShowStorachaSettings(true)}
            className="flex-1 flex flex-col items-center gap-1 py-3 text-xs text-gray-500 hover:text-gray-300 transition-colors"
          >
            <Settings className="w-5 h-5" />
            Settings
          </button>
          <button
            onClick={onLogout}
            className="flex-1 flex flex-col items-center gap-1 py-3 text-xs text-gray-500 hover:text-red-400 transition-colors"
          >
            <LogOut className="w-5 h-5" />
            Logout
          </button>
        </nav>
      </div>

      {/* ── Modals ── */}
      {showPasswordForm && (
        <PasswordForm
          entry={editingPassword}
          onSave={handleSavePassword}
          onCancel={() => {
            setShowPasswordForm(false);
            setEditingPassword(undefined);
          }}
        />
      )}

      {showNoteForm && (
        <NoteForm
          entry={editingNote}
          onSave={handleSaveNote}
          onCancel={() => {
            setShowNoteForm(false);
            setEditingNote(undefined);
          }}
        />
      )}

      {showStorachaSettings && (
        <StorachaSettings
          configured={storachaConfigured}
          connected={storachaConnected}
          connecting={storachaConnecting}
          error={storachaError}
          lastSyncTime={lastSyncTime}
          onConnect={onStorachaConnect}
          onDisconnect={onStorachaDisconnect}
          onSyncNow={onSyncNow}
          onClose={() => setShowStorachaSettings(false)}
        />
      )}
    </div>
  );
}
