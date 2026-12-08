export type Status = "queued" | "parsing" | "done" | "failed";

export type Profile = {
  id: string;
  nickname: string;
  status: Status;
  artists: string[];
  songs: string[];
  minutes: number | null;
  genre: string | null;
  error: string | null;
  is_seed: boolean;
  created_at: string;
};

export type Shared = { name: string; rankA: number; rankB: number };

export type PairResult = {
  score: number; // 0..1
  artists: number;
  songs: number;
  genre: number;
  minutes: number;
  sharedArtists: Shared[];
  sharedSongs: Shared[];
};

export type Match = { profile: Profile; pair: PairResult };
