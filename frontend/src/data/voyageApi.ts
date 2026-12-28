import { apiFetch, ApiError, unreachable } from './api';
import { toSaveAnswer } from './rounds';
import type {
  Voyage,
  VoyageApi,
  VoyageArrival,
  VoyageDay,
  VoyageEntry,
  VoyageQuestion,
} from './voyage';

/** The last day off the player has seen used, so it isn't shown again. */
const DAY_OFF_KEY = 'geo-quiz.voyageDayOffSeen';
/** The last missed day whose storm the player has seen: from then on it is grey. */
const STORMS_KEY = 'geo-quiz.voyageStormsSeen';

const readSeen = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const noteSeen = (key: string, date: string) => {
  try {
    localStorage.setItem(key, date);
  } catch {
    // No storage: it is shown again next time.
  }
};

/** The server's voyage (ADR 0068). */
export const voyageApi: VoyageApi = {
  async voyage() {
    try {
      return parseVoyage(await apiFetch('/voyage'));
    } catch (error) {
      // The site has none today.
      if (error instanceof ApiError && error.reachedApi && error.status === 404) return null;
      throw error;
    }
  },
  async round() {
    const { date, until, questions } = record(await apiFetch('/voyage/round'));
    if (typeof date !== 'string' || !Array.isArray(questions) || questions.length === 0) {
      throw unreachable(200);
    }
    return { date, until: time(until), questions: questions.map(parseQuestion) };
  },
  async finish({ date, startedAt, finishedAt, answers }, again = false) {
    const body = {
      date,
      startedAt: new Date(startedAt).toISOString(),
      finishedAt: new Date(finishedAt).toISOString(),
      // Only a typed answer has its text.
      answers: answers.map((answer) => toSaveAnswer(answer, answer.typed !== undefined)),
    };
    const path = again ? '/voyage/round?again=true' : '/voyage/round';
    return parseVoyage(await apiFetch(path, { method: 'POST', body }));
  },
  dayOffSeen: (date) => noteSeen(DAY_OFF_KEY, date),
  stormsSeen: (date) => noteSeen(STORMS_KEY, date),
};

/** The API's shape is this app's own (backend `VoyageViews`), but for the few things below. */
function parseVoyage(value: unknown): Voyage {
  const voyage = record(value);
  const { date, days, before, board, arrival } = voyage;
  if (
    typeof date !== 'string' ||
    !Array.isArray(days) ||
    !Array.isArray(before) ||
    !Array.isArray(board)
  ) {
    throw unreachable(200);
  }
  const entries = board.map(parseEntry);
  const saved = days.at(-1)?.date;
  const stormsSeen = readSeen(STORMS_KEY) ?? '';
  return {
    ...(voyage as unknown as Voyage),
    board: entries,
    days: (days as VoyageDay[]).map((day) => ({
      ...day,
      storm: day.missed && !day.dayOff && !day.early && day.date > stormsSeen,
    })),
    dayOffUsed: voyage.dayOffUsed === true && saved !== readSeen(DAY_OFF_KEY),
    arrival: arrival ? parseArrival(arrival, entries, time(voyage.nextAt)) : null,
  };
}

function parseArrival(value: unknown, board: VoyageEntry[], nextAt: number): VoyageArrival {
  const arrival = record(value);
  if (!Array.isArray(arrival.answers) || !Array.isArray(arrival.way)) throw unreachable(200);
  const answers = arrival.answers.map((answer) => {
    const { targetId, correct } = record(answer);
    if (typeof targetId !== 'string') throw unreachable(200);
    return { countryId: targetId, right: correct === true };
  });
  return { ...(arrival as unknown as VoyageArrival), answers, board, nextAt };
}

function parseEntry(value: unknown): VoyageEntry {
  const { rank, username, score, durationMs, you } = record(value);
  if (typeof rank !== 'number' || typeof score !== 'number' || typeof durationMs !== 'number') {
    throw unreachable(200);
  }
  // Only a logged-out player, who just finished, has no name.
  const player = typeof username === 'string' ? { username } : { username: 'You', guest: true };
  return { rank, ...player, score, durationMs, you: you === true };
}

function parseQuestion(value: unknown): VoyageQuestion {
  const question = record(value);
  if (typeof question.modeId !== 'string' || typeof question.targetId !== 'string') {
    throw unreachable(200);
  }
  return question as unknown as VoyageQuestion;
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  return value as Record<string, unknown>;
}

function time(value: unknown): number {
  const ms = typeof value === 'string' ? Date.parse(value) : NaN;
  if (Number.isNaN(ms)) throw unreachable(200);
  return ms;
}
