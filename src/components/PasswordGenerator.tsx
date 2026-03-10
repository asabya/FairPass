/**
 * PasswordGenerator — Inline password generator with strength indicator.
 */

import { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Copy, Check } from 'lucide-react';
import type { GeneratorOptions } from '../types/index';
import { generatePassword, getStrength, PRESETS, defaultOptionsForLength } from '../lib/password-gen';

interface PasswordGeneratorProps {
  onSelect: (password: string, options: GeneratorOptions) => void;
}

const STRENGTH_CONFIG = {
  weak:      { label: 'Weak',      color: '#ef4444', width: '25%'  },
  fair:      { label: 'Fair',      color: '#eab308', width: '50%'  },
  strong:    { label: 'Strong',    color: '#22c55e', width: '75%'  },
  excellent: { label: 'Excellent', color: '#10b981', width: '100%' },
};

function ColoredPassword({ password }: { password: string }) {
  return (
    <span className="font-mono text-sm break-all">
      {password.split('').map((ch, i) => {
        let cls = 'text-gray-100';
        if (/[0-9]/.test(ch)) cls = 'text-blue-400';
        else if (/[^a-zA-Z0-9]/.test(ch)) cls = 'text-orange-400';
        return <span key={i} className={cls}>{ch}</span>;
      })}
    </span>
  );
}

export default function PasswordGenerator({ onSelect }: PasswordGeneratorProps) {
  const [options, setOptions] = useState<GeneratorOptions>(defaultOptionsForLength(16));
  const [enableDigits, setEnableDigits] = useState(true);
  const [enableSymbols, setEnableSymbols] = useState(true);
  const [noUpper, setNoUpper] = useState(false);
  const [password, setPassword] = useState('');
  const [copied, setCopied] = useState(false);

  const regenerate = useCallback(() => {
    setPassword(generatePassword(options));
  }, [options]);

  useEffect(() => {
    regenerate();
  }, [regenerate]);

  const applyLength = (length: number) => {
    const next = defaultOptionsForLength(length, enableDigits, enableSymbols, noUpper);
    setOptions(next);
  };

  const toggleDigits = (val: boolean) => {
    setEnableDigits(val);
    const next = defaultOptionsForLength(options.length, val, enableSymbols, noUpper);
    setOptions(next);
  };

  const toggleSymbols = (val: boolean) => {
    setEnableSymbols(val);
    const next = defaultOptionsForLength(options.length, enableDigits, val, noUpper);
    setOptions(next);
  };

  const toggleUpper = (val: boolean) => {
    setNoUpper(val);
    const next = defaultOptionsForLength(options.length, enableDigits, enableSymbols, val);
    setOptions(next);
  };

  const applyPreset = (key: string) => {
    const preset = PRESETS[key];
    if (!preset) return;
    setOptions(preset);
    setEnableDigits(preset.numDigits > 0);
    setEnableSymbols(preset.numSymbols > 0);
    setNoUpper(preset.noUpper);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSelect = () => {
    onSelect(password, options);
  };

  const strength = getStrength(password);
  const strengthCfg = STRENGTH_CONFIG[strength];

  return (
    <div className="space-y-4 bg-gray-850 rounded-xl border border-gray-700 p-4">
      {/* Generated password display */}
      <div className="bg-gray-800 rounded-xl px-4 py-3 flex items-center gap-3 min-h-[56px]">
        <div className="flex-1 overflow-hidden">
          <ColoredPassword password={password} />
        </div>
        <button
          onClick={regenerate}
          className="text-gray-400 hover:text-gray-200 transition-colors shrink-0"
          title="Regenerate"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
        <button
          onClick={handleCopy}
          className="text-gray-400 hover:text-gray-200 transition-colors shrink-0"
          title="Copy"
        >
          {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
        </button>
      </div>

      {/* Strength bar */}
      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-gray-400">Strength</span>
          <span style={{ color: strengthCfg.color }}>{strengthCfg.label}</span>
        </div>
        <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: strengthCfg.width, backgroundColor: strengthCfg.color }}
          />
        </div>
      </div>

      {/* Length slider */}
      <div>
        <div className="flex justify-between text-xs mb-2">
          <span className="text-gray-400">Length</span>
          <span className="text-white font-mono">{options.length}</span>
        </div>
        <input
          type="range"
          min={8}
          max={128}
          value={options.length}
          onChange={(e) => applyLength(Number(e.target.value))}
          className="w-full accent-indigo-500"
        />
      </div>

      {/* Toggles */}
      <div className="flex gap-3 flex-wrap">
        {[
          { label: 'Digits (0-9)',   value: enableDigits,  set: toggleDigits  },
          { label: 'Symbols (!@#)',  value: enableSymbols, set: toggleSymbols },
          { label: 'Uppercase (A-Z)', value: !noUpper,    set: (v: boolean) => toggleUpper(!v) },
        ].map(({ label, value, set }) => (
          <label key={label} className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={value}
              onChange={(e) => set(e.target.checked)}
              className="accent-indigo-500 w-4 h-4"
            />
            <span className="text-sm text-gray-300">{label}</span>
          </label>
        ))}
      </div>

      {/* Preset buttons */}
      <div className="flex gap-2 flex-wrap">
        {[
          { key: 'memorable',       label: 'Memorable'         },
          { key: 'maximumSecurity', label: 'Maximum Security'  },
          { key: 'pin',             label: 'PIN'               },
        ].map(({ key, label }) => (
          <button
            key={key}
            onClick={() => applyPreset(key)}
            className="text-xs px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 text-gray-200 transition-colors"
          >
            {label}
          </button>
        ))}
      </div>

      {/* Use this password */}
      <button
        onClick={handleSelect}
        className="w-full bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl px-4 py-2 text-sm font-medium transition-colors"
      >
        Use This Password
      </button>
    </div>
  );
}
