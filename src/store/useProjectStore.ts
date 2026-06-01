import { create } from 'zustand';

interface ProjectState {
  currentProjectId: string | null;
  currentProjectName: string;
  isDirty: boolean;
  showModal: boolean;
  savedFeedback: boolean;

  setCurrentProject: (id: string | null, name: string) => void;
  setCurrentProjectName: (name: string) => void;
  setDirty: (v: boolean) => void;
  setShowModal: (v: boolean) => void;
  setSavedFeedback: (v: boolean) => void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  currentProjectId: null,
  currentProjectName: '',
  isDirty: false,
  showModal: false,
  savedFeedback: false,

  setCurrentProject: (id, name) =>
    set({ currentProjectId: id, currentProjectName: name, isDirty: false }),
  setCurrentProjectName: (name) => set({ currentProjectName: name, isDirty: true }),
  setDirty: (v) => set({ isDirty: v }),
  setShowModal: (v) => set({ showModal: v }),
  setSavedFeedback: (v) => set({ savedFeedback: v }),
}));
