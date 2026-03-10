/**
 * NoteList — Card-based list of note entries.
 */

import { Plus, Star, Pencil, Trash2 } from 'lucide-react';
import type { NoteEntry } from '../types/index';

interface NoteListProps {
  notes: NoteEntry[];
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleStar: (id: string) => void;
  onAdd: () => void;
}

export default function NoteList({ notes, onEdit, onDelete, onToggleStar, onAdd }: NoteListProps) {
  const firstLine = (message: string) =>
    message.split('\n').find((l) => l.trim()) ?? '';

  return (
    <div className="relative flex-1 overflow-y-auto p-4 space-y-3">
      {/* Empty state */}
      {notes.length === 0 && (
        <div className="flex flex-col items-center justify-center h-64 gap-4 text-center">
          <p className="text-gray-400 text-lg">No notes yet</p>
          <button
            onClick={onAdd}
            className="bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl px-4 py-2 flex items-center gap-2 text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add your first note
          </button>
        </div>
      )}

      {/* Cards */}
      {notes.map((note) => (
        <div
          key={note.id}
          className="bg-gray-900 rounded-xl p-4 border border-gray-800 hover:border-gray-700 transition-colors flex items-start gap-4"
        >
          {/* Info */}
          <div className="flex-1 min-w-0">
            <p className="text-white font-medium truncate">{note.title}</p>
            {firstLine(note.message) && (
              <p className="text-gray-400 text-sm truncate mt-0.5">
                {firstLine(note.message)}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Edit */}
            <button
              onClick={() => onEdit(note.id)}
              title="Edit"
              className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
            >
              <Pencil className="w-4 h-4" />
            </button>

            {/* Star */}
            <button
              onClick={() => onToggleStar(note.id)}
              title={note.isStarred ? 'Unstar' : 'Star'}
              className="p-2 rounded-lg transition-colors"
            >
              <Star
                className={`w-4 h-4 ${
                  note.isStarred
                    ? 'fill-yellow-400 text-yellow-400'
                    : 'text-gray-400 hover:text-yellow-400'
                }`}
              />
            </button>

            {/* Delete */}
            <button
              onClick={() => onDelete(note.id)}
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
        title="Add note"
      >
        <Plus className="w-6 h-6" />
      </button>
    </div>
  );
}
