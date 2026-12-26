import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface AppState {
  hasSeenWelcome: boolean;
  markWelcomeSeen: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      hasSeenWelcome: false,
      markWelcomeSeen: () => set({ hasSeenWelcome: true }),
    }),
    {
      name: "truestream-app",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ hasSeenWelcome: state.hasSeenWelcome }),
    }
  )
);
