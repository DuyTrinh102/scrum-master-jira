import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "./api";
import type { Board, Sprint } from "./types";

interface SelectionState {
  boards: Board[];
  sprints: Sprint[];
  boardId: number | null;
  sprintId: number | null;
  loading: boolean;
  error: string | null;
  selectBoard: (id: number | null) => void;
  selectSprint: (id: number | null) => void;
  reloadBoards: () => Promise<void>;
  reloadSprints: () => Promise<void>;
  currentSprint: Sprint | null;
}

const Ctx = createContext<SelectionState | null>(null);

const LS_BOARD = "sm.boardId";
const LS_SPRINT = "sm.sprintId";

export function SelectionProvider({ children }: { children: ReactNode }) {
  const [boards, setBoards] = useState<Board[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [boardId, setBoardId] = useState<number | null>(
    () => Number(localStorage.getItem(LS_BOARD)) || null,
  );
  const [sprintId, setSprintId] = useState<number | null>(
    () => Number(localStorage.getItem(LS_SPRINT)) || null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reloadBoards = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.boards();
      setBoards(data);
      setBoardId((prev) => {
        if (prev && data.some((b) => b.id === prev)) return prev;
        return data.length ? data[0].id : null;
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  const reloadSprints = useCallback(async () => {
    if (!boardId) {
      setSprints([]);
      return;
    }
    try {
      const data = await api.boardSprints(boardId);
      setSprints(data);
      setSprintId((prev) => {
        if (prev && data.some((s) => s.id === prev)) return prev;
        const active = data.find((s) => s.state === "active");
        return active ? active.id : data.length ? data[0].id : null;
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }, [boardId]);

  useEffect(() => {
    reloadBoards();
  }, [reloadBoards]);

  useEffect(() => {
    reloadSprints();
  }, [reloadSprints]);

  useEffect(() => {
    if (boardId) localStorage.setItem(LS_BOARD, String(boardId));
  }, [boardId]);
  useEffect(() => {
    if (sprintId) localStorage.setItem(LS_SPRINT, String(sprintId));
  }, [sprintId]);

  const selectBoard = useCallback((id: number | null) => {
    setBoardId(id);
    setSprintId(null);
  }, []);

  const currentSprint = useMemo(
    () => sprints.find((s) => s.id === sprintId) ?? null,
    [sprints, sprintId],
  );

  const value: SelectionState = {
    boards,
    sprints,
    boardId,
    sprintId,
    loading,
    error,
    selectBoard,
    selectSprint: setSprintId,
    reloadBoards,
    reloadSprints,
    currentSprint,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSelection(): SelectionState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSelection must be used within SelectionProvider");
  return ctx;
}
