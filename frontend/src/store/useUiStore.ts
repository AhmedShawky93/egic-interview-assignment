import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { NationalIdResult } from '../types/api';

export type Language = 'en' | 'ar';
export type ActiveTab = 'cars' | 'national-id' | 'locations';

export interface SavedNationalIdSession {
  previewDataUrl: string | null;
  editableName: string;
  editableId: string;
  result: NationalIdResult | null;
  rawOcrText: string;
}

const EMPTY_ID_SESSION: SavedNationalIdSession = {
  previewDataUrl: null,
  editableName: '',
  editableId: '',
  result: null,
  rawOcrText: '',
};

function applyDocumentDirection(lang: Language) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }
}

interface UiState {
  language: Language;
  activeTab: ActiveTab;
  selectedLocationId: number | null;
  locationSearchQuery: string;
  savedIdSession: SavedNationalIdSession;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  setActiveTab: (tab: ActiveTab) => void;
  setSelectedLocationId: (id: number | null) => void;
  setLocationSearchQuery: (query: string) => void;
  setSavedIdSession: (session: SavedNationalIdSession) => void;
  clearIdSession: () => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      language: 'ar',
      activeTab: 'cars',
      selectedLocationId: null,
      locationSearchQuery: '',
      savedIdSession: EMPTY_ID_SESSION,

      setLanguage: (language) => {
        applyDocumentDirection(language);
        set({ language });
      },

      toggleLanguage: () =>
        set((state) => {
          const next: Language = state.language === 'en' ? 'ar' : 'en';
          applyDocumentDirection(next);
          return { language: next };
        }),

      setActiveTab: (activeTab) => set({ activeTab }),
      setSelectedLocationId: (selectedLocationId) => set({ selectedLocationId }),
      setLocationSearchQuery: (locationSearchQuery) => set({ locationSearchQuery }),
      setSavedIdSession: (savedIdSession) => set({ savedIdSession }),
      clearIdSession: () => set({ savedIdSession: EMPTY_ID_SESSION }),
    }),
    {
      name: 'egic-ui-state',
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyDocumentDirection(state.language);
        }
      },
    }
  )
);
