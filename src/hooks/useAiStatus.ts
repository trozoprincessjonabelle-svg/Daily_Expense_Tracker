import { useEffect, useState } from 'react';
import {
  getModelStatus,
  subscribeModelStatus,
  supportsLocalAI,
  type ModelStatus,
} from '@/ai/local';
import { useNetwork } from '@/hooks/useNetwork';
import { useSettings } from '@/settings/SettingsContext';
import type { ProviderId } from '@/settings/storage';

export interface AiStatus {
  /** Why the active provider can't answer right now, or null if it can. */
  problem: string | null;
  modelStatus: ModelStatus;
  isOnline: boolean;
}

/** Shared "can the selected AI answer right now?" check for any screen. */
export function useAiStatus(providerOverride?: ProviderId): AiStatus {
  const { settings } = useSettings();
  const { isOnline } = useNetwork();
  const [modelStatus, setModelStatus] = useState<ModelStatus>(getModelStatus());

  useEffect(() => subscribeModelStatus(setModelStatus), []);

  const provider = providerOverride ?? settings.provider;
  let problem: string | null = null;
  if (provider === 'cloud') {
    if (!isOnline) problem = "You're offline - switch to Offline AI.";
    else if (!settings.geminiApiKey) problem = 'No Gemini API key set.';
  } else if (!supportsLocalAI) {
    problem = 'Offline AI model runs only in the Android app.';
  } else if (modelStatus.state === 'loading') {
    problem = 'Loading the offline model...';
  } else if (modelStatus.state === 'downloaded') {
    problem = 'Offline model not loaded. Load it in Chat settings.';
  } else if (modelStatus.state !== 'loaded') {
    problem = 'Offline model not downloaded.';
  }

  return { problem, modelStatus, isOnline };
}
