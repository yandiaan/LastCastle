// Typed fetch wrappers for /api/* (PRD §4.5). Shared by splash, screens, and the siege.
import type {
  ApiError,
  LeaderboardResponse,
  LeaderboardScope,
  RaidMineResponse,
  RaidSaveRequest,
  RaidSaveResponse,
  RunStartResponse,
  RunSubmitRequest,
  RunSubmitResponse,
  SettingsSaveRequest,
  ShareResponse,
  TodayResponse,
} from '../shared/types';

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const body: unknown = await res.json();
  if (!res.ok) {
    const message = (body as Partial<ApiError>).message ?? `HTTP ${res.status}`;
    throw new ApiRequestError(message, res.status);
  }
  return body as T;
};

const post = <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) });

export const getToday = () => request<TodayResponse>('/api/today');
export const startRun = () => post<RunStartResponse>('/api/run/start', { mode: 'auto' });
export const submitRun = (body: RunSubmitRequest) => post<RunSubmitResponse>('/api/run/submit', body);
export const getLeaderboard = (scope: LeaderboardScope, limit = 10) =>
  request<LeaderboardResponse>(`/api/leaderboard?scope=${scope}&limit=${limit}`);
export const getMyRaid = () => request<RaidMineResponse>('/api/raid/mine');
export const saveRaid = (raid: RaidSaveRequest) => post<RaidSaveResponse>('/api/raid', raid);
export const shareRun = (runId: string) => post<ShareResponse>('/api/share', { runId });
export const saveSettings = (settings: SettingsSaveRequest) => post<{ ok: true }>('/api/settings', settings);
