/**
 * RecoveryKey — Display 24-word mnemonic and verify 3 random words before proceeding.
 */

import { useState, useMemo } from 'react';
import { Key, Copy, Check, AlertCircle } from 'lucide-react';
import { generateMnemonic, getVerificationChallenge, verifyChallenge } from '../lib/recovery';

interface RecoveryKeyProps {
  seed: Uint8Array;
  onVerified: () => void;
}

export default function RecoveryKey({ seed, onVerified }: RecoveryKeyProps) {
  const mnemonic = useMemo(() => generateMnemonic(seed), [seed]);
  const challenge = useMemo(() => getVerificationChallenge(mnemonic), [mnemonic]);

  const [copied, setCopied] = useState(false);
  const [answers, setAnswers] = useState<string[]>(['', '', '']);
  const [verified, setVerified] = useState<boolean | null>(null);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(mnemonic.join(' '));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleVerify = () => {
    const result = verifyChallenge(mnemonic, challenge.indices, answers);
    setVerified(result);
    if (result) {
      onVerified();
    }
  };

  const handleAnswerChange = (i: number, value: string) => {
    setAnswers((prev) => {
      const next = [...prev];
      next[i] = value;
      return next;
    });
    setVerified(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="p-2 bg-indigo-600/20 rounded-xl">
          <Key className="w-6 h-6 text-indigo-400" />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-gray-100">Save Your Recovery Key</h2>
          <p className="text-sm text-gray-400 mt-0.5">
            Write these 24 words down and store them somewhere safe.
          </p>
        </div>
      </div>

      {/* Mnemonic grid */}
      <div className="grid grid-cols-4 gap-2">
        {mnemonic.map((word, idx) => (
          <div
            key={idx}
            className="flex items-center gap-1.5 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2"
          >
            <span className="text-xs text-gray-500 w-5 shrink-0">{idx + 1}.</span>
            <span className="text-sm text-gray-100 font-mono">{word}</span>
          </div>
        ))}
      </div>

      {/* Copy button */}
      <button
        onClick={handleCopy}
        className="flex items-center gap-2 text-sm text-indigo-400 hover:text-indigo-300 transition-colors"
      >
        {copied ? (
          <>
            <Check className="w-4 h-4" />
            Copied!
          </>
        ) : (
          <>
            <Copy className="w-4 h-4" />
            Copy to Clipboard
          </>
        )}
      </button>

      {/* Verification section */}
      <div className="border-t border-gray-800 pt-6 space-y-4">
        <p className="text-sm text-gray-400">
          Confirm you've saved your recovery key by entering the words below.
        </p>

        <div className="space-y-3">
          {challenge.indices.map((wordIndex, i) => (
            <div key={wordIndex} className="flex items-center gap-3">
              <label className="text-sm text-gray-400 w-20 shrink-0">
                Word #{wordIndex + 1}
              </label>
              <input
                type="text"
                value={answers[i]}
                onChange={(e) => handleAnswerChange(i, e.target.value)}
                placeholder={`Enter word #${wordIndex + 1}`}
                className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          ))}
        </div>

        {verified === false && (
          <div className="flex items-center gap-2 text-red-400 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            Incorrect words. Please check your recovery key and try again.
          </div>
        )}

        {verified === true && (
          <div className="flex items-center gap-2 text-green-400 text-sm">
            <Check className="w-4 h-4 shrink-0" />
            Recovery key verified successfully!
          </div>
        )}

        <button
          onClick={handleVerify}
          disabled={answers.some((a) => a.trim() === '')}
          className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium px-6 py-3 rounded-xl transition-colors"
        >
          Verify
        </button>
      </div>
    </div>
  );
}
