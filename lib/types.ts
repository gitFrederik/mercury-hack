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

/** An artist of mine and one of theirs that the same people in the room love together. */
export type Similar = { mine: string; theirs: string; affinity: number };

export type PairResult = {
  score: number; // 0..1
  artists: number;
  songs: number;
  genre: number;
  minutes: number;
  sharedArtists: Shared[];
  sharedSongs: Shared[];
  similarArtists: Similar[];
};

export type Match = { profile: Profile; pair: PairResult };
