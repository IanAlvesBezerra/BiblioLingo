import type { Question } from './types';

export interface QuizSessionState {
  totalQuestions: number;
  activeQueue: string[];
  retryQueue: string[];
  resolvedIds: string[];
  firstTryOutcomes: Record<string, 'correct' | 'wrong'>;
  roundNumber: number;
  isFinished: boolean;
}

export interface QuizAnswerResult {
  nextState: QuizSessionState;
  isCorrect: boolean;
  willRepeatLater: boolean;
}

/**
 * Cria sessão de quiz sem sistema de vidas:
 * o usuário responde as 10 perguntas e quaisquer erros voltam no fim da fila até acertar.
 */
export function createQuizSession(questions: Question[]): QuizSessionState {
  return {
    totalQuestions: questions.length,
    activeQueue: questions.map((q) => q.id),
    retryQueue: [],
    resolvedIds: [],
    firstTryOutcomes: {},
    roundNumber: 1,
    isFinished: questions.length === 0,
  };
}

export function getCurrentQuestionId(state: QuizSessionState): string | null {
  if (state.isFinished || state.activeQueue.length === 0) return null;
  return state.activeQueue[0];
}

export function submitQuizAnswer(
  state: QuizSessionState,
  selectedIndex: number,
  questionsById: Record<string, Question>
): QuizAnswerResult {
  const currentId = getCurrentQuestionId(state);
  if (!currentId) {
    return { nextState: state, isCorrect: false, willRepeatLater: false };
  }

  const question = questionsById[currentId];
  const isCorrect = question.correct_index === selectedIndex;

  const nextFirstTryOutcomes = { ...state.firstTryOutcomes };
  if (!(currentId in nextFirstTryOutcomes)) {
    nextFirstTryOutcomes[currentId] = isCorrect ? 'correct' : 'wrong';
  }

  const nextResolvedIds = isCorrect
    ? Array.from(new Set([...state.resolvedIds, currentId]))
    : state.resolvedIds;

  const nextRetryQueue = isCorrect
    ? state.retryQueue
    : [...state.retryQueue, currentId];

  return {
    nextState: {
      ...state,
      firstTryOutcomes: nextFirstTryOutcomes,
      resolvedIds: nextResolvedIds,
      retryQueue: nextRetryQueue,
    },
    isCorrect,
    willRepeatLater: !isCorrect,
  };
}

/**
 * Avança para a próxima pergunta da fila (chamado após o usuário ler o feedback).
 * Quando a rodada termina e ainda há erros em retryQueue, inicia a rodada de revisão.
 */
export function advanceQuizSession(state: QuizSessionState): QuizSessionState {
  if (state.isFinished) return state;

  const remaining = state.activeQueue.slice(1);
  if (remaining.length > 0) {
    return {
      ...state,
      activeQueue: remaining,
    };
  }

  if (state.retryQueue.length > 0) {
    return {
      ...state,
      activeQueue: [...state.retryQueue],
      retryQueue: [],
      roundNumber: state.roundNumber + 1,
    };
  }

  return {
    ...state,
    activeQueue: [],
    isFinished: true,
  };
}

export function getFirstTryCorrectCount(state: QuizSessionState): number {
  return Object.values(state.firstTryOutcomes).filter((v) => v === 'correct').length;
}
